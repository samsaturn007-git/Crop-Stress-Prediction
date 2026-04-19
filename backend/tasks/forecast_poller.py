"""
Scheduled stress-forecast poller (Phase 2, Part 6).

Every ``FORECAST_POLL_INTERVAL_HOURS`` the poller walks the set of tracked
locations (unique ``(lat, lon)`` pairs seen in ``analyses``), pulls a fresh
forecast for each, and hands it to ``stress_alert_service`` for threshold
evaluation + dedup.

In-process asyncio mirrors the pattern used by ``tasks/check_alerts.py``.
For multi-process deployments, swap this out for APScheduler with the
SQLAlchemy job store or a Supabase Edge Function cron.
"""

from __future__ import annotations

import asyncio
import logging

from services.history_service import history_service
from services.stress_alert_service import stress_alert_service
from services.stress_forecast_service import stress_forecast_service

logger = logging.getLogger(__name__)

FORECAST_POLL_INTERVAL_HOURS = 3
INITIAL_DELAY_SECONDS = 60  # don't race with app startup
LOCATION_STAGGER_SECONDS = 2  # small gap so we don't saturate feature fetch


async def run_once() -> dict:
    """Run one sweep across tracked locations. Returns a short summary."""
    if not stress_forecast_service.is_ready():
        logger.info("stress forecast model not ready — skipping poll")
        return {"ok": False, "reason": "model_not_ready"}

    locations = await history_service.list_tracked_locations()
    summary = {
        "total": len(locations),
        "forecast_ok": 0,
        "forecast_fail": 0,
        "alerts": 0,
    }
    for loc in locations:
        try:
            forecast = await stress_forecast_service.forecast(
                lat=loc["lat"], lon=loc["lon"], lead_hours=48
            )
        except Exception as exc:
            logger.warning("poller forecast failed lat=%s lon=%s: %s", loc["lat"], loc["lon"], exc)
            summary["forecast_fail"] += 1
            await asyncio.sleep(LOCATION_STAGGER_SECONDS)
            continue
        if forecast is None:
            summary["forecast_fail"] += 1
            continue
        summary["forecast_ok"] += 1
        try:
            await history_service.save_stress_forecast(loc["lat"], loc["lon"], forecast)
        except Exception as exc:
            logger.warning("poller persist failed: %s", exc)
        try:
            alert = await stress_alert_service.evaluate(
                forecast,
                lat=loc["lat"],
                lon=loc["lon"],
                user_id=loc.get("user_id"),
                field_id=loc.get("field_id"),
            )
            if alert:
                summary["alerts"] += 1
        except Exception as exc:
            logger.warning("poller alert eval failed: %s", exc)
        await asyncio.sleep(LOCATION_STAGGER_SECONDS)

    logger.info("stress forecast poller summary: %s", summary)
    return summary


async def _loop(interval_hours: int) -> None:
    await asyncio.sleep(INITIAL_DELAY_SECONDS)
    while True:
        try:
            await run_once()
        except Exception as exc:
            logger.error("forecast poller iteration failed: %s", exc)
        await asyncio.sleep(max(60, interval_hours * 3600))


_task: asyncio.Task | None = None


def start_poller(interval_hours: int = FORECAST_POLL_INTERVAL_HOURS) -> asyncio.Task:
    global _task
    if _task and not _task.done():
        return _task
    loop = asyncio.get_event_loop()
    _task = loop.create_task(_loop(interval_hours), name="stress-forecast-poller")
    return _task


def stop_poller() -> None:
    global _task
    if _task and not _task.done():
        _task.cancel()
    _task = None
