"""
Dependency-style rate limiters for specific endpoints.

Used instead of `@limiter.limit(...)` decorators because several routes in
this codebase use `UploadFile` parameters that `slowapi`'s introspection
doesn't play nicely with. These deps enforce per-user / per-key buckets
using the same storage backend as the global limiter.
"""

from __future__ import annotations

import asyncio
import time
from collections import defaultdict
from typing import Optional

from fastapi import HTTPException, Request, status

from config import settings
from middleware.rate_limit import rate_limit_key

_memory_buckets: dict[str, list[float]] = defaultdict(list)
_lock = asyncio.Lock()


async def _check_memory_limit(key: str, limit: int, window_seconds: int) -> Optional[int]:
    """Returns retry_after seconds if rate-limited, None if allowed."""
    now = time.time()
    async with _lock:
        events = _memory_buckets[key]
        cutoff = now - window_seconds
        events[:] = [t for t in events if t >= cutoff]
        if len(events) >= limit:
            oldest = events[0]
            return max(1, int(window_seconds - (now - oldest)))
        events.append(now)
    return None


async def _check_redis_limit(key: str, limit: int, window_seconds: int) -> Optional[int]:
    try:
        import redis.asyncio as redis_lib  # type: ignore

        client = redis_lib.from_url(settings.redis_url, decode_responses=True)
        pipe = client.pipeline()
        now_ms = int(time.time() * 1000)
        window_ms = window_seconds * 1000
        bucket_key = f"rl:{key}:{window_seconds}"
        pipe.zremrangebyscore(bucket_key, 0, now_ms - window_ms)
        pipe.zcard(bucket_key)
        pipe.zadd(bucket_key, {f"{now_ms}:{id(pipe)}": now_ms})
        pipe.expire(bucket_key, window_seconds + 5)
        _, count, _, _ = await pipe.execute()
        if count >= limit:
            return max(1, window_seconds)
    except Exception:
        # If Redis fails we fall back to memory so we still provide some
        # protection rather than breaking the request path.
        return await _check_memory_limit(key, limit, window_seconds)
    return None


async def _check(key: str, limit: int, window_seconds: int) -> Optional[int]:
    if settings.redis_url:
        return await _check_redis_limit(key, limit, window_seconds)
    return await _check_memory_limit(key, limit, window_seconds)


def _rate_limit_response(retry_after: int) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail="Rate limit exceeded",
        headers={"Retry-After": str(retry_after)},
    )


async def analyze_rate_limit(request: Request) -> None:
    limit = settings.analyze_rate_limit_per_day
    retry = await _check(f"analyze:{rate_limit_key(request)}", limit, 86400)
    if retry is not None:
        raise _rate_limit_response(retry)


async def chat_rate_limit(request: Request) -> None:
    limit = settings.chat_rate_limit_per_hour
    retry = await _check(f"chat:{rate_limit_key(request)}", limit, 3600)
    if retry is not None:
        raise _rate_limit_response(retry)
