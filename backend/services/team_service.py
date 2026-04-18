"""Farm membership + invites."""

from __future__ import annotations

import hashlib
import logging
import secrets
from datetime import datetime, timezone
from typing import Optional

import httpx

from config import settings
from database import _rest_url, get_client
from services import notification_service

logger = logging.getLogger(__name__)


async def _lookup_user_by_email(email: str) -> Optional[dict]:
    """Find a Supabase auth user by email via the admin endpoint."""
    key = settings.supabase_service_role_key or settings.supabase_anon_key
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    url = f"{settings.supabase_url}/auth/v1/admin/users"
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(url, headers=headers, params={"email": email})
            if r.status_code != 200:
                return None
            users = r.json().get("users") or []
            for u in users:
                if (u.get("email") or "").lower() == email.lower():
                    return u
            return None
    except Exception as exc:
        logger.warning("User lookup by email failed: %s", exc)
        return None


class TeamService:
    async def list_members(self, user_id: str, farm_id: str) -> list[dict]:
        # Verify farm ownership.
        client = get_client()
        own = await client.get(
            _rest_url("farms"),
            params={"id": f"eq.{farm_id}", "user_id": f"eq.{user_id}", "limit": "1"},
        )
        if own.status_code != 200 or not own.json():
            # Non-owners still see members list if they are members themselves.
            mem = await client.get(
                _rest_url("farm_members"),
                params={
                    "farm_id": f"eq.{farm_id}",
                    "user_id": f"eq.{user_id}",
                    "limit": "1",
                },
            )
            if mem.status_code != 200 or not mem.json():
                return []
        resp = await client.get(
            _rest_url("farm_members"),
            params={
                "farm_id": f"eq.{farm_id}",
                "order": "invited_at.desc",
                "select": "farm_id,user_id,role,invited_email,invited_at,accepted_at",
            },
        )
        if resp.status_code != 200:
            return []
        return resp.json()

    async def invite(
        self,
        owner_id: str,
        farm_id: str,
        email: str,
        role: str = "viewer",
    ) -> dict:
        # Verify ownership.
        client = get_client()
        own = await client.get(
            _rest_url("farms"),
            params={
                "id": f"eq.{farm_id}",
                "user_id": f"eq.{owner_id}",
                "limit": "1",
                "select": "id,name",
            },
        )
        if own.status_code != 200 or not own.json():
            raise PermissionError("Farm not owned by user")
        farm = own.json()[0]

        # Try to resolve the email to a user id; if unknown, we still record
        # the invite row against a sentinel zero-uuid so accept-flow can claim.
        user = await _lookup_user_by_email(email)
        target_user_id = user["id"] if user else None

        payload = {
            "farm_id": farm_id,
            "user_id": target_user_id or "00000000-0000-0000-0000-000000000000",
            "role": role,
            "invited_email": email,
            "invited_at": datetime.now(timezone.utc).isoformat(),
            "accepted_at": None,
        }
        # Auto-accept if inviter invites someone already a Supabase user.
        # (They still need to explicitly accept via the flow; keep null.)
        resp = await client.post(
            _rest_url("farm_members"),
            json=payload,
            headers={"Prefer": "resolution=merge-duplicates,return=representation"},
        )
        try:
            resp.raise_for_status()
        except Exception as exc:
            logger.error("Invite insert failed: %s - %s", resp.status_code, resp.text)
            raise

        # Fire email invitation.
        invite_link = f"{settings.frontend_url}/farms/{farm_id}/accept-invite?email={email}"
        await notification_service.send_email(
            to_email=email,
            subject=f"You've been invited to {farm['name']} on CropGuard",
            body_html=(
                f"<p>You've been invited to collaborate on <b>{farm['name']}</b> as <b>{role}</b>.</p>"
                f"<p><a href='{invite_link}'>Accept invitation</a></p>"
            ),
        )
        return resp.json()[0] if resp.json() else payload

    async def accept(self, user_id: str, farm_id: str, email: Optional[str] = None) -> bool:
        """Accept an invite by linking the logged-in user to the sentinel row."""
        client = get_client()
        # Try to find an open invite (accepted_at is null) for this email.
        params = {"farm_id": f"eq.{farm_id}", "accepted_at": "is.null"}
        if email:
            params["invited_email"] = f"eq.{email}"
        resp = await client.get(_rest_url("farm_members"), params=params)
        if resp.status_code != 200:
            return False
        rows = resp.json()
        if not rows:
            return False
        row = rows[0]
        # Update user_id + accepted_at.
        patch = await client.patch(
            _rest_url("farm_members"),
            params={
                "farm_id": f"eq.{farm_id}",
                "user_id": f"eq.{row['user_id']}",
                "invited_email": f"eq.{row.get('invited_email') or ''}",
            },
            json={
                "user_id": user_id,
                "accepted_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        return patch.status_code < 300

    async def remove(self, owner_id: str, farm_id: str, member_user_id: str) -> bool:
        client = get_client()
        own = await client.get(
            _rest_url("farms"),
            params={"id": f"eq.{farm_id}", "user_id": f"eq.{owner_id}", "limit": "1"},
        )
        if own.status_code != 200 or not own.json():
            return False
        resp = await client.delete(
            _rest_url("farm_members"),
            params={"farm_id": f"eq.{farm_id}", "user_id": f"eq.{member_user_id}"},
        )
        resp.raise_for_status()
        return len(resp.json()) > 0


team_service = TeamService()
