"""
slowapi-backed rate limiting.

Per-route policies are applied in the routers themselves via
`@limiter.limit(...)`; this module centralises the Limiter construction so
the key function falls back sensibly when requests come in unauthenticated
(IP + user-agent fingerprint) vs authenticated (user id from the JWT).

For multi-worker deployments set REDIS_URL; in-memory storage only works
within one process.
"""

from __future__ import annotations

import hashlib
import logging
from typing import Optional

import jwt
from fastapi import Request
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.responses import JSONResponse

from config import settings

logger = logging.getLogger(__name__)


def _user_from_request(request: Request) -> Optional[str]:
    """Best-effort user-id extraction without throwing on malformed JWTs."""
    auth = request.headers.get("authorization") or ""
    if not auth.lower().startswith("bearer "):
        return None
    token = auth.split(" ", 1)[1]
    try:
        # We don't verify here — this is purely a rate-limit key. Real auth
        # is enforced in the route dependencies.
        claims = jwt.decode(token, options={"verify_signature": False, "verify_exp": False})
        return claims.get("sub")
    except Exception:
        return None


def rate_limit_key(request: Request) -> str:
    user_id = _user_from_request(request)
    if user_id:
        return f"user:{user_id}"
    api_key = request.headers.get("x-api-key")
    if api_key:
        return "key:" + hashlib.sha256(api_key.encode()).hexdigest()[:16]
    ip = get_remote_address(request)
    ua = request.headers.get("user-agent", "")[:64]
    return f"ip:{ip}:{hashlib.sha256(ua.encode()).hexdigest()[:10]}"


def _storage_uri() -> str:
    if settings.redis_url:
        return settings.redis_url
    return "memory://"


limiter = Limiter(
    key_func=rate_limit_key,
    storage_uri=_storage_uri(),
    default_limits=[f"{settings.default_rate_limit_per_min}/minute"],
)


def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    retry_after = getattr(exc, "retry_after", None) or 60
    return JSONResponse(
        status_code=429,
        content={
            "detail": "Rate limit exceeded",
            "limit": str(exc.detail) if exc.detail else None,
            "retry_after_seconds": retry_after,
        },
        headers={"Retry-After": str(retry_after)},
    )
