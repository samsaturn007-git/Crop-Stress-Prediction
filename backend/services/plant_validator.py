"""
Fast image gate: rejects non-plant uploads before running disease inference.

The PlantVillage classifier has no "not a plant" output and will confidently
mislabel any input (faces, cars, landscapes, solid colors, etc.). This module
uses an HSV color heuristic + saturation/variance checks to confirm the frame
plausibly contains leaf/crop material before the ML model runs.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)

# Fraction of frame that must be plant-colored (green + yellow + brown combined).
MIN_PLANT_COVERAGE = 0.08
# Fraction that must be living-green tissue. Lower bound so severely diseased
# leaves (mostly brown/yellow) can still pass via plant_coverage.
MIN_GREEN_COVERAGE = 0.03
# Minimum saturation variance — rejects flat solid-color images.
MIN_SATURATION_STD = 8.0


@dataclass
class PlantValidationResult:
    is_plant: bool
    plant_coverage: float
    green_coverage: float
    saturation_std: float
    reason: str | None = None


def validate_is_plant(image_path: Path) -> PlantValidationResult:
    """Return whether the image contains enough vegetation to be a crop photo."""
    try:
        img = Image.open(image_path).convert("RGB")
        img.thumbnail((256, 256))
        rgb = np.asarray(img, dtype=np.float32) / 255.0
    except Exception as exc:
        logger.warning("plant_validator: failed to open %s: %s", image_path, exc)
        return PlantValidationResult(False, 0.0, 0.0, 0.0, "Could not decode image")

    total = rgb.shape[0] * rgb.shape[1]
    if total == 0:
        return PlantValidationResult(False, 0.0, 0.0, 0.0, "Empty image")

    hsv = _rgb_to_hsv(rgb)
    h = hsv[..., 0] * 360.0
    s = hsv[..., 1] * 100.0
    v = hsv[..., 2] * 100.0

    green_mask = (h >= 55) & (h <= 160) & (s > 20) & (v > 20) & (v < 95)
    yellow_mask = (h >= 35) & (h <= 65) & (s > 30) & (v > 30)
    brown_mask = (h >= 15) & (h <= 40) & (s > 20) & (v > 15) & (v < 70)
    plant_mask = green_mask | yellow_mask | brown_mask

    green_coverage = float(green_mask.sum()) / total
    plant_coverage = float(plant_mask.sum()) / total
    saturation_std = float(s.std())

    if saturation_std < MIN_SATURATION_STD:
        return PlantValidationResult(
            False, plant_coverage, green_coverage, saturation_std,
            "Image looks flat or uniform. Please upload a clear close-up of the crop.",
        )

    if green_coverage < MIN_GREEN_COVERAGE and plant_coverage < MIN_PLANT_COVERAGE:
        return PlantValidationResult(
            False, plant_coverage, green_coverage, saturation_std,
            "Image does not appear to contain a crop or leaf. "
            "Please upload a close-up photo of the plant.",
        )

    return PlantValidationResult(True, plant_coverage, green_coverage, saturation_std)


def _rgb_to_hsv(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    cmax = np.max(rgb, axis=-1)
    cmin = np.min(rgb, axis=-1)
    delta = cmax - cmin

    mask = delta > 1e-6
    safe_delta = np.where(delta == 0, 1, delta)
    rc = np.where((cmax == r) & mask, ((g - b) / safe_delta) % 6, 0)
    gc = np.where((cmax == g) & mask, ((b - r) / safe_delta) + 2, 0)
    bc = np.where((cmax == b) & mask, ((r - g) / safe_delta) + 4, 0)
    h = (rc + gc + bc) / 6.0
    h = np.where(h < 0, h + 1.0, h)
    s = np.where(cmax > 1e-6, delta / np.where(cmax == 0, 1, cmax), 0)
    v = cmax
    return np.stack([h, s, v], axis=-1)
