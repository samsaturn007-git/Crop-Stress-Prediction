"""Comment + image-annotation routes."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import AuthUser, get_current_user
from services.comment_service import comment_service

router = APIRouter()


class CommentCreate(BaseModel):
    body: str
    annotations: Optional[list[dict]] = None


@router.get("/analyses/{analysis_id}/comments")
async def list_comments(
    analysis_id: str, user: AuthUser = Depends(get_current_user)
):
    comments = await comment_service.list_for_analysis(user.id, analysis_id)
    return {"comments": comments}


@router.post("/analyses/{analysis_id}/comments")
async def post_comment(
    analysis_id: str,
    body: CommentCreate,
    user: AuthUser = Depends(get_current_user),
):
    return await comment_service.create(
        user.id, analysis_id, body.body, body.annotations
    )


@router.delete("/comments/{comment_id}")
async def delete_comment(
    comment_id: str, user: AuthUser = Depends(get_current_user)
):
    ok = await comment_service.delete(user.id, comment_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Comment not found")
    return {"deleted": True}
