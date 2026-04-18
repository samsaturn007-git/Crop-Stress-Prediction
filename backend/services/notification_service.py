"""
Notification dispatch for alerts.

Supports three channels:

- ``email`` — sent via SMTP (Resend/Postmark/Gmail all work). Skipped when
  credentials are not configured.
- ``push`` — Web Push (VAPID) using the ``pywebpush`` package if available.
  Falls back to a no-op when pywebpush is not installed so the backend still
  boots.
- ``webhook`` — POST JSON to a user-configured URL (for Zapier/IFTTT).

Each channel returns a small result dict. Exceptions are caught per-channel
so one broken destination does not block the others.
"""

from __future__ import annotations

import asyncio
import json
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Any, Optional

import httpx

from config import settings
from database import _rest_url, get_client

logger = logging.getLogger(__name__)


def _email_body(field_name: str, message: str, link: Optional[str]) -> str:
    link_html = f'<p><a href="{link}">Open CropGuard</a></p>' if link else ""
    return f"""
    <html><body style='font-family: -apple-system, Segoe UI, sans-serif; line-height:1.5;'>
      <h2 style='color:#0a7d4b;'>CropGuard Alert</h2>
      <p><strong>Field:</strong> {field_name}</p>
      <p>{message}</p>
      {link_html}
      <hr style='border:none; border-top:1px solid #eee;' />
      <p style='color:#888;font-size:12px;'>You are receiving this because you enabled alerts on this field.</p>
    </body></html>
    """.strip()


async def send_email(
    *,
    to_email: str,
    subject: str,
    body_html: str,
) -> dict[str, Any]:
    if not (settings.smtp_host and settings.smtp_user and settings.smtp_password):
        logger.info("SMTP not configured; skipping email to %s", to_email)
        return {"ok": False, "skipped": True, "reason": "smtp_not_configured"}

    def _blocking_send() -> None:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.smtp_from or settings.smtp_user
        msg["To"] = to_email
        msg.attach(MIMEText(body_html, "html"))
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            server.starttls()
            server.login(settings.smtp_user, settings.smtp_password)
            server.sendmail(settings.smtp_user, [to_email], msg.as_string())

    try:
        await asyncio.to_thread(_blocking_send)
        return {"ok": True}
    except Exception as exc:
        logger.error("SMTP send failed: %s", exc)
        return {"ok": False, "error": str(exc)}


async def send_webhook(url: str, payload: dict[str, Any]) -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=payload)
            return {"ok": 200 <= resp.status_code < 300, "status": resp.status_code}
    except Exception as exc:
        logger.error("Webhook POST failed: %s", exc)
        return {"ok": False, "error": str(exc)}


async def send_push(subscriptions: list[dict], title: str, body: str, url: str | None = None) -> list[dict]:
    try:
        from pywebpush import WebPushException, webpush  # type: ignore
    except ImportError:
        logger.info("pywebpush not installed; skipping push notifications")
        return [{"ok": False, "skipped": True}]

    vapid_private = getattr(settings, "vapid_private_key", "") or ""
    vapid_subject = getattr(settings, "vapid_subject", "mailto:alerts@cropguard.local")
    if not vapid_private:
        return [{"ok": False, "skipped": True, "reason": "vapid_not_configured"}]

    results: list[dict] = []
    payload = json.dumps({"title": title, "body": body, "url": url})
    for sub in subscriptions:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub["endpoint"],
                    "keys": {"p256dh": sub["p256dh"], "auth": sub["auth_key"]},
                },
                data=payload,
                vapid_private_key=vapid_private,
                vapid_claims={"sub": vapid_subject},
            )
            results.append({"ok": True, "endpoint": sub["endpoint"]})
        except WebPushException as exc:  # type: ignore
            logger.warning("Push send failed for %s: %s", sub["endpoint"], exc)
            results.append({"ok": False, "endpoint": sub["endpoint"], "error": str(exc)})
    return results


async def _get_user_email(user_id: str) -> Optional[str]:
    """Look up a user's email from Supabase auth.users (needs service role)."""
    key = settings.supabase_service_role_key or settings.supabase_anon_key
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    url = f"{settings.supabase_url}/auth/v1/admin/users/{user_id}"
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.get(url, headers=headers)
            if r.status_code == 200:
                return r.json().get("email")
    except Exception as exc:
        logger.warning("User email lookup failed: %s", exc)
    return None


async def _get_push_subscriptions(user_id: str) -> list[dict]:
    client = get_client()
    resp = await client.get(
        _rest_url("push_subscriptions"),
        params={"user_id": f"eq.{user_id}", "select": "endpoint,p256dh,auth_key"},
    )
    if resp.status_code != 200:
        return []
    return resp.json()


async def dispatch_alert(
    *,
    user_id: str,
    field_name: str,
    subject: str,
    message: str,
    channels: list[str],
    link: Optional[str] = None,
    webhook_url: Optional[str] = None,
) -> dict[str, Any]:
    """Send one alert across all selected channels. Returns per-channel results."""
    results: dict[str, Any] = {}

    if "email" in channels:
        email = await _get_user_email(user_id)
        if email:
            results["email"] = await send_email(
                to_email=email,
                subject=subject,
                body_html=_email_body(field_name, message, link),
            )
        else:
            results["email"] = {"ok": False, "skipped": True, "reason": "no_email_on_file"}

    if "push" in channels:
        subs = await _get_push_subscriptions(user_id)
        if subs:
            results["push"] = await send_push(subs, subject, message, link)
        else:
            results["push"] = {"ok": False, "skipped": True, "reason": "no_subscriptions"}

    if "webhook" in channels and webhook_url:
        results["webhook"] = await send_webhook(webhook_url, {
            "subject": subject,
            "message": message,
            "field": field_name,
            "link": link,
        })

    return results
