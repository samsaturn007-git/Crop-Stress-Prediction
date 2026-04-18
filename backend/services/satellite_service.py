"""
Sentinel-2 NDVI integration via the sentinelhub-py SDK.

Fetches recent NDVI scenes for a field polygon, filters cloudy scenes,
computes mean/std and a z-score vs. historical same-week baseline. The
heavy-lifting (OAuth token fetch + cloud evaluation) runs in a thread
pool because sentinelhub-py is synchronous.

This module degrades gracefully when credentials are not set — the
routers and fusion engine simply skip NDVI in that case.
"""

from __future__ import annotations

import asyncio
import io
import logging
import statistics
from datetime import date, datetime, timedelta
from typing import Any, Optional

import numpy as np

from config import settings

logger = logging.getLogger(__name__)


_EVAL_NDVI = """//VERSION=3
function setup() {
  return {
    input: [{bands: ["B04", "B08", "CLM", "SCL", "dataMask"]}],
    output: [
      {id: "ndvi", bands: 1, sampleType: "FLOAT32"},
      {id: "mask", bands: 1, sampleType: "UINT8"}
    ]
  };
}
function evaluatePixel(sample) {
  const ndvi = (sample.B08 - sample.B04) / (sample.B08 + sample.B04 + 1e-6);
  // Exclude clouds (CLM=1) and shadow/invalid SCL classes
  const bad = sample.CLM === 1 || sample.SCL === 3 || sample.SCL === 8 || sample.SCL === 9 || sample.SCL === 10 || sample.dataMask === 0;
  return {
    ndvi: [ndvi],
    mask: [bad ? 0 : 1]
  };
}
"""

# Expected NDVI range per crop × BBCH phase (literature approximations).
_CROP_BASELINE: dict[str, dict[tuple[int, int], float]] = {
    "tomato": {(0, 29): 0.35, (30, 59): 0.65, (60, 79): 0.78, (80, 99): 0.55},
    "potato": {(0, 29): 0.30, (30, 59): 0.65, (60, 79): 0.80, (80, 99): 0.55},
    "wheat":  {(0, 29): 0.30, (30, 59): 0.70, (60, 79): 0.80, (80, 99): 0.40},
    "corn":   {(0, 29): 0.30, (30, 59): 0.70, (60, 79): 0.85, (80, 99): 0.55},
    "apple":  {(0, 29): 0.45, (30, 59): 0.70, (60, 79): 0.82, (80, 99): 0.75},
    "grape":  {(0, 29): 0.40, (30, 59): 0.70, (60, 79): 0.80, (80, 99): 0.65},
    "_default": {(0, 29): 0.35, (30, 59): 0.65, (60, 79): 0.78, (80, 99): 0.55},
}


def expected_ndvi_for(crop_name: Optional[str], bbch: Optional[int]) -> float:
    key = (crop_name or "").lower().strip()
    table = _CROP_BASELINE.get(key, _CROP_BASELINE["_default"])
    b = bbch if bbch is not None else 50
    for (lo, hi), v in table.items():
        if lo <= b <= hi:
            return v
    return 0.6


def compute_zscore(mean_ndvi: float, history: list[dict]) -> Optional[float]:
    values = [float(h["mean_ndvi"]) for h in history if h.get("mean_ndvi") is not None]
    if len(values) < 3:
        return None
    mu = statistics.mean(values)
    sigma = statistics.pstdev(values) or 1e-6
    return round((mean_ndvi - mu) / sigma, 2)


def _extract_polygon_coords(boundary: Any) -> Optional[list[list[float]]]:
    if not isinstance(boundary, dict):
        return None
    if boundary.get("type") == "Polygon":
        coords = boundary.get("coordinates")
        return coords[0] if coords else None
    if boundary.get("type") == "MultiPolygon":
        coords = boundary.get("coordinates")
        if coords and coords[0]:
            return coords[0][0]
    return None


def _bbox(coords: list[list[float]]) -> tuple[float, float, float, float]:
    lons = [c[0] for c in coords]
    lats = [c[1] for c in coords]
    return (min(lons), min(lats), max(lons), max(lats))


def _sh_fetch_sync(boundary: Any, window_days: int = 30) -> Optional[dict]:
    """Synchronous fetch — runs in thread pool. Returns dict or None."""
    if not settings.sentinelhub_client_id or not settings.sentinelhub_client_secret:
        logger.info("sentinelhub credentials not set; skipping NDVI fetch")
        return None
    try:
        from sentinelhub import (
            BBox,
            CRS,
            DataCollection,
            Geometry,
            MimeType,
            SentinelHubRequest,
            SHConfig,
        )
    except ImportError:
        logger.warning("sentinelhub-py not installed")
        return None

    coords = _extract_polygon_coords(boundary)
    if not coords:
        return None

    config = SHConfig()
    config.sh_client_id = settings.sentinelhub_client_id
    config.sh_client_secret = settings.sentinelhub_client_secret
    if settings.sentinelhub_instance_id:
        config.instance_id = settings.sentinelhub_instance_id

    end = date.today()
    start = end - timedelta(days=window_days)

    # Build geometry + a reasonable-sized bbox for the request
    geom = Geometry(geometry={"type": "Polygon", "coordinates": [coords]}, crs=CRS.WGS84)
    bb = _bbox(coords)
    bbox = BBox(bbox=bb, crs=CRS.WGS84)

    try:
        req = SentinelHubRequest(
            evalscript=_EVAL_NDVI,
            input_data=[
                SentinelHubRequest.input_data(
                    data_collection=DataCollection.SENTINEL2_L2A,
                    time_interval=(start.isoformat(), end.isoformat()),
                    maxcc=settings.ndvi_max_cloud_cover / 100.0,
                    mosaicking_order="leastCC",
                )
            ],
            responses=[
                SentinelHubRequest.output_response("ndvi", MimeType.TIFF),
                SentinelHubRequest.output_response("mask", MimeType.TIFF),
            ],
            bbox=bbox,
            geometry=geom,
            size=(256, 256),
            config=config,
        )
        result = req.get_data()
    except Exception as exc:
        logger.warning("sentinelhub request failed: %s", exc)
        return None

    if not result or not result[0]:
        return None
    try:
        ndvi_arr = np.asarray(result[0]["ndvi"], dtype=np.float32)
        mask_arr = np.asarray(result[0]["mask"], dtype=np.uint8)
    except Exception:
        return None

    valid = mask_arr.astype(bool)
    if valid.sum() < 100:
        return None
    valid_pixels = ndvi_arr[valid]
    mean_ndvi = float(np.mean(valid_pixels))
    std_ndvi = float(np.std(valid_pixels))
    cloud_cover = float(100.0 - (valid.sum() / valid.size * 100.0))

    # Render raster as a simple colourised PNG for map overlay (red→green).
    raster_png = _colorise_ndvi(ndvi_arr, valid)

    return {
        "mean_ndvi": round(mean_ndvi, 3),
        "std_ndvi": round(std_ndvi, 3),
        "cloud_cover": round(cloud_cover, 1),
        "captured_at": end.isoformat(),
        "raster_png": raster_png,
        "bbox": {"min_lon": bb[0], "min_lat": bb[1], "max_lon": bb[2], "max_lat": bb[3]},
    }


def _colorise_ndvi(ndvi: np.ndarray, valid: np.ndarray) -> bytes:
    """Render NDVI array to a red→yellow→green PNG (transparent where invalid)."""
    try:
        from PIL import Image
    except ImportError:
        return b""

    h, w = ndvi.shape[:2]
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    # Clamp to -0.2..1.0 for colouring.
    clamped = np.clip(ndvi, -0.2, 1.0)
    norm = (clamped + 0.2) / 1.2  # 0..1
    # Simple red→yellow→green ramp
    r = np.clip((1.0 - norm) * 2, 0, 1)
    g = np.clip(norm * 2, 0, 1)
    b = np.zeros_like(r)
    rgba[..., 0] = (r * 255).astype(np.uint8)
    rgba[..., 1] = (g * 255).astype(np.uint8)
    rgba[..., 2] = (b * 255).astype(np.uint8)
    rgba[..., 3] = np.where(valid, 200, 0).astype(np.uint8)
    img = Image.fromarray(rgba, mode="RGBA")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


async def fetch_field_ndvi(boundary: Any, *, window_days: int = 30) -> Optional[dict]:
    """Async wrapper around the synchronous SentinelHub SDK call."""
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, _sh_fetch_sync, boundary, window_days)
