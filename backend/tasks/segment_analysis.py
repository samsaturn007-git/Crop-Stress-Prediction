"""
Async SAM segmentation handler.

Queued from analyze_full and the per-analysis endpoint. Downloads the
analysis image, runs SAM, uploads the mask polygon JSON to storage and
patches the analysis row with precise severity + lesion count.
"""

from __future__ import annotations

import asyncio
import json
import logging
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from config import settings
from database import _rest_url, _storage_url, get_client
from services import segmentation_service
from services.job_queue import job_queue

logger = logging.getLogger(__name__)

_SEG_BUCKET = "crop-images"


async def _download(url: str, dest: Path) -> bool:
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(url)
            r.raise_for_status()
            dest.write_bytes(r.content)
        return True
    except Exception as exc:
        logger.warning("segment: download failed: %s", exc)
        return False


async def _upload_mask(analysis_id: str, payload: dict) -> str | None:
    client = get_client()
    key = f"segmentation/{analysis_id}.json"
    body = json.dumps(payload).encode()
    resp = await client.post(
        _storage_url(f"/object/{_SEG_BUCKET}/{key}"),
        content=body,
        headers={"Content-Type": "application/json", "Prefer": ""},
    )
    if resp.status_code not in (200, 201):
        return None
    return f"{settings.supabase_url}/storage/v1/object/public/{_SEG_BUCKET}/{key}"


@job_queue.handler("segment_analysis")
async def segment_analysis_job(payload: dict[str, Any]) -> dict[str, Any]:
    analysis_id = payload.get("analysis_id")
    if not analysis_id:
        return {"ok": False}
    client = get_client()

    resp = await client.get(
        _rest_url("analyses"),
        params={"id": f"eq.{analysis_id}", "limit": "1", "select": "id,image_path"},
    )
    if resp.status_code != 200 or not resp.json():
        return {"ok": False, "error": "analysis not found"}
    analysis = resp.json()[0]
    image_url = analysis.get("image_path")
    if not image_url:
        return {"ok": False, "error": "no image"}

    await client.patch(
        _rest_url("analyses"),
        params={"id": f"eq.{analysis_id}"},
        json={"segmentation_status": "pending"},
    )

    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        if not await _download(image_url, tmp_path):
            raise RuntimeError("download_failed")

        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None, segmentation_service.segment_leaves, tmp_path
        )
        if not result:
            await client.patch(
                _rest_url("analyses"),
                params={"id": f"eq.{analysis_id}"},
                json={"segmentation_status": "failed"},
            )
            return {"ok": False, "error": "sam_unavailable"}

        url = await _upload_mask(analysis_id, result)
        patch = {
            "leaf_count": result["leaf_count"],
            "lesion_count": result["lesion_count"],
            "severity_precise": result["severity_precise"],
            "segmentation_url": url,
            "segmentation_status": "ready",
        }
        await client.patch(
            _rest_url("analyses"),
            params={"id": f"eq.{analysis_id}"},
            json=patch,
        )
        return {"ok": True, **patch}
    except Exception as exc:
        logger.exception("segmentation failed")
        await client.patch(
            _rest_url("analyses"),
            params={"id": f"eq.{analysis_id}"},
            json={"segmentation_status": "failed"},
        )
        return {"ok": False, "error": str(exc)}
    finally:
        try:
            tmp_path.unlink(missing_ok=True)
        except Exception:
            pass
