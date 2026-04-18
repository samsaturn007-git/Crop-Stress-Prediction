"""
In-process scheduler for alert evaluation.

Uses asyncio to run ``alert_service.run_once`` every ``ALERT_INTERVAL_HOURS``.
Designed to be started from FastAPI's lifespan so it lives and dies with the
web process. For production, swap this out for APScheduler, a Supabase Edge
Function cron, or a dedicated worker.
"""

from __future__ import annotations

import asyncio
import logging

from services.alert_service import alert_service

logger = logging.getLogger(__name__)

ALERT_INTERVAL_HOURS = 6


async def _loop():
    # Small initial delay so the first tick doesn't race with app startup.
    await asyncio.sleep(30)
    while True:
        try:
            summary = await alert_service.run_once()
            logger.info("Alert sweep: %s", summary)
        except Exception as exc:
            logger.error("Alert sweep failed: %s", exc)
        await asyncio.sleep(ALERT_INTERVAL_HOURS * 3600)


_task: asyncio.Task | None = None


def start_scheduler() -> asyncio.Task:
    global _task
    if _task and not _task.done():
        return _task
    loop = asyncio.get_event_loop()
    _task = loop.create_task(_loop(), name="alert-scheduler")
    return _task


def stop_scheduler() -> None:
    global _task
    if _task and not _task.done():
        _task.cancel()
    _task = None
