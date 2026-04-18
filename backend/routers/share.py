"""Share links + public read-only access."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import AuthUser, get_current_user
from services.share_service import share_service

router = APIRouter()


class ShareCreate(BaseModel):
    ttl_hours: Optional[int] = None


@router.post("/analyses/{analysis_id}/share")
async def create_share(
    analysis_id: str,
    body: ShareCreate,
    user: AuthUser = Depends(get_current_user),
):
    try:
        return await share_service.create_link(user.id, analysis_id, ttl_hours=body.ttl_hours)
    except PermissionError:
        raise HTTPException(status_code=404, detail="Analysis not found")


@router.get("/analyses/{analysis_id}/share")
async def list_shares(
    analysis_id: str, user: AuthUser = Depends(get_current_user)
):
    links = await share_service.list_for_analysis(user.id, analysis_id)
    return {"links": links}


@router.delete("/share/{link_id}")
async def revoke_share(link_id: str, user: AuthUser = Depends(get_current_user)):
    ok = await share_service.revoke(user.id, link_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Link not found")
    return {"revoked": True}


# Public (no auth) endpoint for reading a shared analysis.
public_router = APIRouter()


@public_router.get("/analyses/{token}")
async def get_public_analysis(token: str):
    resolved = await share_service.resolve(token)
    if not resolved:
        raise HTTPException(status_code=404, detail="Link not found or expired")
    analysis = resolved["analysis"]
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    # Strip GPS for privacy on public views.
    payload = analysis.model_dump()
    payload["latitude"] = None
    payload["longitude"] = None
    return {"analysis": payload, "view_count": resolved["link"]["view_count"] + 1}
