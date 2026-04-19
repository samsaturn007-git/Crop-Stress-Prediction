"""
CRUD + evaluation pipeline for alert rules.

``AlertService`` talks to Supabase for storage and orchestrates
``epidemiology_service`` (risk evaluation) and ``notification_service``
(dispatch). The scheduler calls ``run_once`` every few hours.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Iterable, Optional

from config import settings
from database import _rest_url, get_client
from services import epidemiology_service, notification_service

logger = logging.getLogger(__name__)


_RULE_SELECT = (
    "id,user_id,field_id,rule_type,thresholds,channels,enabled,created_at"
)


class AlertService:
    async def list_rules_for_user(self, user_id: str, field_id: Optional[str] = None) -> list[dict]:
        client = get_client()
        params = {
            "user_id": f"eq.{user_id}",
            "order": "created_at.desc",
            "select": _RULE_SELECT,
        }
        if field_id:
            params["field_id"] = f"eq.{field_id}"
        resp = await client.get(_rest_url("alert_rules"), params=params)
        resp.raise_for_status()
        return resp.json()

    async def create_rule(
        self,
        user_id: str,
        field_id: str,
        rule_type: str,
        thresholds: Optional[dict] = None,
        channels: Optional[list[str]] = None,
    ) -> dict:
        if rule_type not in epidemiology_service.available_rule_types():
            raise ValueError(f"Unknown rule_type: {rule_type}")
        payload = {
            "user_id": user_id,
            "field_id": field_id,
            "rule_type": rule_type,
            "thresholds": thresholds or {},
            "channels": channels or ["email"],
            "enabled": True,
        }
        client = get_client()
        resp = await client.post(
            _rest_url("alert_rules"),
            json=payload,
            headers={"Prefer": "return=representation"},
        )
        if resp.status_code >= 400:
            logger.error(
                "alert_rules insert failed: user=%s field=%s status=%s body=%s",
                user_id, field_id, resp.status_code, resp.text,
            )
            # Surface the underlying Supabase error to the API layer so the
            # UI shows something useful instead of a generic "Failed to create".
            raise ValueError(f"Supabase rejected rule: {resp.text}")
        rows = resp.json()
        if not rows:
            # 2xx with empty body means RLS silently filtered the insert or
            # Prefer wasn't honored; either way, no row was created.
            logger.error(
                "alert_rules insert returned no rows: user=%s field=%s body=%s",
                user_id, field_id, resp.text,
            )
            raise ValueError(
                "Rule was not created — the backend may be missing write permission "
                "on alert_rules (check SUPABASE_SERVICE_ROLE_KEY and RLS policies)."
            )
        return rows[0]

    async def update_rule(self, user_id: str, rule_id: str, patch: dict) -> Optional[dict]:
        allowed = {"enabled", "thresholds", "channels", "rule_type"}
        body = {k: v for k, v in patch.items() if k in allowed}
        if not body:
            return None
        client = get_client()
        resp = await client.patch(
            _rest_url("alert_rules"),
            params={"id": f"eq.{rule_id}", "user_id": f"eq.{user_id}"},
            json=body,
        )
        resp.raise_for_status()
        rows = resp.json()
        return rows[0] if rows else None

    async def delete_rule(self, user_id: str, rule_id: str) -> bool:
        client = get_client()
        resp = await client.delete(
            _rest_url("alert_rules"),
            params={"id": f"eq.{rule_id}", "user_id": f"eq.{user_id}"},
        )
        resp.raise_for_status()
        return len(resp.json()) > 0

    async def list_alerts(
        self, user_id: str, *, only_unacknowledged: bool = False, limit: int = 100
    ) -> list[dict]:
        client = get_client()
        params = {
            "user_id": f"eq.{user_id}",
            "order": "fired_at.desc",
            "limit": str(limit),
            "select": "id,rule_id,field_id,rule_type,severity,message,trigger_date,fired_at,acknowledged_at",
        }
        if only_unacknowledged:
            params["acknowledged_at"] = "is.null"
        resp = await client.get(_rest_url("alerts_fired"), params=params)
        resp.raise_for_status()
        return resp.json()

    async def unread_count(self, user_id: str) -> int:
        alerts = await self.list_alerts(user_id, only_unacknowledged=True, limit=100)
        return len(alerts)

    async def acknowledge(self, user_id: str, alert_id: str) -> bool:
        client = get_client()
        resp = await client.patch(
            _rest_url("alerts_fired"),
            params={"id": f"eq.{alert_id}", "user_id": f"eq.{user_id}"},
            json={"acknowledged_at": datetime.now(timezone.utc).isoformat()},
        )
        resp.raise_for_status()
        return len(resp.json()) > 0

    async def acknowledge_all(self, user_id: str) -> int:
        client = get_client()
        resp = await client.patch(
            _rest_url("alerts_fired"),
            params={"user_id": f"eq.{user_id}", "acknowledged_at": "is.null"},
            json={"acknowledged_at": datetime.now(timezone.utc).isoformat()},
        )
        resp.raise_for_status()
        return len(resp.json())

    async def save_push_subscription(
        self,
        user_id: str,
        endpoint: str,
        p256dh: str,
        auth_key: str,
        user_agent: Optional[str] = None,
    ) -> dict:
        client = get_client()
        resp = await client.post(
            _rest_url("push_subscriptions"),
            json={
                "user_id": user_id,
                "endpoint": endpoint,
                "p256dh": p256dh,
                "auth_key": auth_key,
                "user_agent": user_agent,
            },
            headers={"Prefer": "resolution=merge-duplicates,return=representation"},
        )
        if resp.status_code >= 300 and resp.status_code != 409:
            resp.raise_for_status()
        data = resp.json() if resp.status_code < 300 else []
        return data[0] if data else {"endpoint": endpoint}

    async def remove_push_subscription(self, user_id: str, endpoint: str) -> bool:
        client = get_client()
        resp = await client.delete(
            _rest_url("push_subscriptions"),
            params={"endpoint": f"eq.{endpoint}", "user_id": f"eq.{user_id}"},
        )
        resp.raise_for_status()
        return len(resp.json()) > 0

    # ------------------------------------------------------------
    # Evaluation pipeline
    # ------------------------------------------------------------

    async def _fetch_field_meta(self, field_ids: Iterable[str]) -> dict[str, dict]:
        ids = list({fid for fid in field_ids if fid})
        if not ids:
            return {}
        client = get_client()
        resp = await client.get(
            _rest_url("fields"),
            params={
                "id": f"in.({','.join(ids)})",
                "select": "id,name,centroid_lat,centroid_lon",
            },
        )
        if resp.status_code != 200:
            return {}
        return {row["id"]: row for row in resp.json()}

    async def _last_fired(self, rule_id: str) -> Optional[datetime]:
        client = get_client()
        resp = await client.get(
            _rest_url("alerts_fired"),
            params={
                "rule_id": f"eq.{rule_id}",
                "order": "fired_at.desc",
                "limit": "1",
                "select": "fired_at",
            },
        )
        if resp.status_code != 200:
            return None
        rows = resp.json()
        if not rows:
            return None
        return datetime.fromisoformat(rows[0]["fired_at"].replace("Z", "+00:00"))

    async def evaluate_one(self, rule: dict) -> dict[str, Any]:
        fields = await self._fetch_field_meta([rule["field_id"]])
        field = fields.get(rule["field_id"])
        if not field or field.get("centroid_lat") is None or field.get("centroid_lon") is None:
            return {"ok": False, "reason": "field_missing_or_no_centroid"}

        last = await self._last_fired(rule["id"])
        if last and datetime.now(timezone.utc) - last < timedelta(hours=24):
            return {"ok": True, "skipped": True, "reason": "deduped_24h"}

        try:
            result = await epidemiology_service.evaluate_rule(
                rule["rule_type"],
                float(field["centroid_lat"]),
                float(field["centroid_lon"]),
                rule.get("thresholds") or {},
            )
        except Exception as exc:
            logger.error("Rule %s evaluation error: %s", rule["id"], exc)
            return {"ok": False, "error": str(exc)}

        if not result.get("triggered"):
            return {"ok": True, "triggered": False, "detail": result}

        # Persist fired alert.
        client = get_client()
        fired_row = {
            "rule_id": rule["id"],
            "field_id": rule["field_id"],
            "user_id": rule["user_id"],
            "rule_type": rule["rule_type"],
            "severity": result.get("risk_level", "moderate"),
            "message": result.get("message", ""),
            "trigger_date": result.get("trigger_date"),
        }
        resp = await client.post(_rest_url("alerts_fired"), json=fired_row)
        try:
            resp.raise_for_status()
        except Exception as exc:
            logger.error("Failed to persist alert: %s", exc)

        # Dispatch.
        link = f"{settings.frontend_url}/fields/{rule['field_id']}"
        channels = rule.get("channels") or ["email"]
        webhook_url = (rule.get("thresholds") or {}).get("webhook_url")
        subject = f"[CropGuard] {rule['rule_type'].replace('_', ' ').title()} — {field.get('name', 'Field')}"
        try:
            dispatch = await notification_service.dispatch_alert(
                user_id=rule["user_id"],
                field_name=field.get("name", "Field"),
                subject=subject,
                message=result.get("message", ""),
                channels=channels,
                link=link,
                webhook_url=webhook_url,
            )
        except Exception as exc:
            logger.error("Dispatch error: %s", exc)
            dispatch = {"error": str(exc)}

        return {"ok": True, "triggered": True, "dispatch": dispatch, "detail": result}

    async def run_once(self) -> dict[str, Any]:
        """Evaluate every enabled rule across all users. Returns summary."""
        client = get_client()
        resp = await client.get(
            _rest_url("alert_rules"),
            params={"enabled": "eq.true", "select": _RULE_SELECT, "limit": "500"},
        )
        if resp.status_code != 200:
            return {"ok": False, "error": f"fetch rules: {resp.status_code}"}
        rules = resp.json()
        summary = {"total": len(rules), "triggered": 0, "skipped": 0, "errors": 0}
        for rule in rules:
            r = await self.evaluate_one(rule)
            if not r.get("ok"):
                summary["errors"] += 1
            elif r.get("skipped"):
                summary["skipped"] += 1
            elif r.get("triggered"):
                summary["triggered"] += 1
        return summary


alert_service = AlertService()
