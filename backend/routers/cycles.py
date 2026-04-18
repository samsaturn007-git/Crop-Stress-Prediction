from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import AuthUser, get_current_user
from services.cycle_service import cycle_service

router = APIRouter()


class CycleEnd(BaseModel):
    harvested_at: str  # YYYY-MM-DD


@router.post("/{cycle_id}/end")
async def end_cycle(
    cycle_id: str,
    body: CycleEnd,
    user: AuthUser = Depends(get_current_user),
):
    try:
        c = await cycle_service.end_cycle(user.id, cycle_id, body.harvested_at)
    except PermissionError:
        raise HTTPException(status_code=403, detail="Cycle not owned by user")
    if not c:
        raise HTTPException(status_code=404, detail="Cycle not found")
    return c
