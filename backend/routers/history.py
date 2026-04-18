from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from auth import AuthUser, get_optional_user
from services.history_service import history_service

router = APIRouter()


@router.get("/history")
async def list_history(
    field_id: Optional[str] = Query(None),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    analyses = await history_service.list_all(
        user_id=user.id if user else None,
        field_id=field_id,
    )
    return {"analyses": analyses}


@router.get("/history/{analysis_id}")
async def get_history(
    analysis_id: str,
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    analysis = await history_service.get_by_id(
        analysis_id, user_id=user.id if user else None
    )
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return analysis
