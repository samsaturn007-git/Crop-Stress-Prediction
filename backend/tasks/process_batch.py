"""
Background handler that processes all pending analyses for a batch.

Pulls each pending row, downloads the image, runs ML + severity, updates
the analysis row with results, and increments processed_count /
failed_count on the batch. Marks the batch complete at end.
"""

from __future__ import annotations

import asyncio
import logging
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from config import settings
from database import _rest_url, get_client
from services import batch_aggregator
from services.job_queue import job_queue
from services.ml_service import ml_service
from services.severity_service import estimate_severity

logger = logging.getLogger(__name__)


async def _download_image(url: str, dest: Path) -> bool:
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(url)
            r.raise_for_status()
            dest.write_bytes(r.content)
        return True
    except Exception as exc:
        logger.warning("batch image download failed (%s): %s", url, exc)
        return False


async def _run_ml_sync(path: Path):
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, ml_service.classify, path)


async def _process_one(analysis: dict) -> bool:
    image_url = analysis.get("image_path")
    if not image_url:
        return False
    client = get_client()
    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        if not await _download_image(image_url, tmp_path):
            return False

        if not ml_service.is_loaded:
            ml_service.load()

        visual = await _run_ml_sync(tmp_path)
        severity = estimate_severity(tmp_path, visual.stress_category)

        # Small risk score for batch rows: blend visual stress + severity.
        risk = min(100.0, 0.65 * visual.visual_stress_score + 0.35 * min(100.0, severity * 3.3))

        all_preds = [p.model_dump() for p in visual.top_5_predictions]
        patch = {
            "top_prediction": visual.top_prediction,
            "confidence": visual.top_confidence,
            "stress_category": visual.stress_category,
            "all_predictions": all_preds,
            "severity_pct": severity,
            "risk_score": round(risk, 1),
            "risk_band": "Severe" if risk >= 75 else "High" if risk >= 50 else "Moderate" if risk >= 25 else "Low",
            "primary_cause": "Visual Analysis",
            "explanation": visual.explanation,
            "processing_status": "complete",
        }
        resp = await client.patch(
            _rest_url("analyses"),
            params={"id": f"eq.{analysis['id']}"},
            json=patch,
        )
        return resp.status_code in (200, 204)
    except Exception as exc:
        logger.warning("process_one failed for %s: %s", analysis.get("id"), exc)
        try:
            await client.patch(
                _rest_url("analyses"),
                params={"id": f"eq.{analysis['id']}"},
                json={"processing_status": "failed", "primary_cause": f"processing_error: {str(exc)[:100]}"},
            )
        except Exception:
            pass
        return False
    finally:
        try:
            tmp_path.unlink(missing_ok=True)
        except Exception:
            pass


@job_queue.handler("process_batch")
async def process_batch(payload: dict[str, Any]) -> dict[str, Any]:
    batch_id = payload.get("batch_id")
    if not batch_id:
        return {"ok": False, "error": "missing batch_id"}
    client = get_client()

    # Fetch all pending analyses.
    resp = await client.get(
        _rest_url("analyses"),
        params={
            "batch_id": f"eq.{batch_id}",
            "processing_status": "eq.pending",
            "select": "id,image_path,latitude,longitude",
            "order": "created_at.asc",
        },
    )
    resp.raise_for_status()
    rows = resp.json() or []

    processed = 0
    failed = 0
    for row in rows:
        ok = await _process_one(row)
        if ok:
            processed += 1
        else:
            failed += 1
        # Update progress after each image.
        await client.patch(
            _rest_url("batches"),
            params={"id": f"eq.{batch_id}"},
            json={"processed_count": processed, "failed_count": failed},
        )

    # Finalise batch + compute summary.
    try:
        summary = await batch_aggregator.aggregate(batch_id)
    except Exception as exc:
        logger.warning("aggregator failed: %s", exc)
        summary = None

    status = "completed" if failed == 0 else ("failed" if processed == 0 else "completed")
    await client.patch(
        _rest_url("batches"),
        params={"id": f"eq.{batch_id}"},
        json={
            "status": status,
            "processed_count": processed,
            "failed_count": failed,
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "summary": summary,
        },
    )
    return {"ok": True, "processed": processed, "failed": failed}
