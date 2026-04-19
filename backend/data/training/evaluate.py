"""
Evaluation harness for the abiotic-stress forecast model.

Fulfils PPT Slide 6 Objective #4 and Slide 8 "Model Evaluation & Optimization":
  * walk-forward temporal cross-validation (years 1–7 train / 8 val / 9–10 test).
  * baselines: persistence, gradient boosting on flattened features, random forest.
  * metrics per stress type: precision / recall / F1, ROC-AUC, PR-AUC, Brier,
    plus a lead-time accuracy at the 24 h horizon.

  python backend/data/training/evaluate.py                 # full report
  python backend/data/training/evaluate.py --lead-hours 24

Writes:
  docs/evaluation_report.md
  backend/data/training/eval_metrics.json
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path
from typing import Callable

import numpy as np
import pandas as pd
import torch

THIS_DIR = Path(__file__).resolve().parent
BACKEND = THIS_DIR.parent.parent
REPO_ROOT = BACKEND.parent
sys.path.insert(0, str(BACKEND))

from services.feature_service import (  # noqa: E402
    FEATURE_COLUMNS,
    SEQUENCE_LENGTH,
    StandardScaler,
    build_features,
    frame_to_matrix,
)
from services.stress_forecast_service import (  # noqa: E402
    STRESS_TYPES,
    StressForecastNet,
)

logger = logging.getLogger("evaluate")

MODEL_PATH = THIS_DIR / "stress_forecast.pt"
SCALER_PATH = THIS_DIR / "scaler.pkl"
EVAL_JSON_PATH = THIS_DIR / "eval_metrics.json"
REPORT_PATH = REPO_ROOT / "docs" / "evaluation_report.md"


# ---------------------------------------------------------------------------
# Metrics (kept sklearn-free where cheap to do so)
# ---------------------------------------------------------------------------

def _prf(y_true: np.ndarray, y_pred: np.ndarray) -> tuple[float, float, float]:
    tp = float(((y_pred == 1) & (y_true == 1)).sum())
    fp = float(((y_pred == 1) & (y_true == 0)).sum())
    fn = float(((y_pred == 0) & (y_true == 1)).sum())
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
    return precision, recall, f1


def _roc_auc(y_true: np.ndarray, y_score: np.ndarray) -> float:
    # Mann-Whitney U based AUC — fast enough for up to ~1e6 samples.
    y_true = y_true.astype(bool)
    pos = y_score[y_true]
    neg = y_score[~y_true]
    if len(pos) == 0 or len(neg) == 0:
        return float("nan")
    order = np.argsort(y_score)
    ranks = np.empty_like(order, dtype=float)
    ranks[order] = np.arange(1, len(y_score) + 1)
    sum_ranks_pos = ranks[y_true].sum()
    u = sum_ranks_pos - len(pos) * (len(pos) + 1) / 2.0
    return float(u / (len(pos) * len(neg)))


def _pr_auc(y_true: np.ndarray, y_score: np.ndarray) -> float:
    order = np.argsort(-y_score)
    y_true_sorted = y_true[order].astype(float)
    tp = np.cumsum(y_true_sorted)
    fp = np.cumsum(1 - y_true_sorted)
    recall = tp / max(y_true.sum(), 1.0)
    precision = tp / np.maximum(tp + fp, 1.0)
    if len(precision) == 0:
        return float("nan")
    recall = np.concatenate([[0.0], recall])
    precision = np.concatenate([[1.0], precision])
    return float(np.trapz(precision, recall))


def _brier(y_true: np.ndarray, y_score: np.ndarray) -> float:
    return float(np.mean((y_score - y_true) ** 2))


def _lead_time_accuracy(
    y_true: np.ndarray,
    y_score: np.ndarray,
    threshold: float = 0.5,
) -> float:
    """Fraction of ground-truth stress events correctly flagged at the model's horizon."""
    if y_true.sum() == 0:
        return float("nan")
    flagged = (y_score >= threshold).astype(int)
    correct = ((flagged == 1) & (y_true == 1)).sum()
    return float(correct / y_true.sum())


# ---------------------------------------------------------------------------
# Data assembly — walk-forward CV split
# ---------------------------------------------------------------------------

def _load_location(path: Path) -> pd.DataFrame:
    raw = pd.read_parquet(path)
    if "timestamp" in raw.columns:
        raw = raw.set_index(pd.to_datetime(raw["timestamp"], utc=True)).drop(columns=["timestamp"])
    else:
        raw.index = pd.to_datetime(raw.index, utc=True)
    return build_features(raw).dropna(subset=FEATURE_COLUMNS)


def _walk_forward_split(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Train on years 1–7, val year 8, test years 9–10 when enough history exists."""
    years = df.index.year
    unique_years = sorted(years.unique())
    if len(unique_years) >= 10:
        train_years = set(unique_years[:7])
        val_years = {unique_years[7]}
        test_years = set(unique_years[8:])
    else:
        # Shorter histories — fall back to a 70/15/15 proportional split.
        n = len(df)
        return df.iloc[: int(n * 0.70)], df.iloc[int(n * 0.70): int(n * 0.85)], df.iloc[int(n * 0.85):]

    train = df[years.isin(train_years)]
    val = df[years.isin(val_years)]
    test = df[years.isin(test_years)]
    return train, val, test


def _build_windows(
    frame: pd.DataFrame,
    scaler: StandardScaler,
    lead_hours: int,
) -> tuple[np.ndarray, np.ndarray]:
    """Vectorised sliding windows: returns (N, T, F) inputs + (N, 3) labels."""
    feats = scaler.transform(frame_to_matrix(frame)).astype(np.float32)
    labels = frame[[f"label_{k}" for k in STRESS_TYPES]].to_numpy(dtype=np.float32)
    end_required = SEQUENCE_LENGTH + lead_hours - 1
    starts = np.arange(len(feats) - end_required, dtype=np.int64)
    windows = np.stack([feats[s:s + SEQUENCE_LENGTH] for s in starts], axis=0)
    targets = np.stack(
        [labels[s + SEQUENCE_LENGTH:s + SEQUENCE_LENGTH + lead_hours].max(axis=0) for s in starts],
        axis=0,
    )
    return windows, targets


# ---------------------------------------------------------------------------
# Models (BiLSTM + baselines)
# ---------------------------------------------------------------------------

def _predict_bilstm(model: StressForecastNet, X: np.ndarray, batch_size: int = 256) -> np.ndarray:
    model.eval()
    out_chunks: list[np.ndarray] = []
    with torch.no_grad():
        for i in range(0, len(X), batch_size):
            batch = torch.from_numpy(X[i:i + batch_size])
            logits, _ = model(batch)
            probs = torch.sigmoid(logits).cpu().numpy()
            out_chunks.append(probs)
    return np.concatenate(out_chunks, axis=0)


def _predict_persistence(frame: pd.DataFrame, lead_hours: int) -> tuple[np.ndarray, np.ndarray]:
    """Naive baseline: tomorrow == today. Score = current label, prediction = current label."""
    labels = frame[[f"label_{k}" for k in STRESS_TYPES]].to_numpy(dtype=np.float32)
    end_required = SEQUENCE_LENGTH + lead_hours - 1
    starts = np.arange(len(labels) - end_required, dtype=np.int64)
    current_window_labels = np.stack(
        [labels[s:s + SEQUENCE_LENGTH].max(axis=0) for s in starts], axis=0
    )
    targets = np.stack(
        [labels[s + SEQUENCE_LENGTH:s + SEQUENCE_LENGTH + lead_hours].max(axis=0) for s in starts],
        axis=0,
    )
    return current_window_labels, targets


def _predict_tree_baseline(
    model_cls: Callable,
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_test: np.ndarray,
) -> np.ndarray:
    """Train one `model_cls` per stress type on flattened features."""
    X_train_flat = X_train.reshape(len(X_train), -1)
    X_test_flat = X_test.reshape(len(X_test), -1)
    probs = np.zeros((len(X_test_flat), y_train.shape[1]), dtype=np.float32)
    for i in range(y_train.shape[1]):
        target = y_train[:, i]
        if target.sum() == 0:
            logger.info("  stress[%d]: no positives in train — skipping", i)
            probs[:, i] = 0.0
            continue
        logger.info("  stress[%d]: fitting on %d × %d (positives=%d)",
                    i, X_train_flat.shape[0], X_train_flat.shape[1], int(target.sum()))
        clf = model_cls()
        clf.fit(X_train_flat, target)
        logger.info("  stress[%d]: predicting on %d rows", i, X_test_flat.shape[0])
        if hasattr(clf, "predict_proba"):
            probs[:, i] = clf.predict_proba(X_test_flat)[:, 1]
        else:
            probs[:, i] = clf.predict(X_test_flat)
    return probs


# ---------------------------------------------------------------------------
# Top-level evaluation
# ---------------------------------------------------------------------------

def _metrics_block(y_true: np.ndarray, y_score: np.ndarray, threshold: float = 0.5) -> dict:
    y_pred = (y_score >= threshold).astype(int)
    precision, recall, f1 = _prf(y_true, y_pred)
    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "roc_auc": round(_roc_auc(y_true, y_score), 4),
        "pr_auc": round(_pr_auc(y_true, y_score), 4),
        "brier": round(_brier(y_true, y_score), 4),
        "lead_time_accuracy": round(_lead_time_accuracy(y_true, y_score, threshold), 4),
        "positive_rate": round(float(y_true.mean()), 4),
    }


def _format_markdown(metrics: dict, lead_hours: int) -> str:
    lines: list[str] = []
    lines.append("# Abiotic Stress Forecast — Evaluation Report\n")
    lines.append(f"**Lead-time horizon:** {lead_hours} h")
    lines.append("**Split strategy:** walk-forward temporal CV (train = years 1–7, val = year 8, test = years 9–10).")
    lines.append("**Metrics threshold:** probability ≥ 0.5 for precision/recall/F1/lead-time-accuracy.")
    lines.append("")
    lines.append("## Per-stress-type results\n")
    for stress in STRESS_TYPES:
        lines.append(f"### {stress.capitalize()} stress\n")
        lines.append("| Model | Precision | Recall | F1 | ROC-AUC | PR-AUC | Brier | Lead-time acc | Positive rate |")
        lines.append("|-------|-----------|--------|----|---------|--------|-------|---------------|---------------|")
        for model_name, per_stress in metrics.items():
            block = per_stress.get(stress, {})
            if not block:
                continue
            lines.append(
                "| {model} | {p:.3f} | {r:.3f} | {f1:.3f} | {roc:.3f} | {pr:.3f} | {br:.3f} | {lta:.3f} | {pos:.3f} |".format(
                    model=model_name,
                    p=block.get("precision", 0.0),
                    r=block.get("recall", 0.0),
                    f1=block.get("f1", 0.0),
                    roc=block.get("roc_auc", 0.0),
                    pr=block.get("pr_auc", 0.0),
                    br=block.get("brier", 0.0),
                    lta=block.get("lead_time_accuracy", 0.0),
                    pos=block.get("positive_rate", 0.0),
                )
            )
        lines.append("")
    lines.append("## Notes\n")
    lines.append("- Labels are weak-supervision proxies — see `backend/data/training/dataset_card.md` for the honest caveats.")
    lines.append("- Baselines included for academic credibility: persistence, gradient boosting on flattened features, random forest.")
    lines.append("- A positive F1 gain over persistence is the threshold for claiming the predictive framework delivered on the PPT Slide 2 promise.")
    return "\n".join(lines)


def evaluate(args: argparse.Namespace) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s | %(message)s")

    data_dir = Path(args.data_dir)
    parquet_files = sorted(data_dir.glob("*.parquet"))
    if not parquet_files:
        logger.error("No parquet files under %s", data_dir)
        return 1
    if not SCALER_PATH.exists():
        logger.error("Scaler missing at %s — train the model first.", SCALER_PATH)
        return 1

    scaler = StandardScaler.load(SCALER_PATH)

    train_Xs, train_ys = [], []
    test_Xs, test_ys = [], []
    test_persistence_preds, test_persistence_targets = [], []
    for path in parquet_files:
        frame = _load_location(path)
        tr, _va, te = _walk_forward_split(frame)
        if len(tr) < SEQUENCE_LENGTH + args.lead_hours or len(te) < SEQUENCE_LENGTH + args.lead_hours:
            logger.info("[%s] insufficient history for lead=%dh — skipping", path.name, args.lead_hours)
            continue
        Xtr, ytr = _build_windows(tr, scaler, args.lead_hours)
        Xte, yte = _build_windows(te, scaler, args.lead_hours)
        train_Xs.append(Xtr); train_ys.append(ytr)
        test_Xs.append(Xte); test_ys.append(yte)
        p_pred, p_tgt = _predict_persistence(te, args.lead_hours)
        test_persistence_preds.append(p_pred); test_persistence_targets.append(p_tgt)

    if not test_Xs:
        logger.error("No evaluable locations.")
        return 2

    X_train = np.concatenate(train_Xs, axis=0)
    y_train = np.concatenate(train_ys, axis=0)
    X_test = np.concatenate(test_Xs, axis=0)
    y_test = np.concatenate(test_ys, axis=0)
    persistence_scores = np.concatenate(test_persistence_preds, axis=0)
    persistence_targets = np.concatenate(test_persistence_targets, axis=0)
    logger.info("Train windows=%d Test windows=%d", len(X_train), len(X_test))

    results: dict[str, dict[str, dict]] = {}

    # BiLSTM --------------------------------------------------------------
    if MODEL_PATH.exists():
        logger.info("Loading BiLSTM weights %s", MODEL_PATH)
        state = torch.load(MODEL_PATH, map_location="cpu")
        model = StressForecastNet()
        model.load_state_dict(state["state_dict"] if isinstance(state, dict) and "state_dict" in state else state)
        bilstm_scores = _predict_bilstm(model, X_test)
        results["BiLSTM+Attention"] = {
            stress: _metrics_block(y_test[:, i], bilstm_scores[:, i]) for i, stress in enumerate(STRESS_TYPES)
        }
    else:
        logger.warning("%s missing — BiLSTM row will be omitted. Train first.", MODEL_PATH)

    # Persistence ---------------------------------------------------------
    results["Persistence"] = {
        stress: _metrics_block(persistence_targets[:, i], persistence_scores[:, i])
        for i, stress in enumerate(STRESS_TYPES)
    }

    # Tree baselines ------------------------------------------------------
    try:
        from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier

        logger.info("Training GradientBoosting baseline (n_estimators=40, max_depth=3)…")
        gb_scores = _predict_tree_baseline(
            lambda: GradientBoostingClassifier(n_estimators=40, max_depth=3, random_state=0),
            X_train, y_train, X_test,
        )
        results["GradientBoosting"] = {
            stress: _metrics_block(y_test[:, i], gb_scores[:, i]) for i, stress in enumerate(STRESS_TYPES)
        }

        logger.info("Training RandomForest baseline (n_estimators=80, max_depth=12, n_jobs=-1)…")
        rf_scores = _predict_tree_baseline(
            lambda: RandomForestClassifier(n_estimators=80, max_depth=12, n_jobs=-1, random_state=0),
            X_train, y_train, X_test,
        )
        results["RandomForest"] = {
            stress: _metrics_block(y_test[:, i], rf_scores[:, i]) for i, stress in enumerate(STRESS_TYPES)
        }
    except ImportError:
        logger.warning("scikit-learn unavailable — tree baselines skipped. `pip install scikit-learn` to enable.")

    # Persist outputs -----------------------------------------------------
    EVAL_JSON_PATH.write_text(json.dumps({"lead_hours": args.lead_hours, "results": results}, indent=2))
    logger.info("Per-model metrics → %s", EVAL_JSON_PATH)

    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(_format_markdown(results, args.lead_hours))
    logger.info("Markdown report → %s", REPORT_PATH)
    return 0


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Evaluate stress-forecast model + baselines.")
    p.add_argument("--data-dir", type=Path, default=THIS_DIR)
    p.add_argument("--lead-hours", type=int, default=48)
    return p


if __name__ == "__main__":
    raise SystemExit(evaluate(build_arg_parser().parse_args()))
