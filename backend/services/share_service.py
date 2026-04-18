"""Public share-link management for analyses."""

from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from database import _rest_url, get_client
from services.history_service import history_service

logger = logging.getLogger(__name__)


class ShareService:
    async def create_link(
        self,
        user_id: str,
        analysis_id: str,
        *,
        ttl_hours: Optional[int] = None,
    ) -> dict:
        # Caller must own the analysis.
        analysis = await history_service.get_by_id(analysis_id, user_id=user_id)
        if not analysis:
            raise PermissionError("Not your analysis")

        token = secrets.token_urlsafe(24)
        expires_at = None
        if ttl_hours:
            expires_at = (datetime.now(timezone.utc) + timedelta(hours=ttl_hours)).isoformat()

        payload = {
            "analysis_id": analysis_id,
            "token": token,
            "expires_at": expires_at,
            "created_by": user_id,
        }
        client = get_client()
        resp = await client.post(_rest_url("share_links"), json=payload)
        resp.raise_for_status()
        return resp.json()[0]

    async def list_for_analysis(self, user_id: str, analysis_id: str) -> list[dict]:
        # Ensure ownership.
        analysis = await history_service.get_by_id(analysis_id, user_id=user_id)
        if not analysis:
            return []
        client = get_client()
        resp = await client.get(
            _rest_url("share_links"),
            params={
                "analysis_id": f"eq.{analysis_id}",
                "order": "created_at.desc",
                "select": "id,token,expires_at,view_count,revoked,created_at",
            },
        )
        resp.raise_for_status()
        return resp.json()

    async def revoke(self, user_id: str, link_id: str) -> bool:
        client = get_client()
        # Verify link belongs to user's analysis.
        resp = await client.get(
            _rest_url("share_links"),
            params={"id": f"eq.{link_id}", "select": "analysis_id"},
        )
        if resp.status_code != 200 or not resp.json():
            return False
        analysis_id = resp.json()[0]["analysis_id"]
        analysis = await history_service.get_by_id(analysis_id, user_id=user_id)
        if not analysis:
            return False
        patch = await client.patch(
            _rest_url("share_links"),
            params={"id": f"eq.{link_id}"},
            json={"revoked": True},
        )
        patch.raise_for_status()
        return len(patch.json()) > 0

    async def resolve(self, token: str) -> Optional[dict]:
        """Return the analysis attached to a token, or None if invalid/expired."""
        client = get_client()
        resp = await client.get(
            _rest_url("share_links"),
            params={
                "token": f"eq.{token}",
                "select": "id,analysis_id,expires_at,view_count,revoked",
                "limit": "1",
            },
        )
        if resp.status_code != 200 or not resp.json():
            return None
        link = resp.json()[0]
        if link["revoked"]:
            return None
        if link["expires_at"]:
            try:
                exp = datetime.fromisoformat(link["expires_at"].replace("Z", "+00:00"))
                if datetime.now(timezone.utc) > exp:
                    return None
            except Exception:
                pass
        # Bump view counter; ignore errors.
        try:
            await client.patch(
                _rest_url("share_links"),
                params={"id": f"eq.{link['id']}"},
                json={"view_count": link["view_count"] + 1},
            )
        except Exception:
            pass

        analysis = await history_service.get_by_id(link["analysis_id"])
        return {"link": link, "analysis": analysis}


share_service = ShareService()
