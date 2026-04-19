"""
Supabase REST client for database operations.
Uses httpx to call the PostgREST API exposed by Supabase.
"""

import httpx
from config import settings


def _headers() -> dict[str, str]:
    # Prefer service_role so the backend can write to RLS-protected tables.
    # The backend enforces its own authorization via JWT verification, so it
    # doesn't need RLS on server-side calls. Fall back to anon key for dev.
    key = settings.supabase_service_role_key or settings.supabase_anon_key
    return {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }


def _rest_url(table: str) -> str:
    return f"{settings.supabase_url}/rest/v1/{table}"


def _storage_url(path: str) -> str:
    return f"{settings.supabase_url}/storage/v1{path}"


_client: httpx.AsyncClient | None = None


def get_client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(headers=_headers(), timeout=30.0)
    return _client


async def init_db():
    """Verify connectivity to Supabase by querying the analyses table."""
    client = get_client()
    resp = await client.get(_rest_url("analyses"), params={"limit": "1"})
    if resp.status_code == 200:
        print("Supabase connection verified")
    else:
        print(f"Supabase connection warning: {resp.status_code} - {resp.text}")
