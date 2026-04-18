from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth import AuthUser, get_current_user
from services.farm_service import farm_service
from services.field_service import field_service
from services.history_service import history_service

router = APIRouter()


class FarmCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class FieldCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    crop_name: Optional[str] = None
    boundary: Optional[Any] = None  # GeoJSON geometry
    centroid_lat: Optional[float] = None
    centroid_lon: Optional[float] = None
    planted_at: Optional[str] = None  # YYYY-MM-DD


@router.get("")
async def list_farms(user: AuthUser = Depends(get_current_user)):
    farms = await farm_service.list_for_user(user.id)
    return {"farms": farms}


@router.post("")
async def create_farm(body: FarmCreate, user: AuthUser = Depends(get_current_user)):
    return await farm_service.create(user.id, body.name)


@router.get("/{farm_id}")
async def get_farm(farm_id: str, user: AuthUser = Depends(get_current_user)):
    farm = await farm_service.get(user.id, farm_id)
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    return farm


@router.delete("/{farm_id}")
async def delete_farm(farm_id: str, user: AuthUser = Depends(get_current_user)):
    ok = await farm_service.delete(user.id, farm_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Farm not found")
    return {"deleted": True}


@router.get("/{farm_id}/fields")
async def list_fields(farm_id: str, user: AuthUser = Depends(get_current_user)):
    fields = await field_service.list_for_farm(user.id, farm_id)
    return {"fields": fields}


@router.post("/{farm_id}/fields")
async def create_field(
    farm_id: str,
    body: FieldCreate,
    user: AuthUser = Depends(get_current_user),
):
    try:
        return await field_service.create(
            user.id,
            farm_id,
            name=body.name,
            crop_name=body.crop_name,
            boundary=body.boundary,
            centroid_lat=body.centroid_lat,
            centroid_lon=body.centroid_lon,
            planted_at=body.planted_at,
        )
    except PermissionError:
        raise HTTPException(status_code=403, detail="Farm not owned by user")
