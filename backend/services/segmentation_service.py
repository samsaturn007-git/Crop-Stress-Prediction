"""
SAM-based leaf + lesion segmentation.

Upgrades the HSV severity proxy to pixel-precise masks. Runs lazily:
- If ``settings.sam_enabled`` is false, returns ``None``.
- Weights are cached under ``~/.cache/cropguard/sam``.
- MobileSAM preferred (40MB, CPU-feasible); ``vit_b`` as fallback.
- Per-leaf lesion detection reuses the HSV logic confined to each mask.

Output payload is JSON-friendly (polygon outlines, not raw arrays).
"""

from __future__ import annotations

import base64
import io
import logging
from pathlib import Path
from typing import Any, Optional

import numpy as np
from PIL import Image

from config import settings

logger = logging.getLogger(__name__)


_SAM_CHECKPOINTS = {
    "mobile": "mobile_sam.pt",
    "vit_b": "sam_vit_b_01ec64.pth",
}

_sam_model = None  # cached between calls


def _weights_path() -> Path:
    from config import settings
    root = Path.home() / ".cache" / "cropguard" / "sam"
    root.mkdir(parents=True, exist_ok=True)
    return root / _SAM_CHECKPOINTS.get(settings.sam_model_variant, "mobile_sam.pt")


def _lazy_load_sam():
    """Return a ``SamAutomaticMaskGenerator`` or ``None`` if deps missing."""
    global _sam_model
    if _sam_model is not None:
        return _sam_model
    if not settings.sam_enabled:
        return None
    try:
        if settings.sam_model_variant == "mobile":
            from mobile_sam import SamAutomaticMaskGenerator, sam_model_registry
            ckpt = _weights_path()
            if not ckpt.exists():
                logger.warning("MobileSAM checkpoint missing at %s", ckpt)
                return None
            sam = sam_model_registry["vit_t"](checkpoint=str(ckpt))
        else:
            from segment_anything import SamAutomaticMaskGenerator, sam_model_registry
            ckpt = _weights_path()
            if not ckpt.exists():
                logger.warning("SAM checkpoint missing at %s", ckpt)
                return None
            sam = sam_model_registry["vit_b"](checkpoint=str(ckpt))
        _sam_model = SamAutomaticMaskGenerator(sam, points_per_side=16, pred_iou_thresh=0.85)
        return _sam_model
    except Exception as exc:
        logger.warning("SAM load failed (%s) — falling back to HSV-only", exc)
        return None


def _mask_to_polygon(mask: np.ndarray, max_points: int = 60) -> list[list[float]]:
    """Simplify a boolean mask to a coarse polygon outline."""
    try:
        import cv2
    except ImportError:
        return []
    mask_u8 = (mask.astype(np.uint8) * 255)
    contours, _ = cv2.findContours(mask_u8, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return []
    # Pick largest contour
    c = max(contours, key=cv2.contourArea)
    epsilon = 0.01 * cv2.arcLength(c, True)
    approx = cv2.approxPolyDP(c, epsilon, True)
    pts = approx.reshape(-1, 2).tolist()
    if len(pts) > max_points:
        step = max(1, len(pts) // max_points)
        pts = pts[::step]
    return [[float(x), float(y)] for x, y in pts]


def _hsv_lesion_mask(rgb: np.ndarray) -> np.ndarray:
    """Reuse severity_service's lesion detector. Returns boolean mask."""
    hsv_img = _rgb_to_hsv(rgb.astype(np.float32) / 255.0)
    h = hsv_img[..., 0] * 360.0
    s = hsv_img[..., 1] * 100.0
    v = hsv_img[..., 2] * 100.0
    yellowing = (h >= 40) & (h <= 70) & (s > 40) & (v > 40)
    necrotic = (h >= 15) & (h <= 45) & (s > 25) & (v < 60)
    dark_spots = v < 32
    green_mask = (h >= 60) & (h <= 150) & (s > 25) & (v > 24)
    return (yellowing | necrotic | dark_spots) & ~green_mask


def _rgb_to_hsv(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    cmax = np.max(rgb, axis=-1)
    cmin = np.min(rgb, axis=-1)
    delta = cmax - cmin
    mask = delta > 1e-6
    rc = np.where((cmax == r) & mask, ((g - b) / np.where(delta == 0, 1, delta)) % 6, 0)
    gc = np.where((cmax == g) & mask, ((b - r) / np.where(delta == 0, 1, delta)) + 2, 0)
    bc = np.where((cmax == b) & mask, ((r - g) / np.where(delta == 0, 1, delta)) + 4, 0)
    h = (rc + gc + bc) / 6.0
    h = np.where(h < 0, h + 1.0, h)
    s = np.where(cmax > 1e-6, delta / np.where(cmax == 0, 1, cmax), 0)
    v = cmax
    return np.stack([h, s, v], axis=-1)


def _connected_components(mask: np.ndarray, min_area: int = 8) -> list[dict]:
    try:
        import cv2
    except ImportError:
        return []
    num, labels, stats, centroids = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=8)
    out: list[dict] = []
    # skip label 0 (background)
    for i in range(1, num):
        area = int(stats[i, cv2.CC_STAT_AREA])
        if area < min_area:
            continue
        x = int(stats[i, cv2.CC_STAT_LEFT])
        y = int(stats[i, cv2.CC_STAT_TOP])
        w = int(stats[i, cv2.CC_STAT_WIDTH])
        h = int(stats[i, cv2.CC_STAT_HEIGHT])
        cx, cy = float(centroids[i][0]), float(centroids[i][1])
        out.append({"area_px": area, "centroid": [cx, cy], "bbox": [x, y, w, h]})
    return out


def segment_leaves(image_path: Path, max_leaves: int = 12) -> Optional[dict[str, Any]]:
    """Run SAM on the image and compute per-leaf severity + lesion stats.

    Returns None when SAM is disabled or unavailable — the caller should
    fall back to the HSV proxy in that case.
    """
    mask_gen = _lazy_load_sam()
    if mask_gen is None:
        return None
    try:
        img = Image.open(image_path).convert("RGB")
        img.thumbnail((1024, 1024))
        rgb = np.asarray(img)
    except Exception as exc:
        logger.warning("segmentation_service: open failed: %s", exc)
        return None

    try:
        masks = mask_gen.generate(rgb)
    except Exception as exc:
        logger.warning("SAM generate failed: %s", exc)
        return None

    # Filter + sort masks by area desc; keep plausible leaves.
    leaf_masks: list[dict] = []
    for m in masks:
        seg = m.get("segmentation")
        if seg is None:
            continue
        area = int(np.sum(seg))
        if area < (rgb.shape[0] * rgb.shape[1] * 0.005):  # <0.5%
            continue
        leaf_masks.append({"mask": seg, "area": area, "bbox": m.get("bbox")})
        if len(leaf_masks) >= max_leaves:
            break

    lesion_detections: list[dict] = []
    polygons: list[dict] = []
    total_leaf_area = 0
    total_lesion_area = 0

    lesion_mask_all = _hsv_lesion_mask(rgb)

    for idx, lm in enumerate(leaf_masks):
        m = lm["mask"]
        total_leaf_area += int(np.sum(m))
        lesion_in_leaf = lesion_mask_all & m
        lesion_area = int(np.sum(lesion_in_leaf))
        total_lesion_area += lesion_area
        comps = _connected_components(lesion_in_leaf)
        for c in comps:
            c["leaf_index"] = idx
        lesion_detections.extend(comps)
        polygons.append({"polygon": _mask_to_polygon(m)})

    if total_leaf_area == 0:
        return None
    severity_precise = round(100.0 * total_lesion_area / total_leaf_area, 2)

    return {
        "leaf_count": len(leaf_masks),
        "lesion_count": len(lesion_detections),
        "severity_precise": severity_precise,
        "lesions": lesion_detections,
        "masks": polygons,
        "image_width": int(rgb.shape[1]),
        "image_height": int(rgb.shape[0]),
    }
