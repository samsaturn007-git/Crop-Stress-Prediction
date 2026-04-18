"""Comments + image annotations for analyses."""

from __future__ import annotations

from typing import Any, Optional

from database import _rest_url, get_client
from services.history_service import history_service


class CommentService:
    async def list_for_analysis(self, user_id: str, analysis_id: str) -> list[dict]:
        analysis = await history_service.get_by_id(analysis_id, user_id=user_id)
        if not analysis:
            # Fall back to membership check via RLS — just query with user token-less.
            return []
        client = get_client()
        resp = await client.get(
            _rest_url("comments"),
            params={
                "analysis_id": f"eq.{analysis_id}",
                "order": "created_at.asc",
                "select": "id,analysis_id,user_id,body,annotations,created_at",
            },
        )
        if resp.status_code != 200:
            return []
        return resp.json()

    async def create(
        self,
        user_id: str,
        analysis_id: str,
        body: str,
        annotations: Optional[list[dict]] = None,
    ) -> dict:
        payload = {
            "user_id": user_id,
            "analysis_id": analysis_id,
            "body": body,
            "annotations": annotations,
        }
        client = get_client()
        resp = await client.post(_rest_url("comments"), json=payload)
        resp.raise_for_status()
        return resp.json()[0]

    async def delete(self, user_id: str, comment_id: str) -> bool:
        client = get_client()
        resp = await client.delete(
            _rest_url("comments"),
            params={"id": f"eq.{comment_id}", "user_id": f"eq.{user_id}"},
        )
        resp.raise_for_status()
        return len(resp.json()) > 0


comment_service = CommentService()
