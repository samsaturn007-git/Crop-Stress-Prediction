"""
Wave 5 — Outbound webhooks.

Users register a URL + secret + event-type subscription. We POST JSON
payloads signed with HMAC-SHA256 in the `X-CropGuard-Signature` header.
Deliveries are retried with exponential backoff up to 3 attempts and
persisted to `webhook_deliveries` for observability.

The module also exposes a lightweight `fire_event` helper other services can
call when something interesting happens (analysis created, high-risk alert).
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import secrets
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from database import _rest_url, get_client

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 3
BASE_BACKOFF_SECONDS = 2.0
HTTP_TIMEOUT = 10.0


def generate_secret() -> str:
    return secrets.token_urlsafe(32)


def sign_payload(secret: str, body: bytes) -> str:
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


async def _load_active_webhooks(user_id: Optional[str], event_type: str) -> list[dict]:
    client = get_client()
    params = {
        "select": "id,user_id,url,secret,event_types,active",
        "active": "eq.true",
    }
    if user_id:
        params["user_id"] = f"eq.{user_id}"
    resp = await client.get(_rest_url("webhooks"), params=params)
    if resp.status_code != 200:
        return []
    rows = resp.json()
    # PostgREST returns text[] as JSON arrays — filter client-side.
    return [w for w in rows if event_type in (w.get("event_types") or [])]


async def _record_delivery(
    webhook_id: str,
    event_type: str,
    payload: dict,
    status_code: Optional[int],
    attempts: int,
    error: Optional[str],
) -> None:
    client = get_client()
    try:
        await client.post(
            _rest_url("webhook_deliveries"),
            json={
                "webhook_id": webhook_id,
                "event_type": event_type,
                "payload": payload,
                "status_code": status_code,
                "attempts": attempts,
                "last_error": error,
                "delivered_at": datetime.now(timezone.utc).isoformat() if status_code and 200 <= status_code < 300 else None,
            },
        )
        await client.patch(
            _rest_url("webhooks"),
            params={"id": f"eq.{webhook_id}"},
            json={"last_delivery_at": datetime.now(timezone.utc).isoformat()},
        )
    except Exception as exc:
        logger.warning("failed to record webhook delivery: %s", exc)


async def _deliver_one(webhook: dict, event_type: str, payload: dict) -> None:
    body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode()
    signature = sign_payload(webhook["secret"], body)
    headers = {
        "Content-Type": "application/json",
        "User-Agent": "CropGuard-Webhook/1.0",
        "X-CropGuard-Event": event_type,
        "X-CropGuard-Signature": f"sha256={signature}",
        "X-CropGuard-Delivery": secrets.token_hex(8),
    }
    last_status: Optional[int] = None
    last_error: Optional[str] = None
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
                resp = await client.post(webhook["url"], content=body, headers=headers)
            last_status = resp.status_code
            if 200 <= resp.status_code < 300:
                await _record_delivery(webhook["id"], event_type, payload, last_status, attempt, None)
                return
            last_error = f"HTTP {resp.status_code}: {resp.text[:500]}"
        except Exception as exc:
            last_error = str(exc)[:500]
        if attempt < MAX_ATTEMPTS:
            await asyncio.sleep(BASE_BACKOFF_SECONDS * (2 ** (attempt - 1)))
    await _record_delivery(webhook["id"], event_type, payload, last_status, MAX_ATTEMPTS, last_error)


async def fire_event(
    event_type: str,
    payload: dict[str, Any],
    *,
    user_id: Optional[str] = None,
) -> int:
    """Dispatch an event to all subscribed webhooks. Fire-and-forget — returns count queued."""
    webhooks = await _load_active_webhooks(user_id, event_type)
    if not webhooks:
        return 0
    full_payload = {
        "event": event_type,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "data": payload,
    }
    for wh in webhooks:
        # Run deliveries in the background so callers aren't blocked.
        asyncio.create_task(_deliver_one(wh, event_type, full_payload))
    return len(webhooks)
