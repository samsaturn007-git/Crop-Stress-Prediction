"""
Lead-time stress alert framework (Phase 2, Part 6).

Turns a ``StressForecast`` into an alert when any probability crosses the
threshold policy AND no alert has fired for the same location in the prior
12 hours (dedup). Persists every fired alert to Supabase for history, and
dispatches via ``notification_service`` when channels are attached.

PPT Slide 6 Objective #5 ("stress probability alerts").
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from config import settings
from database import _rest_url, get_client
from services import notification_service
from services.stress_forecast_service import StressForecast

logger = logging.getLogger(__name__)

DEFAULT_PROB_THRESHOLD = 0.6
DEDUP_WINDOW_HOURS = 12
STRESS_TYPE_LABELS = {
    "heat": "Heat stress",
    "water": "Water stress (drought)",
    "waterlog": "Waterlogging",
}

MITIGATION_HINTS: dict[str, list[str]] = {
    "heat": [
        "Schedule irrigation during early morning to pre-cool the canopy.",
        "Delay non-essential field operations until evening.",
    ],
    "water": [
        "Plan a deficit-irrigation top-up within the next 24h.",
        "Mulch exposed rows to slow evaporation.",
    ],
    "waterlog": [
        "Clear field drains and avoid traffic on saturated ground.",
        "Delay nitrogen application until soil drains (loss risk).",
    ],
}


def _location_key(lat: float, lon: float) -> str:
    """Round to ~100 m so near-duplicate points dedup together."""
    return f"{round(lat, 3)}:{round(lon, 3)}"


class StressAlertService:
    """Threshold-based alert generator for abiotic stress forecasts."""

    def __init__(
        self,
        prob_threshold: float = DEFAULT_PROB_THRESHOLD,
        dedup_hours: int = DEDUP_WINDOW_HOURS,
    ) -> None:
        self.prob_threshold = prob_threshold
        self.dedup_hours = dedup_hours

    # ------------------------------------------------------------
    # Threshold evaluation
    # ------------------------------------------------------------

    def _dominant_stress(self, forecast: StressForecast) -> tuple[str, float]:
        probs = {
            "heat": forecast.heat_prob,
            "water": forecast.water_prob,
            "waterlog": forecast.waterlog_prob,
        }
        stress_type, prob = max(probs.items(), key=lambda kv: kv[1])
        return stress_type, prob

    def _build_payload(
        self,
        forecast: StressForecast,
        stress_type: str,
        prob: float,
        lat: float,
        lon: float,
    ) -> dict[str, Any]:
        drivers = [
            {"feature": d.feature, "contribution": round(d.contribution, 4)}
            for d in forecast.top_drivers[:5]
        ]
        label = STRESS_TYPE_LABELS.get(stress_type, stress_type)
        return {
            "stress_type": stress_type,
            "stress_label": label,
            "probability": round(prob, 4),
            "lead_hours": forecast.lead_hours,
            "lat": lat,
            "lon": lon,
            "top_drivers": drivers,
            "mitigation": MITIGATION_HINTS.get(stress_type, []),
            "confidence": round(forecast.confidence, 4),
            "model_version": forecast.model_version,
            "generated_at": forecast.generated_at.isoformat(),
        }

    # ------------------------------------------------------------
    # Persistence + dedup
    # ------------------------------------------------------------

    async def _last_alert_for_location(
        self, location_key: str
    ) -> Optional[datetime]:
        client = get_client()
        resp = await client.get(
            _rest_url("stress_alerts"),
            params={
                "location_key": f"eq.{location_key}",
                "order": "fired_at.desc",
                "limit": "1",
                "select": "fired_at",
            },
        )
        if resp.status_code != 200 or not resp.json():
            return None
        try:
            return datetime.fromisoformat(resp.json()[0]["fired_at"].replace("Z", "+00:00"))
        except Exception:
            return None

    async def _persist_alert(
        self,
        *,
        location_key: str,
        user_id: Optional[str],
        field_id: Optional[str],
        payload: dict[str, Any],
    ) -> None:
        row = {
            "location_key": location_key,
            "user_id": user_id,
            "field_id": field_id,
            "stress_type": payload["stress_type"],
            "probability": payload["probability"],
            "lead_hours": payload["lead_hours"],
            "payload": payload,
        }
        client = get_client()
        resp = await client.post(
            _rest_url("stress_alerts"),
            json=row,
            headers={"Prefer": "return=minimal"},
        )
        if resp.status_code >= 400:
            logger.warning(
                "stress_alerts insert failed: %s %s",
                resp.status_code,
                resp.text[:200],
            )

    # ------------------------------------------------------------
    # Public entry points
    # ------------------------------------------------------------

    async def evaluate(
        self,
        forecast: StressForecast,
        *,
        lat: float,
        lon: float,
        user_id: Optional[str] = None,
        field_id: Optional[str] = None,
        channels: Optional[list[str]] = None,
        field_name: str = "Tracked location",
    ) -> Optional[dict[str, Any]]:
        """Evaluate one forecast. Return the fired alert payload, or ``None``.

        Flow:
          1. pick dominant stress class
          2. short-circuit if prob <= threshold
          3. dedup against last alert for the same rounded (lat, lon) in 12h
          4. persist and (optionally) dispatch notifications
        """
        stress_type, prob = self._dominant_stress(forecast)
        if prob <= self.prob_threshold:
            return None

        location_key = _location_key(lat, lon)
        last = await self._last_alert_for_location(location_key)
        if last and datetime.now(timezone.utc) - last < timedelta(hours=self.dedup_hours):
            logger.info(
                "stress alert skipped (dedup) loc=%s last=%s", location_key, last
            )
            return None

        payload = self._build_payload(forecast, stress_type, prob, lat, lon)
        payload["status"] = "fired"

        await self._persist_alert(
            location_key=location_key,
            user_id=user_id,
            field_id=field_id,
            payload=payload,
        )

        if user_id and channels:
            mitigation_line = (
                " ".join(payload["mitigation"][:1]) if payload["mitigation"] else ""
            )
            message = (
                f"{payload['stress_label']} probability {payload['probability']:.0%} "
                f"in the next {payload['lead_hours']}h. {mitigation_line}"
            ).strip()
            try:
                payload["dispatch"] = await notification_service.dispatch_alert(
                    user_id=user_id,
                    field_name=field_name,
                    subject=f"[CropGuard] {payload['stress_label']} forecast",
                    message=message,
                    channels=channels,
                )
            except Exception as exc:
                logger.warning("stress alert dispatch failed: %s", exc)

        return payload


stress_alert_service = StressAlertService(
    prob_threshold=getattr(settings, "stress_alert_prob_threshold", DEFAULT_PROB_THRESHOLD),
    dedup_hours=getattr(settings, "stress_alert_dedup_hours", DEDUP_WINDOW_HOURS),
)
