"""
Batch upload router — drone / mission processing.

Uses Supabase Storage signed upload URLs so the frontend uploads directly
to storage (not through FastAPI), then registers which keys landed and
submits the batch for async processing via the job queue.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import AuthUser, get_current_user
from config import settings
from database import _rest_url, _storage_url, get_client
from services import batch_aggregator
from services.job_queue import job_queue

logger = logging.getLogger(__name__)

router = APIRouter()


class CreateBatchBody(BaseModel):
    name: Optional[str] = None
    field_id: Optional[str] = None
    file_count: int


class RegisterItem(BaseModel):
    storage_key: str
    public_url: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    crop_name: Optional[str] = None


class RegisterBody(BaseModel):
    items: list[RegisterItem]


async def _signed_upload(storage_key: str) -> dict[str, str]:
    """Request a Supabase signed upload URL for this key.

    Falls back to deterministic URL if signed endpoint unavailable (the
    client can then proxy through FastAPI). Returns public URL too.
    """
    client = get_client()
    resp = await client.post(
        _storage_url(f"/object/upload/sign/crop-images/{storage_key}"),
        json={},
    )
    if resp.status_code != 200:
        # Legacy path for older Supabase
        alt = await client.post(
            _storage_url(f"/object/sign/crop-images/{storage_key}"),
            json={"expiresIn": 3600, "upload": True},
        )
        if alt.status_code != 200:
            raise HTTPException(
                status_code=500,
                detail=f"Unable to create signed upload URL: {resp.text[:200]}",
            )
        data = alt.json()
    else:
        data = resp.json()
    public_url = f"{settings.supabase_url}/storage/v1/object/public/crop-images/{storage_key}"
    return {
        "storage_key": storage_key,
        "upload_url": data.get("signedUrl") or data.get("signed_url") or data.get("url") or "",
        "token": data.get("token", ""),
        "public_url": public_url,
    }


@router.post("")
async def create_batch(
    body: CreateBatchBody,
    user: AuthUser = Depends(get_current_user),
):
    if body.file_count < 1:
        raise HTTPException(status_code=400, detail="file_count must be >= 1")
    if body.file_count > settings.batch_max_files:
        raise HTTPException(status_code=400, detail=f"Max files per batch: {settings.batch_max_files}")

    batch_id = str(uuid.uuid4())
    row = {
        "id": batch_id,
        "user_id": user.id,
        "field_id": body.field_id,
        "name": body.name or f"Batch {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')}",
        "total_images": 0,
        "status": "queued",
    }
    client = get_client()
    resp = await client.post(
        _rest_url("batches"),
        json=row,
        headers={"Prefer": "return=representation"},
    )
    resp.raise_for_status()
    batch = resp.json()[0]

    # Pre-issue signed upload URLs.
    uploads: list[dict] = []
    for _ in range(body.file_count):
        storage_key = f"batches/{user.id}/{batch_id}/{uuid.uuid4().hex}.jpg"
        try:
            uploads.append(await _signed_upload(storage_key))
        except HTTPException:
            # Fallback — client will use /api/batches/{id}/upload proxy (not implemented here)
            uploads.append({
                "storage_key": storage_key,
                "upload_url": "",
                "token": "",
                "public_url": f"{settings.supabase_url}/storage/v1/object/public/crop-images/{storage_key}",
            })

    return {"batch": batch, "uploads": uploads}


@router.post("/{batch_id}/register")
async def register_batch_images(
    batch_id: str,
    body: RegisterBody,
    user: AuthUser = Depends(get_current_user),
):
    if not body.items:
        raise HTTPException(status_code=400, detail="items is empty")
    client = get_client()

    # Verify batch ownership
    check = await client.get(
        _rest_url("batches"),
        params={"id": f"eq.{batch_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if check.status_code != 200 or not check.json():
        raise HTTPException(status_code=404, detail="Batch not found")

    analyses_rows = []
    now = datetime.now(timezone.utc).isoformat()
    for item in body.items:
        analyses_rows.append({
            "id": str(uuid.uuid4()),
            "user_id": user.id,
            "batch_id": batch_id,
            "image_path": item.public_url,
            "crop_name": item.crop_name or "Unknown",
            "latitude": item.latitude or 0.0,
            "longitude": item.longitude or 0.0,
            "processing_status": "pending",
            "risk_score": 0.0,
            "risk_band": "Low",
            "primary_cause": "pending",
            "explanation": "",
            "recommendations": [],
            "contributing_factors": [],
            "created_at": now,
        })

    resp = await client.post(
        _rest_url("analyses"),
        json=analyses_rows,
        headers={"Prefer": "return=minimal"},
    )
    if resp.status_code not in (200, 201):
        raise HTTPException(status_code=500, detail=f"Registration failed: {resp.text[:200]}")

    # Update total_images on the batch.
    await client.patch(
        _rest_url("batches"),
        params={"id": f"eq.{batch_id}"},
        json={"total_images": len(analyses_rows)},
    )
    return {"registered": len(analyses_rows)}


@router.post("/{batch_id}/submit")
async def submit_batch(
    batch_id: str,
    user: AuthUser = Depends(get_current_user),
):
    client = get_client()
    check = await client.get(
        _rest_url("batches"),
        params={"id": f"eq.{batch_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if check.status_code != 200 or not check.json():
        raise HTTPException(status_code=404, detail="Batch not found")
    batch = check.json()[0]

    await client.patch(
        _rest_url("batches"),
        params={"id": f"eq.{batch_id}"},
        json={"status": "processing"},
    )
    await job_queue.enqueue(
        "process_batch",
        {"batch_id": batch_id, "user_id": user.id},
        max_attempts=1,
    )
    return {**batch, "status": "processing"}


@router.get("")
async def list_batches(user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.get(
        _rest_url("batches"),
        params={
            "user_id": f"eq.{user.id}",
            "order": "created_at.desc",
            "limit": "50",
        },
    )
    resp.raise_for_status()
    return {"batches": resp.json()}


@router.get("/{batch_id}")
async def get_batch(batch_id: str, user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.get(
        _rest_url("batches"),
        params={"id": f"eq.{batch_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if resp.status_code != 200 or not resp.json():
        raise HTTPException(status_code=404, detail="Batch not found")
    return resp.json()[0]


@router.get("/{batch_id}/summary")
async def batch_summary(batch_id: str, user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.get(
        _rest_url("batches"),
        params={"id": f"eq.{batch_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if resp.status_code != 200 or not resp.json():
        raise HTTPException(status_code=404, detail="Batch not found")
    return await batch_aggregator.aggregate(batch_id)
