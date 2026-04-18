"""
HSV-based leaf disease severity estimator.

Lightweight proxy for the fraction of leaf area affected by disease symptoms.
Runs in <200ms per image. Not ground truth — label as "estimated" in UI.
"""

from __future__ import annotations

import logging
from pathlib import Path

import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)


def estimate_severity(image_path: Path, stress_category: str | None = None) -> float:
    """
    Return severity as a percentage (0–100) of diseased leaf area.

    Healthy images short-circuit to 0.0.
    """
    if stress_category == "Healthy":
        return 0.0

    try:
        img = Image.open(image_path).convert("RGB")
        # Downscale for speed — 256px on the long edge is plenty.
        img.thumbnail((256, 256))
        rgb = np.asarray(img, dtype=np.float32) / 255.0
    except Exception as exc:
        logger.warning("severity_service: failed to open image %s: %s", image_path, exc)
        return 0.0

    hsv = _rgb_to_hsv(rgb)
    h = hsv[..., 0] * 360.0  # 0-360
    s = hsv[..., 1] * 100.0  # 0-100
    v = hsv[..., 2] * 100.0  # 0-100

    # Leaf mask: green pixels (H 60–150 on the 360° wheel, i.e. ~[30,90] in 0-180 scale).
    # We also require moderate saturation and brightness to reject shadows/background.
    green_mask = (h >= 60) & (h <= 150) & (s > 25) & (v > 24)

    # Diseased symptoms within the plant region:
    # yellowing, brown necrosis, dark spots.
    yellowing = (h >= 40) & (h <= 70) & (s > 40) & (v > 40)
    necrotic = (h >= 15) & (h <= 45) & (s > 25) & (v < 60)
    dark_spots = (v < 32)

    # Consider only diseased pixels that are adjacent in color to typical leaves
    # (we use a looser plant region defined by either green OR yellow/brown hues).
    plant_region = green_mask | yellowing | necrotic
    diseased = (yellowing | necrotic | dark_spots) & plant_region & ~green_mask

    leaf_pixels = int(green_mask.sum())
    diseased_pixels = int(diseased.sum())
    denom = leaf_pixels + diseased_pixels
    if denom < 200:  # too little plant in frame
        return 0.0

    pct = 100.0 * diseased_pixels / denom
    return round(float(max(0.0, min(100.0, pct))), 1)


def _rgb_to_hsv(rgb: np.ndarray) -> np.ndarray:
    """Vectorized RGB→HSV conversion. Input/output in 0-1 range."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    cmax = np.max(rgb, axis=-1)
    cmin = np.min(rgb, axis=-1)
    delta = cmax - cmin

    h = np.zeros_like(cmax)
    mask = delta > 1e-6
    rc = np.where((cmax == r) & mask, ((g - b) / np.where(delta == 0, 1, delta)) % 6, 0)
    gc = np.where((cmax == g) & mask, ((b - r) / np.where(delta == 0, 1, delta)) + 2, 0)
    bc = np.where((cmax == b) & mask, ((r - g) / np.where(delta == 0, 1, delta)) + 4, 0)
    h = (rc + gc + bc) / 6.0
    h = np.where(h < 0, h + 1.0, h)

    s = np.where(cmax > 1e-6, delta / np.where(cmax == 0, 1, cmax), 0)
    v = cmax
    return np.stack([h, s, v], axis=-1)
