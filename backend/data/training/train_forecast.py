"""
Train the BiLSTM-attention stress-forecast model on the per-location Parquet
files written by `scripts/build_training_dataset.py`.

  python backend/data/training/train_forecast.py \
      --epochs 10 --batch-size 128 --lead-hours 48

Outputs (under backend/data/training/):
  stress_forecast.pt   — model weights + config
  scaler.pkl           — per-feature z-score scaler used at serve time
  train_metrics.json   — per-epoch train/val losses for diagnostics
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch.utils.data import DataLoader, Dataset

THIS_DIR = Path(__file__).resolve().parent
BACKEND = THIS_DIR.parent.parent
sys.path.insert(0, str(BACKEND))

from services.feature_service import (  # noqa: E402
    FEATURE_COLUMNS,
    SEQUENCE_LENGTH,
    StandardScaler,
    build_features,
    frame_to_matrix,
)
from services.stress_forecast_service import (  # noqa: E402
    FocalBCELoss,
    STRESS_TYPES,
    StressForecastNet,
)

logger = logging.getLogger("train_forecast")

MODEL_PATH = THIS_DIR / "stress_forecast.pt"
SCALER_PATH = THIS_DIR / "scaler.pkl"
METRICS_PATH = THIS_DIR / "train_metrics.json"


def _load_location(parquet_path: Path) -> pd.DataFrame:
    raw = pd.read_parquet(parquet_path)
    if "timestamp" in raw.columns:
        raw = raw.set_index(pd.to_datetime(raw["timestamp"], utc=True)).drop(columns=["timestamp"])
    else:
        raw.index = pd.to_datetime(raw.index, utc=True)
    return build_features(raw).dropna(subset=FEATURE_COLUMNS)


def _walk_forward_split(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Temporal 70/15/15 split — no shuffle."""
    n = len(df)
    train_end = int(n * 0.70)
    val_end = int(n * 0.85)
    return df.iloc[:train_end], df.iloc[train_end:val_end], df.iloc[val_end:]


def _extract_labels(df: pd.DataFrame) -> np.ndarray:
    cols = [f"label_{k}" for k in STRESS_TYPES]
    return df[cols].to_numpy(dtype=np.float32)


def _concat_datasets(frames: list[pd.DataFrame], lead_hours: int) -> "_BlockSequenceDataset":
    feat_blocks = [frame_to_matrix(f) for f in frames]
    label_blocks = [_extract_labels(f) for f in frames]
    return _BlockSequenceDataset(feat_blocks, label_blocks, lead_hours)


class _BlockSequenceDataset(Dataset):
    """Concatenated per-location windows with no cross-block leakage."""

    def __init__(self, feature_blocks: list[np.ndarray], label_blocks: list[np.ndarray], lead_hours: int) -> None:
        self.lead_hours = lead_hours
        self.blocks: list[tuple[np.ndarray, np.ndarray, np.ndarray]] = []
        for feats, labels in zip(feature_blocks, label_blocks):
            end_required = SEQUENCE_LENGTH + lead_hours - 1
            valid = np.arange(len(feats) - end_required, dtype=np.int64)
            self.blocks.append((feats, labels, valid))
        self.cumulative = np.cumsum([len(b[2]) for b in self.blocks])

    def __len__(self) -> int:
        return int(self.cumulative[-1]) if len(self.cumulative) else 0

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, torch.Tensor]:
        block_idx = int(np.searchsorted(self.cumulative, idx, side="right"))
        local = idx - (self.cumulative[block_idx - 1] if block_idx > 0 else 0)
        feats, labels, valid = self.blocks[block_idx]
        start = int(valid[local])
        window = feats[start:start + SEQUENCE_LENGTH]
        target_idx = start + SEQUENCE_LENGTH + self.lead_hours - 1
        target = labels[start + SEQUENCE_LENGTH:target_idx + 1].max(axis=0)
        return torch.from_numpy(window).float(), torch.from_numpy(target).float()


def _fit_scaler(frames: list[pd.DataFrame]) -> StandardScaler:
    matrices = [frame_to_matrix(f) for f in frames]
    stacked = np.concatenate(matrices, axis=0)
    return StandardScaler().fit(stacked, FEATURE_COLUMNS)


def _apply_scaler(frames: list[pd.DataFrame], scaler: StandardScaler) -> list[pd.DataFrame]:
    out: list[pd.DataFrame] = []
    for f in frames:
        copy = f.copy()
        scaled = scaler.transform(frame_to_matrix(f))
        for i, col in enumerate(FEATURE_COLUMNS):
            copy[col] = scaled[:, i]
        out.append(copy)
    return out


def _pos_weight(labels: np.ndarray) -> torch.Tensor:
    pos = labels.sum(axis=0)
    neg = len(labels) - pos
    ratio = np.where(pos > 0, neg / np.maximum(pos, 1.0), 1.0)
    # Clamp to avoid pathological weights from near-zero-positive classes.
    ratio = np.clip(ratio, 1.0, 50.0)
    return torch.tensor(ratio, dtype=torch.float32)


def train(args: argparse.Namespace) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s | %(message)s")
    data_dir = Path(args.data_dir)
    parquet_files = sorted(data_dir.glob("*.parquet"))
    if not parquet_files:
        logger.error("No parquet files under %s. Run scripts/build_training_dataset.py first.", data_dir)
        return 1

    logger.info("Loading %d location files…", len(parquet_files))
    train_frames: list[pd.DataFrame] = []
    val_frames: list[pd.DataFrame] = []
    test_frames: list[pd.DataFrame] = []
    for path in parquet_files:
        loc_df = _load_location(path)
        tr, va, te = _walk_forward_split(loc_df)
        train_frames.append(tr)
        val_frames.append(va)
        test_frames.append(te)

    logger.info("Fitting scaler on training split…")
    scaler = _fit_scaler(train_frames)
    scaler.save(SCALER_PATH)
    logger.info("Scaler saved → %s", SCALER_PATH)

    train_scaled = _apply_scaler(train_frames, scaler)
    val_scaled = _apply_scaler(val_frames, scaler)

    train_ds = _concat_datasets(train_scaled, args.lead_hours)
    val_ds = _concat_datasets(val_scaled, args.lead_hours)
    logger.info("Train windows=%d val windows=%d", len(train_ds), len(val_ds))

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, num_workers=0)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False, num_workers=0)

    all_train_labels = np.concatenate([_extract_labels(f) for f in train_scaled], axis=0)
    pos_weight = _pos_weight(all_train_labels)
    logger.info("Class pos_weight (heat/water/waterlog) = %s", pos_weight.tolist())

    device = torch.device("cuda" if args.cuda and torch.cuda.is_available() else "cpu")
    model = StressForecastNet().to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    loss_fn = FocalBCELoss(gamma=2.0, pos_weight=pos_weight.to(device))

    history: list[dict] = []
    best_val = float("inf")
    patience = 3
    stalled = 0

    for epoch in range(1, args.epochs + 1):
        model.train()
        train_losses: list[float] = []
        for X, y in train_loader:
            X, y = X.to(device), y.to(device)
            optimizer.zero_grad()
            logits, _ = model(X)
            loss = loss_fn(logits, y)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
            optimizer.step()
            train_losses.append(float(loss.item()))

        model.eval()
        val_losses: list[float] = []
        with torch.no_grad():
            for X, y in val_loader:
                X, y = X.to(device), y.to(device)
                logits, _ = model(X)
                val_losses.append(float(loss_fn(logits, y).item()))

        train_loss = float(np.mean(train_losses))
        val_loss = float(np.mean(val_losses)) if val_losses else float("nan")
        history.append({"epoch": epoch, "train_loss": train_loss, "val_loss": val_loss})
        logger.info("epoch=%d train_loss=%.4f val_loss=%.4f", epoch, train_loss, val_loss)

        if val_loss < best_val - 1e-4:
            best_val = val_loss
            stalled = 0
            torch.save(
                {
                    "state_dict": model.state_dict(),
                    "config": {
                        "n_features": len(FEATURE_COLUMNS),
                        "sequence_length": SEQUENCE_LENGTH,
                        "lead_hours": args.lead_hours,
                        "stress_types": list(STRESS_TYPES),
                    },
                    "history": history,
                },
                MODEL_PATH,
            )
            logger.info("saved best model → %s (val_loss=%.4f)", MODEL_PATH, val_loss)
        else:
            stalled += 1
            if stalled >= patience:
                logger.info("Early stop at epoch %d (patience=%d).", epoch, patience)
                break

    METRICS_PATH.write_text(json.dumps(history, indent=2))
    logger.info("Metrics → %s", METRICS_PATH)
    return 0


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Train the abiotic-stress forecaster.")
    p.add_argument("--data-dir", type=Path, default=THIS_DIR)
    p.add_argument("--epochs", type=int, default=10)
    p.add_argument("--batch-size", type=int, default=128)
    p.add_argument("--lr", type=float, default=1e-3)
    p.add_argument("--lead-hours", type=int, default=48)
    p.add_argument("--cuda", action="store_true", help="Use CUDA if available.")
    return p


if __name__ == "__main__":
    raise SystemExit(train(build_arg_parser().parse_args()))
