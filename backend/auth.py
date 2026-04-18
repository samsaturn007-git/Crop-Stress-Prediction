"""
Supabase JWT verification for FastAPI.

Supports both the legacy HS256 shared-secret flow and the newer asymmetric
(ES256 / RS256) keys served from Supabase's JWKS endpoint. JWKS is fetched
once and cached; on a signature failure or unknown ``kid`` the cache is
invalidated so key rotations are picked up automatically.
"""

from __future__ import annotations

import hashlib
import logging
import threading
import time
from dataclasses import dataclass
from typing import Any, Optional

import httpx
import jwt
from fastapi import Depends, Header, HTTPException, status

from config import settings

logger = logging.getLogger(__name__)

_JWKS_CACHE: dict[str, Any] = {}
_JWKS_LOCK = threading.Lock()
_JWKS_TTL_SECONDS = 3600


@dataclass
class AuthUser:
    id: str
    email: Optional[str]
    role: str
    access_token: str


def _jwks_url() -> str:
    return f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"


def _fetch_jwks(force: bool = False) -> list[dict]:
    now = time.time()
    with _JWKS_LOCK:
        cached = _JWKS_CACHE.get("keys")
        fetched_at = _JWKS_CACHE.get("fetched_at", 0)
        if not force and cached and now - fetched_at < _JWKS_TTL_SECONDS:
            return cached
    try:
        resp = httpx.get(_jwks_url(), timeout=5.0)
        resp.raise_for_status()
        keys = resp.json().get("keys", [])
    except Exception as exc:
        logger.error("JWKS fetch failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to fetch auth signing keys",
        ) from exc
    with _JWKS_LOCK:
        _JWKS_CACHE["keys"] = keys
        _JWKS_CACHE["fetched_at"] = now
    return keys


def _decode_asymmetric(token: str) -> dict:
    """Verify a token signed with an asymmetric key from the JWKS endpoint."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.InvalidTokenError as e:
        raise HTTPException(status_code=401, detail=f"Invalid token header: {e}")

    kid = header.get("kid")
    alg = header.get("alg", "ES256")

    for attempt in range(2):
        keys = _fetch_jwks(force=attempt == 1)
        jwk = next((k for k in keys if k.get("kid") == kid), None)
        if not jwk:
            if attempt == 0:
                continue
            raise HTTPException(status_code=401, detail="Unknown signing key")
        try:
            public_key = jwt.PyJWK(jwk).key
            return jwt.decode(
                token,
                public_key,
                algorithms=[alg],
                audience="authenticated",
                options={"verify_exp": True},
            )
        except jwt.ExpiredSignatureError:
            raise HTTPException(status_code=401, detail="Token expired")
        except jwt.InvalidSignatureError:
            if attempt == 0:
                continue  # maybe key rotated, retry with fresh JWKS
            raise HTTPException(status_code=401, detail="Invalid signature")
        except jwt.InvalidTokenError as e:
            raise HTTPException(status_code=401, detail=f"Invalid token: {e}")
    raise HTTPException(status_code=401, detail="Could not verify token")


def _decode_hs256(token: str) -> dict:
    if not settings.supabase_jwt_secret:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Server auth not configured: SUPABASE_JWT_SECRET missing",
        )
    try:
        return jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
            options={"verify_exp": True},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError as e:
        raise HTTPException(status_code=401, detail=f"Invalid token: {e}")


def _decode(token: str) -> dict:
    """Verify a Supabase JWT using the algorithm declared in its header."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.InvalidTokenError as e:
        raise HTTPException(status_code=401, detail=f"Invalid token header: {e}")
    alg = (header.get("alg") or "").upper()
    if alg == "HS256":
        return _decode_hs256(token)
    if alg in {"ES256", "RS256", "EDDSA"}:
        return _decode_asymmetric(token)
    raise HTTPException(status_code=401, detail=f"Unsupported token algorithm: {alg}")


def _token_from_header(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    return parts[1]


async def _lookup_api_key(raw_key: str) -> Optional[AuthUser]:
    """Look up a raw API key by its sha256 hash."""
    from database import get_client, _rest_url

    key_hash = hashlib.sha256(raw_key.encode()).hexdigest()
    client = get_client()
    resp = await client.get(
        _rest_url("api_keys"),
        params={
            "key_hash": f"eq.{key_hash}",
            "revoked": "eq.false",
            "select": "user_id",
            "limit": "1",
        },
    )
    if resp.status_code != 200:
        return None
    rows = resp.json()
    if not rows:
        return None
    await client.patch(
        _rest_url("api_keys"),
        params={"key_hash": f"eq.{key_hash}"},
        json={"last_used_at": "now()"},
    )
    return AuthUser(
        id=rows[0]["user_id"],
        email=None,
        role="authenticated",
        access_token="",
    )


async def get_current_user(
    authorization: Optional[str] = Header(None),
    x_api_key: Optional[str] = Header(None),
) -> AuthUser:
    if x_api_key:
        user = await _lookup_api_key(x_api_key)
        if user:
            return user
        raise HTTPException(status_code=401, detail="Invalid API key")

    token = _token_from_header(authorization)
    if not token:
        raise HTTPException(status_code=401, detail="Missing auth token")
    claims = _decode(token)
    return AuthUser(
        id=claims["sub"],
        email=claims.get("email"),
        role=claims.get("role", "authenticated"),
        access_token=token,
    )


async def get_optional_user(
    authorization: Optional[str] = Header(None),
    x_api_key: Optional[str] = Header(None),
) -> Optional[AuthUser]:
    try:
        if authorization or x_api_key:
            return await get_current_user(authorization, x_api_key)
    except HTTPException:
        return None
    return None
