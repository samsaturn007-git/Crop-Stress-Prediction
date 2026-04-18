"""Crop phenology — BBCH-stage estimation from days-since-planting."""

from __future__ import annotations

import json
import logging
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)

_BBCH_LABELS_50 = [
    (0, "Sowing"),
    (9, "Emergence"),
    (19, "Leaf development"),
    (29, "Tillering / branching"),
    (39, "Stem elongation"),
    (49, "Booting / pre-flowering"),
    (59, "Inflorescence emergence"),
    (65, "Full flowering"),
    (69, "Flowering complete"),
    (75, "Fruit / grain development"),
    (85, "Ripening"),
    (89, "Full maturity"),
    (99, "Post-harvest / senescence"),
]


class PhenologyService:
    def __init__(self):
        path = Path(__file__).parent.parent / "data" / "bbch_stages.json"
        try:
            with open(path) as f:
                data = json.load(f)
            self._table = {k: v for k, v in data.items() if not k.startswith("_") or k == "_default"}
        except Exception as exc:
            logger.warning("Failed to load bbch_stages.json: %s", exc)
            self._table = {
                "_default": [
                    [0, 0, "Sowing"],
                    [30, 19, "Leaf development"],
                    [60, 59, "Flowering"],
                    [100, 89, "Maturity"],
                ]
            }

    def estimate_bbch(self, crop: Optional[str], days: int) -> int:
        """Interpolate BBCH code from anchor table for a crop and days-since-planting."""
        anchors = self._anchors_for(crop)
        if not anchors:
            return 0
        days = max(0, int(days))
        if days <= anchors[0][0]:
            return int(anchors[0][1])
        if days >= anchors[-1][0]:
            return int(anchors[-1][1])
        for i in range(len(anchors) - 1):
            d0, b0, _ = anchors[i]
            d1, b1, _ = anchors[i + 1]
            if d0 <= days <= d1:
                span = d1 - d0
                frac = (days - d0) / span if span else 0
                return int(round(b0 + frac * (b1 - b0)))
        return int(anchors[-1][1])

    def estimate_bbch_from_cycle(
        self,
        crop: str,
        planted_at: str,
        reference: Optional[datetime] = None,
    ) -> int:
        """Estimate BBCH given the cycle's planting date (ISO) and a reference time."""
        ref = reference or datetime.now(timezone.utc)
        try:
            d0 = date.fromisoformat(planted_at[:10])
        except Exception:
            return 0
        days = (ref.date() - d0).days
        return self.estimate_bbch(crop, days)

    def stage_label(self, bbch: int, crop: Optional[str] = None) -> str:
        """Human label for a BBCH code, preferring crop-specific anchors when close."""
        anchors = self._anchors_for(crop)
        if anchors:
            # Pick the anchor whose BBCH is closest (tie-breaker: not past it).
            best = min(anchors, key=lambda a: abs(int(a[1]) - bbch))
            return str(best[2])
        # Fall back to generic 10-step bands.
        for threshold, label in reversed(_BBCH_LABELS_50):
            if bbch >= threshold:
                return label
        return "Sowing"

    def _anchors_for(self, crop: Optional[str]) -> list:
        key = (crop or "").lower().strip()
        if key in self._table:
            return self._table[key]
        # Lenient match on substrings ("tomato plant" → "tomato").
        for name, anchors in self._table.items():
            if name == "_default":
                continue
            if name in key:
                return anchors
        return self._table.get("_default", [])


phenology_service = PhenologyService()
