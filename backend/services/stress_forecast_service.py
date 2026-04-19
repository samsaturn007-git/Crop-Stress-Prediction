"""
Abiotic-stress forecasting service.

Architecture (BiLSTM + additive attention → 3 sigmoid heads):
  input  [B, 72, n_features]
    │
    ├─ BiLSTM(hidden=64, layers=2, bidir=True)
    ├─ Additive attention over timesteps
    ├─ Linear(128 → 64) → ReLU → Dropout
    └─ Linear(64 → 3) → sigmoid   (heat, water, waterlog)

Rationale: matches PPT lit-review technique [3] (BiLSTM family), keeps param
count small enough to train on CPU in under an hour, and the attention weights
double as a cheap visual explanation alongside Integrated Gradients.

The service class loads the trained weights, reuses `FeatureService` for
live inputs, and returns a `StressForecast` pydantic payload that Phase 2's
API router will expose directly.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import numpy as np

try:
    import torch
    from torch import nn
except ImportError:  # pragma: no cover - torch is in requirements, but don't hard-crash at import
    torch = None  # type: ignore[assignment]
    nn = None  # type: ignore[assignment]

from models.schemas import FeatureAttribution, StressForecast
from services.feature_service import (
    FEATURE_COLUMNS,
    SEQUENCE_LENGTH,
    feature_service,
)

logger = logging.getLogger(__name__)

MODEL_PATH = Path(__file__).resolve().parent.parent / "data" / "training" / "stress_forecast.pt"
STRESS_TYPES: tuple[str, str, str] = ("heat", "water", "waterlog")


# ---------------------------------------------------------------------------
# Model
# ---------------------------------------------------------------------------

if torch is not None:

    class AdditiveAttention(nn.Module):
        def __init__(self, hidden_dim: int) -> None:
            super().__init__()
            self.proj = nn.Linear(hidden_dim, hidden_dim)
            self.scorer = nn.Linear(hidden_dim, 1)

        def forward(self, encoded: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
            # encoded: [B, T, H]
            scores = self.scorer(torch.tanh(self.proj(encoded)))  # [B, T, 1]
            weights = torch.softmax(scores, dim=1)                # [B, T, 1]
            context = (encoded * weights).sum(dim=1)              # [B, H]
            return context, weights.squeeze(-1)

    class StressForecastNet(nn.Module):
        """BiLSTM encoder + additive attention + 3 sigmoid heads."""

        def __init__(
            self,
            n_features: int = len(FEATURE_COLUMNS),
            hidden_dim: int = 64,
            num_layers: int = 2,
            dropout: float = 0.2,
        ) -> None:
            super().__init__()
            self.lstm = nn.LSTM(
                input_size=n_features,
                hidden_size=hidden_dim,
                num_layers=num_layers,
                batch_first=True,
                bidirectional=True,
                dropout=dropout if num_layers > 1 else 0.0,
            )
            self.attention = AdditiveAttention(hidden_dim=hidden_dim * 2)
            self.head = nn.Sequential(
                nn.Linear(hidden_dim * 2, hidden_dim),
                nn.ReLU(),
                nn.Dropout(dropout),
                nn.Linear(hidden_dim, 3),
            )

        def forward(self, x: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
            encoded, _ = self.lstm(x)
            context, weights = self.attention(encoded)
            logits = self.head(context)
            return logits, weights


    class FocalBCELoss(nn.Module):
        """Focal loss over independent sigmoid heads (imbalanced-label friendly)."""

        def __init__(self, gamma: float = 2.0, pos_weight: Optional[torch.Tensor] = None) -> None:
            super().__init__()
            self.gamma = gamma
            self.pos_weight = pos_weight

        def forward(self, logits: torch.Tensor, targets: torch.Tensor) -> torch.Tensor:
            bce = nn.functional.binary_cross_entropy_with_logits(
                logits, targets, reduction="none", pos_weight=self.pos_weight
            )
            probs = torch.sigmoid(logits)
            p_t = probs * targets + (1 - probs) * (1 - targets)
            focal_weight = (1.0 - p_t).clamp(min=1e-6) ** self.gamma
            return (focal_weight * bce).mean()


# ---------------------------------------------------------------------------
# Integrated Gradients (small, dependency-free version)
# ---------------------------------------------------------------------------

def integrated_gradients(
    model: "StressForecastNet",
    inputs: "torch.Tensor",
    target_class: int,
    steps: int = 32,
) -> "torch.Tensor":
    """
    Integrated Gradients attribution for a single target class.

    Baseline is a zero tensor (inputs are already z-scored, so 0 ≈ feature mean).
    Returns a tensor shaped like `inputs` (B, T, F).
    """
    if torch is None:
        raise RuntimeError("torch is required for integrated_gradients")

    baseline = torch.zeros_like(inputs)
    alphas = torch.linspace(0.0, 1.0, steps, device=inputs.device).view(-1, 1, 1, 1)
    scaled = baseline.unsqueeze(0) + alphas * (inputs - baseline).unsqueeze(0)
    scaled = scaled.view(-1, inputs.size(1), inputs.size(2))
    scaled.requires_grad_(True)

    logits, _ = model(scaled)
    target_logits = logits[:, target_class].sum()
    grads = torch.autograd.grad(target_logits, scaled)[0]
    grads = grads.view(steps, *inputs.shape)
    avg_grads = grads.mean(dim=0)
    return (inputs - baseline) * avg_grads


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class StressForecastService:
    """Loads the trained BiLSTM + serves calibrated probabilities with XAI drivers."""

    def __init__(self, model_path: Path = MODEL_PATH) -> None:
        self._model_path = model_path
        self._model: Optional["StressForecastNet"] = None
        self._device: Optional["torch.device"] = None

    def is_ready(self) -> bool:
        return torch is not None and self._model_path.exists()

    def _ensure_loaded(self) -> Optional["StressForecastNet"]:
        if torch is None:
            logger.warning("PyTorch unavailable — stress forecast disabled.")
            return None
        if self._model is not None:
            return self._model
        if not self._model_path.exists():
            logger.warning("Stress forecast weights missing at %s — run train_forecast.py", self._model_path)
            return None
        self._device = torch.device("cpu")
        model = StressForecastNet()
        state = torch.load(self._model_path, map_location=self._device)
        model.load_state_dict(state["state_dict"] if isinstance(state, dict) and "state_dict" in state else state)
        model.eval()
        self._model = model
        return model

    async def forecast(
        self,
        lat: float,
        lon: float,
        lead_hours: int = 48,
        end_time: Optional[datetime] = None,
        top_k_drivers: int = 5,
    ) -> Optional[StressForecast]:
        """
        Run an inference. Returns ``None`` if the model isn't trained yet — the
        API layer (Phase 2) can fall back to the legacy fusion risk score.
        """
        model = self._ensure_loaded()
        if model is None:
            return None

        sequence = await feature_service.build_sequence(lat, lon, end_time=end_time)
        if sequence.shape != (SEQUENCE_LENGTH, len(FEATURE_COLUMNS)):
            raise RuntimeError(f"Unexpected feature shape {sequence.shape}")

        inputs = torch.from_numpy(sequence).unsqueeze(0)  # [1, 72, F]
        with torch.no_grad():
            logits, _attn = model(inputs)
            probs = torch.sigmoid(logits).squeeze(0).cpu().numpy()

        # Attribution: explain the *dominant* stress class so the payload stays small.
        dominant_idx = int(np.argmax(probs))
        try:
            attributions = integrated_gradients(model, inputs, target_class=dominant_idx).squeeze(0)
            per_feature = attributions.sum(dim=0).cpu().numpy()
            order = np.argsort(-np.abs(per_feature))[:top_k_drivers]
            drivers = [
                FeatureAttribution(feature=FEATURE_COLUMNS[i], contribution=float(per_feature[i]))
                for i in order
            ]
        except Exception as exc:
            logger.warning("IntegratedGradients failed: %s", exc)
            drivers = []

        dominant_prob = float(probs[dominant_idx])
        # Simple confidence proxy: distance from the 0.5 decision boundary, rescaled.
        confidence = float(min(1.0, abs(dominant_prob - 0.5) * 2.0))

        return StressForecast(
            lead_hours=lead_hours,
            heat_prob=float(probs[0]),
            water_prob=float(probs[1]),
            waterlog_prob=float(probs[2]),
            top_drivers=drivers,
            confidence=confidence,
            generated_at=datetime.now(timezone.utc),
        )


stress_forecast_service = StressForecastService()
