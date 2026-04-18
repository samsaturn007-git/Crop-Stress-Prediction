"""
Minimal FarmOS (Drupal JSON:API) client used for pushing treatment
applications as activity logs.

FarmOS auth is OAuth2 password grant against /oauth/token. We store the
refresh token in integrations.credentials so the user only authenticates
once per connection. Non-critical: if credentials are missing we raise a
structured error the route handler can surface.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from database import _rest_url, get_client

logger = logging.getLogger(__name__)

OAUTH_SCOPE = "farm_manager"
TOKEN_ENDPOINT = "/oauth/token"
LOG_ENDPOINT = "/api/log/activity"


class FarmOSError(Exception):
    pass


async def _load_integration(user_id: str) -> Optional[dict]:
    client = get_client()
    resp = await client.get(
        _rest_url("integrations"),
        params={
            "user_id": f"eq.{user_id}",
            "provider": "eq.farmos",
            "active": "eq.true",
            "limit": "1",
        },
    )
    if resp.status_code != 200:
        return None
    rows = resp.json()
    return rows[0] if rows else None


async def _save_credentials(integration_id: str, credentials: dict) -> None:
    client = get_client()
    await client.patch(
        _rest_url("integrations"),
        params={"id": f"eq.{integration_id}"},
        json={"credentials": credentials, "last_sync_at": datetime.now(timezone.utc).isoformat()},
    )


async def _obtain_token(base_url: str, credentials: dict) -> tuple[str, dict]:
    """Exchange refresh_token (or password grant on first connect) for an access token."""
    data: dict[str, Any]
    if credentials.get("refresh_token"):
        data = {
            "grant_type": "refresh_token",
            "refresh_token": credentials["refresh_token"],
            "client_id": credentials.get("client_id", "farm"),
            "scope": OAUTH_SCOPE,
        }
    elif credentials.get("username") and credentials.get("password"):
        data = {
            "grant_type": "password",
            "username": credentials["username"],
            "password": credentials["password"],
            "client_id": credentials.get("client_id", "farm"),
            "scope": OAUTH_SCOPE,
        }
    else:
        raise FarmOSError("FarmOS credentials missing: need refresh_token or username/password")

    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(base_url.rstrip("/") + TOKEN_ENDPOINT, data=data)
    if resp.status_code != 200:
        raise FarmOSError(f"FarmOS token exchange failed: {resp.status_code} {resp.text[:200]}")
    tokens = resp.json()
    new_creds = {**credentials}
    if "refresh_token" in tokens:
        new_creds["refresh_token"] = tokens["refresh_token"]
    # Drop password after first exchange so we only keep the refresh token.
    new_creds.pop("password", None)
    return tokens["access_token"], new_creds


async def log_treatment_application(
    user_id: str,
    *,
    treatment_name: str,
    applied_at: datetime,
    field_name: Optional[str] = None,
    dosage: Optional[str] = None,
    notes: Optional[str] = None,
) -> dict:
    """Create an activity log entry on the user's connected FarmOS instance."""
    integ = await _load_integration(user_id)
    if not integ:
        raise FarmOSError("FarmOS not connected for this user")

    base_url = (integ.get("config") or {}).get("base_url")
    if not base_url:
        raise FarmOSError("FarmOS base_url not configured")

    credentials = integ.get("credentials") or {}
    access_token, refreshed_creds = await _obtain_token(base_url, credentials)
    if refreshed_creds != credentials:
        await _save_credentials(integ["id"], refreshed_creds)

    body = {
        "data": {
            "type": "log--activity",
            "attributes": {
                "name": f"CropGuard: {treatment_name}"
                + (f" on {field_name}" if field_name else ""),
                "timestamp": applied_at.isoformat(),
                "status": "done",
                "notes": {"value": notes or "Logged from CropGuard AI", "format": "plain_text"},
            },
        }
    }
    if dosage:
        body["data"]["attributes"]["notes"]["value"] += f"\nDosage: {dosage}"

    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            base_url.rstrip("/") + LOG_ENDPOINT,
            json=body,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/vnd.api+json",
                "Accept": "application/vnd.api+json",
            },
        )
    if resp.status_code not in (200, 201):
        raise FarmOSError(f"FarmOS log create failed: {resp.status_code} {resp.text[:300]}")
    return resp.json()
