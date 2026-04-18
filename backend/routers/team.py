"""Farm team management routes."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field

from auth import AuthUser, get_current_user
from services.team_service import team_service

router = APIRouter()


class InviteCreate(BaseModel):
    email: EmailStr
    role: str = Field(default="viewer", pattern="^(owner|agronomist|viewer)$")


@router.get("/farms/{farm_id}/members")
async def list_members(farm_id: str, user: AuthUser = Depends(get_current_user)):
    members = await team_service.list_members(user.id, farm_id)
    return {"members": members}


@router.post("/farms/{farm_id}/invites")
async def invite(
    farm_id: str,
    body: InviteCreate,
    user: AuthUser = Depends(get_current_user),
):
    try:
        return await team_service.invite(user.id, farm_id, body.email, body.role)
    except PermissionError:
        raise HTTPException(status_code=403, detail="Farm not owned by user")


@router.post("/farms/{farm_id}/accept-invite")
async def accept_invite(
    farm_id: str,
    user: AuthUser = Depends(get_current_user),
):
    ok = await team_service.accept(user.id, farm_id, email=user.email)
    if not ok:
        raise HTTPException(status_code=404, detail="No pending invite")
    return {"accepted": True}


@router.delete("/farms/{farm_id}/members/{member_user_id}")
async def remove_member(
    farm_id: str,
    member_user_id: str,
    user: AuthUser = Depends(get_current_user),
):
    ok = await team_service.remove(user.id, farm_id, member_user_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Member not found")
    return {"removed": True}
