"""
Unified cache layer. Wraps Redis when `REDIS_URL` is set, otherwise falls
back to a bounded in-process LRU so local dev works without extra ops.

Usage:
    from services.cache import cached

    @cached(ttl=3600, key_fn=lambda lat, lon: f"weather:{lat}:{lon}")
    async def fetch_weather(lat, lon): ...

Design notes:
- Async-safe. The in-memory store uses an `asyncio.Lock` to serialise
  writes; Redis operations use `redis.asyncio` which is already thread-safe.
- Values are JSON-serialised. Callers return plain dicts/lists/primitives.
- `invalidate` is best-effort for pattern matching; callers that need strict
  coherence should prefer passing explicit keys.
"""

from __future__ import annotations

import asyncio
import functools
import json
import logging
import time
from collections import OrderedDict
from typing import Any, Awaitable, Callable, Optional

from config import settings

logger = logging.getLogger(__name__)

_MEMORY_CAPACITY = 2048


class _MemoryCache:
    def __init__(self, capacity: int = _MEMORY_CAPACITY) -> None:
        self._store: "OrderedDict[str, tuple[float, Any]]" = OrderedDict()
        self._lock = asyncio.Lock()
        self._capacity = capacity

    async def get(self, key: str) -> Any:
        async with self._lock:
            entry = self._store.get(key)
            if not entry:
                return None
            expires, value = entry
            if expires and expires < time.time():
                self._store.pop(key, None)
                return None
            self._store.move_to_end(key)
            return value

    async def set(self, key: str, value: Any, ttl: int) -> None:
        async with self._lock:
            expires = time.time() + ttl if ttl else 0
            self._store[key] = (expires, value)
            self._store.move_to_end(key)
            while len(self._store) > self._capacity:
                self._store.popitem(last=False)

    async def delete(self, key: str) -> None:
        async with self._lock:
            self._store.pop(key, None)

    async def clear_prefix(self, prefix: str) -> int:
        async with self._lock:
            keys = [k for k in self._store if k.startswith(prefix)]
            for k in keys:
                self._store.pop(k, None)
            return len(keys)


class _RedisCache:
    def __init__(self, url: str) -> None:
        # Imported lazily so the app still starts if redis isn't installed.
        import redis.asyncio as redis_lib  # type: ignore

        self._client = redis_lib.from_url(url, encoding="utf-8", decode_responses=True)

    async def get(self, key: str) -> Any:
        try:
            raw = await self._client.get(key)
        except Exception as exc:  # network, auth, etc.
            logger.warning("redis get failed for %s: %s", key, exc)
            return None
        if raw is None:
            return None
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return raw

    async def set(self, key: str, value: Any, ttl: int) -> None:
        try:
            raw = json.dumps(value, default=str)
            await self._client.set(key, raw, ex=ttl or None)
        except Exception as exc:
            logger.warning("redis set failed for %s: %s", key, exc)

    async def delete(self, key: str) -> None:
        try:
            await self._client.delete(key)
        except Exception as exc:
            logger.warning("redis delete failed for %s: %s", key, exc)

    async def clear_prefix(self, prefix: str) -> int:
        try:
            count = 0
            async for key in self._client.scan_iter(match=f"{prefix}*", count=500):
                await self._client.delete(key)
                count += 1
            return count
        except Exception as exc:
            logger.warning("redis scan failed for %s: %s", prefix, exc)
            return 0


_cache_backend: Optional[Any] = None


def get_cache():
    global _cache_backend
    if _cache_backend is None:
        if settings.redis_url:
            try:
                _cache_backend = _RedisCache(settings.redis_url)
                logger.info("Cache backend: Redis (%s)", settings.redis_url.split("@")[-1])
            except Exception as exc:
                logger.warning("Redis init failed, falling back to memory: %s", exc)
                _cache_backend = _MemoryCache()
        else:
            _cache_backend = _MemoryCache()
            logger.info("Cache backend: in-memory LRU (capacity=%d)", _MEMORY_CAPACITY)
    return _cache_backend


def cached(*, ttl: int = 3600, key_fn: Callable[..., str]):
    """Decorator for async functions. `key_fn(*args, **kwargs)` builds the cache key."""
    def decorator(func: Callable[..., Awaitable[Any]]):
        @functools.wraps(func)
        async def wrapper(*args, **kwargs):
            cache = get_cache()
            try:
                key = key_fn(*args, **kwargs)
            except Exception as exc:
                logger.warning("cache key_fn failed: %s", exc)
                return await func(*args, **kwargs)
            hit = await cache.get(key)
            if hit is not None:
                return hit
            value = await func(*args, **kwargs)
            if value is not None:
                await cache.set(key, value, ttl)
            return value
        return wrapper
    return decorator


async def invalidate(prefix: str) -> int:
    cache = get_cache()
    return await cache.clear_prefix(prefix)
