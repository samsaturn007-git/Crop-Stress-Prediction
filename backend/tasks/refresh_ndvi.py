"""
Job handler + utility to refresh NDVI data for fields.

Enqueued per-field from ``/api/fields/{id}/ndvi/refresh``. Skips the
Sentinel Hub call if the last capture is newer than the Sentinel-2
revisit time (5 days). Uploads the raster PNG to Supabase Storage.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from config import settings
from database import _rest_url, _storage_url, get_client
from services import satellite_service
from services.job_queue import job_queue

logger = logging.getLogger(__name__)

_RASTERS_BUCKET = "ndvi-rasters"
_REVISIT_DAYS = 5


async def _latest_history(field_id: str, limit: int = 120) -> list[dict]:
    client = get_client()
    resp = await client.get(
        _rest_url("field_ndvi_history"),
        params={
            "field_id": f"eq.{field_id}",
            "order": "captured_at.desc",
            "limit": str(limit),
        },
    )
    if resp.status_code != 200:
        return []
    return resp.json()


async def _upload_raster(field_id: str, png_bytes: bytes) -> Optional[str]:
    if not png_bytes:
        return None
    key = f"{field_id}/{uuid.uuid4().hex}.png"
    client = get_client()
    resp = await client.post(
        _storage_url(f"/object/{_RASTERS_BUCKET}/{key}"),
        content=png_bytes,
        headers={"Content-Type": "image/png", "Prefer": ""},
    )
    if resp.status_code not in (200, 201):
        # Bucket may not exist yet — fall back to crop-images bucket with raster/ prefix
        resp = await client.post(
            _storage_url(f"/object/crop-images/ndvi/{key}"),
            content=png_bytes,
            headers={"Content-Type": "image/png", "Prefer": ""},
        )
        if resp.status_code not in (200, 201):
            logger.warning("ndvi raster upload failed: %s", resp.status_code)
            return None
        return f"{settings.supabase_url}/storage/v1/object/public/crop-images/ndvi/{key}"
    return f"{settings.supabase_url}/storage/v1/object/public/{_RASTERS_BUCKET}/{key}"


async def refresh_field(field: dict, *, force: bool = False) -> Optional[dict]:
    field_id = field["id"]
    history = await _latest_history(field_id, limit=1)
    if history and not force:
        try:
            last = datetime.fromisoformat(history[0]["captured_at"])
            if (datetime.utcnow().date() - last.date()).days < _REVISIT_DAYS:
                return history[0]
        except Exception:
            pass

    result = await satellite_service.fetch_field_ndvi(field.get("boundary"))
    if not result:
        return None

    raster_url = await _upload_raster(field_id, result.get("raster_png") or b"")
    full_history = await _latest_history(field_id)
    zscore = satellite_service.compute_zscore(result["mean_ndvi"], full_history)

    row = {
        "field_id": field_id,
        "captured_at": result["captured_at"],
        "mean_ndvi": result["mean_ndvi"],
        "std_ndvi": result["std_ndvi"],
        "cloud_cover": result["cloud_cover"],
        "zscore": zscore,
        "raster_url": raster_url,
    }
    client = get_client()
    resp = await client.post(
        _rest_url("field_ndvi_history"),
        json=row,
        headers={"Prefer": "resolution=merge-duplicates,return=representation"},
    )
    if resp.status_code not in (200, 201):
        logger.warning("ndvi insert failed: %s", resp.text[:200])
        return None
    rows = resp.json()
    return rows[0] if rows else row


@job_queue.handler("refresh_ndvi")
async def refresh_ndvi_job(payload: dict[str, Any]) -> dict[str, Any]:
    field_id = payload.get("field_id")
    if not field_id:
        return {"ok": False, "error": "missing field_id"}
    client = get_client()
    resp = await client.get(
        _rest_url("fields"),
        params={"id": f"eq.{field_id}", "limit": "1"},
    )
    if resp.status_code != 200 or not resp.json():
        return {"ok": False, "error": "field not found"}
    field = resp.json()[0]
    if field.get("is_greenhouse"):
        return {"ok": True, "skipped": "greenhouse"}
    if (field.get("area_hectares") or 0) < settings.ndvi_min_field_ha:
        return {"ok": True, "skipped": "too_small"}
    entry = await refresh_field(field, force=bool(payload.get("force")))
    return {"ok": True, "entry_id": (entry or {}).get("id")}


@job_queue.handler("refresh_ndvi_all")
async def refresh_ndvi_all(payload: dict[str, Any]) -> dict[str, Any]:
    """Enqueue a per-field job for every eligible field."""
    client = get_client()
    resp = await client.get(
        _rest_url("fields"),
        params={"select": "id,boundary,area_hectares,is_greenhouse,farm_id"},
    )
    if resp.status_code != 200:
        return {"ok": False}
    count = 0
    for f in resp.json() or []:
        if not f.get("boundary") or f.get("is_greenhouse"):
            continue
        if (f.get("area_hectares") or 0) < settings.ndvi_min_field_ha:
            continue
        await job_queue.enqueue("refresh_ndvi", {"field_id": f["id"]})
        count += 1
    return {"ok": True, "enqueued": count}
