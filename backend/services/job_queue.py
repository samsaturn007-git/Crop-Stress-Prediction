"""
Database-backed async job queue.

Single-process async worker using the ``jobs`` table as a durable FIFO with
SKIP-LOCKED-style claim semantics (via column-based locking since we go
through PostgREST rather than raw SQL). No Redis dependency.

Usage:
    @job_queue.handler("process_batch")
    async def process_batch_job(payload):
        ...

    await job_queue.enqueue("process_batch", {"batch_id": ...})
    job_queue.start_worker()  # called from FastAPI lifespan
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import socket
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Awaitable, Callable, Optional

from config import settings
from database import _rest_url, get_client

logger = logging.getLogger(__name__)


Handler = Callable[[dict[str, Any]], Awaitable[dict[str, Any] | None]]


class JobQueue:
    def __init__(self) -> None:
        self._handlers: dict[str, Handler] = {}
        self._tasks: list[asyncio.Task] = []
        self._stop = asyncio.Event()
        self._worker_id = f"{socket.gethostname()}:{os.getpid()}:{uuid.uuid4().hex[:6]}"

    def handler(self, kind: str) -> Callable[[Handler], Handler]:
        def decorator(fn: Handler) -> Handler:
            self._handlers[kind] = fn
            return fn
        return decorator

    def register(self, kind: str, fn: Handler) -> None:
        self._handlers[kind] = fn

    async def enqueue(
        self,
        kind: str,
        payload: dict[str, Any],
        *,
        priority: int = 0,
        delay_seconds: int = 0,
        max_attempts: int = 2,
    ) -> Optional[dict]:
        client = get_client()
        scheduled = datetime.now(timezone.utc) + timedelta(seconds=delay_seconds)
        row = {
            "kind": kind,
            "payload": payload,
            "priority": priority,
            "scheduled_for": scheduled.isoformat(),
            "max_attempts": max_attempts,
            "status": "queued",
        }
        resp = await client.post(
            _rest_url("jobs"),
            json=row,
            headers={"Prefer": "return=representation"},
        )
        if resp.status_code not in (200, 201):
            logger.error("enqueue failed: %s %s", resp.status_code, resp.text[:200])
            return None
        rows = resp.json()
        return rows[0] if rows else None

    async def _claim_one(self) -> Optional[dict]:
        """Atomically claim the next queued job by flipping status."""
        client = get_client()
        now_iso = datetime.now(timezone.utc).isoformat()
        # Find candidate
        resp = await client.get(
            _rest_url("jobs"),
            params={
                "status": "eq.queued",
                "scheduled_for": f"lte.{now_iso}",
                "order": "priority.desc,scheduled_for.asc",
                "limit": "1",
                "select": "id,kind,payload,attempts,max_attempts",
            },
        )
        if resp.status_code != 200:
            return None
        rows = resp.json()
        if not rows:
            return None
        job = rows[0]
        # Attempt to claim by PATCH with a filter on still-queued status.
        lock_until = (datetime.now(timezone.utc) + timedelta(seconds=settings.job_lock_seconds)).isoformat()
        claim_resp = await client.patch(
            _rest_url("jobs"),
            params={"id": f"eq.{job['id']}", "status": "eq.queued"},
            json={
                "status": "running",
                "locked_by": self._worker_id,
                "locked_until": lock_until,
                "attempts": (job.get("attempts") or 0) + 1,
                "updated_at": now_iso,
            },
            headers={"Prefer": "return=representation"},
        )
        if claim_resp.status_code != 200:
            return None
        claimed = claim_resp.json()
        if not claimed:
            return None
        return claimed[0]

    async def _complete(self, job_id: str, result: Any) -> None:
        client = get_client()
        await client.patch(
            _rest_url("jobs"),
            params={"id": f"eq.{job_id}"},
            json={
                "status": "done",
                "result": result or {},
                "locked_by": None,
                "locked_until": None,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )

    async def _fail(self, job: dict, error: str) -> None:
        client = get_client()
        attempts = job.get("attempts") or 1
        max_attempts = job.get("max_attempts") or 2
        if attempts >= max_attempts:
            patch = {
                "status": "failed",
                "error": error[:2000],
                "locked_by": None,
                "locked_until": None,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        else:
            # Requeue with exponential backoff
            backoff_s = min(300, 10 * (2 ** (attempts - 1)))
            scheduled = datetime.now(timezone.utc) + timedelta(seconds=backoff_s)
            patch = {
                "status": "queued",
                "error": error[:2000],
                "locked_by": None,
                "locked_until": None,
                "scheduled_for": scheduled.isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        await client.patch(
            _rest_url("jobs"),
            params={"id": f"eq.{job['id']}"},
            json=patch,
        )

    async def _worker_loop(self, worker_idx: int) -> None:
        logger.info("job worker %d started (%s)", worker_idx, self._worker_id)
        poll = max(0.5, settings.job_poll_interval_seconds)
        while not self._stop.is_set():
            try:
                job = await self._claim_one()
                if job is None:
                    await asyncio.wait_for(self._stop.wait(), timeout=poll)
                    continue
                handler = self._handlers.get(job["kind"])
                if handler is None:
                    await self._fail(job, f"no handler registered for kind={job['kind']}")
                    continue
                try:
                    logger.info("running job %s kind=%s", job["id"], job["kind"])
                    result = await handler(job.get("payload") or {})
                    await self._complete(job["id"], result if isinstance(result, dict) else {"ok": True})
                except Exception as exc:
                    logger.exception("job %s failed", job["id"])
                    await self._fail(job, str(exc))
            except asyncio.TimeoutError:
                continue
            except Exception as exc:
                logger.exception("worker loop error: %s", exc)
                await asyncio.sleep(poll)

    def start_worker(self) -> None:
        if self._tasks:
            return
        self._stop.clear()
        for i in range(max(1, settings.job_worker_concurrency)):
            self._tasks.append(asyncio.create_task(self._worker_loop(i)))

    async def stop_worker(self) -> None:
        self._stop.set()
        for t in self._tasks:
            try:
                await asyncio.wait_for(t, timeout=5)
            except asyncio.TimeoutError:
                t.cancel()
        self._tasks.clear()


job_queue = JobQueue()


def register_default_handlers() -> None:
    """Import handler modules so they register themselves. Called at startup."""
    # Late imports to avoid circular deps at module load.
    try:
        from tasks import process_batch  # noqa: F401
    except Exception as exc:
        logger.warning("process_batch task not loaded: %s", exc)
    try:
        from tasks import refresh_ndvi  # noqa: F401
    except Exception as exc:
        logger.warning("refresh_ndvi task not loaded: %s", exc)
    try:
        from tasks import segment_analysis  # noqa: F401
    except Exception as exc:
        logger.warning("segment_analysis task not loaded: %s", exc)
