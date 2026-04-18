"""
Wave 5 — Integration management endpoints.

Covers:
  * Webhooks: CRUD + manual test fire + recent delivery log.
  * Integrations: connect/disconnect per-provider (FarmOS, Zapier, ...)
  * API keys: rotate/list for programmatic access (Zapier, curl, etc.).

All endpoints are user-scoped via the Supabase JWT.
"""

from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, HttpUrl

from auth import AuthUser, get_current_user
from database import _rest_url, get_client
from services import webhooks as webhook_service
from services.integrations import farmos as farmos_service

router = APIRouter()


# ---------------- Webhooks ----------------

class WebhookCreate(BaseModel):
    url: HttpUrl
    event_types: list[str] = Field(default_factory=lambda: ["analysis.created"])


class WebhookUpdate(BaseModel):
    url: Optional[HttpUrl] = None
    event_types: Optional[list[str]] = None
    active: Optional[bool] = None


@router.get("/webhooks")
async def list_webhooks(user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.get(
        _rest_url("webhooks"),
        params={
            "user_id": f"eq.{user.id}",
            "order": "created_at.desc",
            "select": "id,url,event_types,active,created_at,last_delivery_at",
        },
    )
    resp.raise_for_status()
    return {"webhooks": resp.json()}


@router.post("/webhooks")
async def create_webhook(body: WebhookCreate, user: AuthUser = Depends(get_current_user)):
    client = get_client()
    secret = webhook_service.generate_secret()
    payload = {
        "user_id": user.id,
        "url": str(body.url),
        "event_types": body.event_types,
        "secret": secret,
        "active": True,
    }
    resp = await client.post(
        _rest_url("webhooks"),
        json=payload,
        headers={"Prefer": "return=representation"},
    )
    if resp.status_code >= 400:
        raise HTTPException(status_code=502, detail=resp.text[:200])
    row = resp.json()[0]
    # Return the secret ONCE so user can store it.
    return {**row, "secret": secret}


@router.patch("/webhooks/{webhook_id}")
async def update_webhook(
    webhook_id: str,
    body: WebhookUpdate,
    user: AuthUser = Depends(get_current_user),
):
    patch: dict[str, Any] = {}
    if body.url is not None:
        patch["url"] = str(body.url)
    if body.event_types is not None:
        patch["event_types"] = body.event_types
    if body.active is not None:
        patch["active"] = body.active
    if not patch:
        raise HTTPException(status_code=400, detail="No fields to update")
    client = get_client()
    resp = await client.patch(
        _rest_url("webhooks"),
        params={"id": f"eq.{webhook_id}", "user_id": f"eq.{user.id}"},
        json=patch,
        headers={"Prefer": "return=representation"},
    )
    resp.raise_for_status()
    rows = resp.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Webhook not found")
    return rows[0]


@router.delete("/webhooks/{webhook_id}")
async def delete_webhook(webhook_id: str, user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.delete(
        _rest_url("webhooks"),
        params={"id": f"eq.{webhook_id}", "user_id": f"eq.{user.id}"},
        headers={"Prefer": "return=representation"},
    )
    resp.raise_for_status()
    if not resp.json():
        raise HTTPException(status_code=404, detail="Webhook not found")
    return {"deleted": True}


@router.post("/webhooks/{webhook_id}/test")
async def test_webhook(webhook_id: str, user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.get(
        _rest_url("webhooks"),
        params={"id": f"eq.{webhook_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if resp.status_code != 200 or not resp.json():
        raise HTTPException(status_code=404, detail="Webhook not found")
    row = resp.json()[0]
    await webhook_service._deliver_one(row, "test.ping", {
        "event": "test.ping",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "data": {"message": "CropGuard test delivery"},
    })
    return {"queued": True}


@router.get("/webhooks/{webhook_id}/deliveries")
async def list_deliveries(webhook_id: str, user: AuthUser = Depends(get_current_user)):
    client = get_client()
    # Confirm ownership first to avoid leaking rows through any RLS gap.
    own = await client.get(
        _rest_url("webhooks"),
        params={"id": f"eq.{webhook_id}", "user_id": f"eq.{user.id}", "select": "id"},
    )
    if own.status_code != 200 or not own.json():
        raise HTTPException(status_code=404, detail="Webhook not found")
    resp = await client.get(
        _rest_url("webhook_deliveries"),
        params={
            "webhook_id": f"eq.{webhook_id}",
            "order": "created_at.desc",
            "limit": "50",
            "select": "id,event_type,status_code,attempts,last_error,delivered_at,created_at",
        },
    )
    resp.raise_for_status()
    return {"deliveries": resp.json()}


# ---------------- Integrations (FarmOS etc.) ----------------

class FarmOSConnect(BaseModel):
    base_url: HttpUrl
    username: str
    password: str
    client_id: str = "farm"


@router.get("/integrations")
async def list_integrations(user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.get(
        _rest_url("integrations"),
        params={
            "user_id": f"eq.{user.id}",
            "select": "id,provider,config,connected_at,last_sync_at,active",
        },
    )
    resp.raise_for_status()
    return {"integrations": resp.json()}


@router.post("/integrations/farmos")
async def connect_farmos(body: FarmOSConnect, user: AuthUser = Depends(get_current_user)):
    client = get_client()
    # Upsert into integrations table.
    existing = await client.get(
        _rest_url("integrations"),
        params={"user_id": f"eq.{user.id}", "provider": "eq.farmos", "limit": "1"},
    )
    row = {
        "user_id": user.id,
        "provider": "farmos",
        "config": {"base_url": str(body.base_url)},
        "credentials": {
            "username": body.username,
            "password": body.password,
            "client_id": body.client_id,
        },
        "active": True,
    }
    if existing.status_code == 200 and existing.json():
        resp = await client.patch(
            _rest_url("integrations"),
            params={"id": f"eq.{existing.json()[0]['id']}"},
            json=row,
            headers={"Prefer": "return=representation"},
        )
    else:
        resp = await client.post(
            _rest_url("integrations"),
            json=row,
            headers={"Prefer": "return=representation"},
        )
    if resp.status_code >= 400:
        raise HTTPException(status_code=502, detail=resp.text[:300])

    # Validate by attempting a token exchange right away.
    try:
        await farmos_service._obtain_token(str(body.base_url), row["credentials"])
    except farmos_service.FarmOSError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"connected": True, "provider": "farmos"}


@router.delete("/integrations/{provider}")
async def disconnect_integration(provider: str, user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.delete(
        _rest_url("integrations"),
        params={"user_id": f"eq.{user.id}", "provider": f"eq.{provider}"},
        headers={"Prefer": "return=representation"},
    )
    resp.raise_for_status()
    return {"disconnected": bool(resp.json())}


# ---------------- API keys (for Zapier / CI / curl) ----------------

class ApiKeyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


@router.get("/api-keys")
async def list_api_keys(user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.get(
        _rest_url("api_keys"),
        params={
            "user_id": f"eq.{user.id}",
            "select": "id,name,created_at,last_used_at,revoked",
            "order": "created_at.desc",
        },
    )
    resp.raise_for_status()
    return {"keys": resp.json()}


@router.post("/api-keys")
async def create_api_key(body: ApiKeyCreate, user: AuthUser = Depends(get_current_user)):
    raw = f"cgk_{secrets.token_urlsafe(32)}"
    key_hash = hashlib.sha256(raw.encode()).hexdigest()
    client = get_client()
    resp = await client.post(
        _rest_url("api_keys"),
        json={"user_id": user.id, "name": body.name, "key_hash": key_hash, "revoked": False},
        headers={"Prefer": "return=representation"},
    )
    if resp.status_code >= 400:
        raise HTTPException(status_code=502, detail=resp.text[:200])
    row = resp.json()[0]
    return {
        "id": row["id"],
        "name": row["name"],
        "created_at": row["created_at"],
        "key": raw,  # shown once
    }


@router.delete("/api-keys/{key_id}")
async def revoke_api_key(key_id: str, user: AuthUser = Depends(get_current_user)):
    client = get_client()
    resp = await client.patch(
        _rest_url("api_keys"),
        params={"id": f"eq.{key_id}", "user_id": f"eq.{user.id}"},
        json={"revoked": True},
        headers={"Prefer": "return=representation"},
    )
    resp.raise_for_status()
    if not resp.json():
        raise HTTPException(status_code=404, detail="API key not found")
    return {"revoked": True}
