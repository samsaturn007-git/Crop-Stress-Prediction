from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import AuthUser, get_current_user
from database import _rest_url, get_client
from services.cycle_service import cycle_service
from services.field_service import field_service
from services.history_service import history_service
from services.job_queue import job_queue

router = APIRouter()


class FieldPatch(BaseModel):
    name: Optional[str] = None
    crop_name: Optional[str] = None
    boundary: Optional[Any] = None
    planted_at: Optional[str] = None
    centroid_lat: Optional[float] = None
    centroid_lon: Optional[float] = None


class CycleCreate(BaseModel):
    crop_name: str
    variety: Optional[str] = None
    planted_at: str  # YYYY-MM-DD
    expected_harvest_at: Optional[str] = None


class CycleEnd(BaseModel):
    harvested_at: str  # YYYY-MM-DD


@router.get("/{field_id}")
async def get_field(field_id: str, user: AuthUser = Depends(get_current_user)):
    f = await field_service.get(user.id, field_id)
    if not f:
        raise HTTPException(status_code=404, detail="Field not found")
    return f


@router.patch("/{field_id}")
async def update_field(
    field_id: str,
    body: FieldPatch,
    user: AuthUser = Depends(get_current_user),
):
    f = await field_service.update(
        user.id, field_id, body.model_dump(exclude_none=True)
    )
    if not f:
        raise HTTPException(status_code=404, detail="Field not found")
    return f


@router.delete("/{field_id}")
async def delete_field(field_id: str, user: AuthUser = Depends(get_current_user)):
    ok = await field_service.delete(user.id, field_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Field not found")
    return {"deleted": True}


@router.get("/{field_id}/analyses")
async def list_field_analyses(
    field_id: str, user: AuthUser = Depends(get_current_user)
):
    if not await field_service.get(user.id, field_id):
        raise HTTPException(status_code=404, detail="Field not found")
    analyses = await history_service.list_all(user_id=user.id, field_id=field_id)
    return {"analyses": analyses}


@router.get("/{field_id}/cycles")
async def list_cycles(field_id: str, user: AuthUser = Depends(get_current_user)):
    if not await field_service.get(user.id, field_id):
        raise HTTPException(status_code=404, detail="Field not found")
    cycles = await cycle_service.list_for_field(user.id, field_id)
    return {"cycles": cycles}


@router.post("/{field_id}/cycles")
async def create_cycle(
    field_id: str,
    body: CycleCreate,
    user: AuthUser = Depends(get_current_user),
):
    try:
        return await cycle_service.create(
            user.id,
            field_id,
            crop_name=body.crop_name,
            variety=body.variety,
            planted_at=body.planted_at,
            expected_harvest_at=body.expected_harvest_at,
        )
    except PermissionError:
        raise HTTPException(status_code=403, detail="Field not owned by user")


# ------------------------------------------------------------------
# Wave 4 — NDVI satellite endpoints
# ------------------------------------------------------------------


@router.get("/{field_id}/ndvi/history")
async def ndvi_history(
    field_id: str,
    weeks: int = 12,
    user: AuthUser = Depends(get_current_user),
):
    if not await field_service.get(user.id, field_id):
        raise HTTPException(status_code=404, detail="Field not found")
    client = get_client()
    resp = await client.get(
        _rest_url("field_ndvi_history"),
        params={
            "field_id": f"eq.{field_id}",
            "order": "captured_at.desc",
            "limit": str(max(1, min(weeks, 260))),
        },
    )
    if resp.status_code != 200:
        return {"history": []}
    return {"history": resp.json()}


@router.get("/{field_id}/ndvi/latest")
async def ndvi_latest(
    field_id: str,
    user: AuthUser = Depends(get_current_user),
):
    if not await field_service.get(user.id, field_id):
        raise HTTPException(status_code=404, detail="Field not found")
    client = get_client()
    resp = await client.get(
        _rest_url("field_ndvi_history"),
        params={
            "field_id": f"eq.{field_id}",
            "order": "captured_at.desc",
            "limit": "1",
        },
    )
    if resp.status_code != 200 or not resp.json():
        return None
    return resp.json()[0]


@router.post("/{field_id}/ndvi/refresh")
async def ndvi_refresh(
    field_id: str,
    user: AuthUser = Depends(get_current_user),
):
    field = await field_service.get(user.id, field_id)
    if not field:
        raise HTTPException(status_code=404, detail="Field not found")
    if field.get("is_greenhouse"):
        raise HTTPException(status_code=400, detail="NDVI unavailable for greenhouses")
    if not field.get("boundary"):
        raise HTTPException(status_code=400, detail="Field has no boundary polygon")
    await job_queue.enqueue("refresh_ndvi", {"field_id": field_id, "force": True})
    return {"enqueued": True}
