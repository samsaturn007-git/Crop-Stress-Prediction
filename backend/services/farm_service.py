"""CRUD for user-scoped farms via Supabase REST."""

from __future__ import annotations

import logging
from typing import Optional

from database import get_client, _rest_url

logger = logging.getLogger(__name__)


class FarmService:
    async def list_for_user(self, user_id: str) -> list[dict]:
        client = get_client()
        resp = await client.get(
            _rest_url("farms"),
            params={
                "user_id": f"eq.{user_id}",
                "order": "created_at.desc",
                "select": "id,name,created_at",
            },
        )
        resp.raise_for_status()
        farms = resp.json()
        # Count fields + sum area per farm (lightweight second query).
        if not farms:
            return []
        ids = ",".join(f["id"] for f in farms)
        fresp = await client.get(
            _rest_url("fields"),
            params={
                "farm_id": f"in.({ids})",
                "select": "farm_id,area_hectares",
            },
        )
        fresp.raise_for_status()
        by_farm: dict[str, dict] = {}
        for row in fresp.json():
            fid = row["farm_id"]
            entry = by_farm.setdefault(fid, {"count": 0, "area": 0.0})
            entry["count"] += 1
            entry["area"] += float(row.get("area_hectares") or 0.0)
        for f in farms:
            stats = by_farm.get(f["id"], {"count": 0, "area": 0.0})
            f["field_count"] = stats["count"]
            f["total_area_hectares"] = round(stats["area"], 3)
        return farms

    async def create(self, user_id: str, name: str) -> dict:
        client = get_client()
        resp = await client.post(
            _rest_url("farms"),
            json={"user_id": user_id, "name": name},
            headers={"Prefer": "return=representation"},
        )
        resp.raise_for_status()
        return resp.json()[0]

    async def get(self, user_id: str, farm_id: str) -> Optional[dict]:
        client = get_client()
        resp = await client.get(
            _rest_url("farms"),
            params={
                "id": f"eq.{farm_id}",
                "user_id": f"eq.{user_id}",
                "limit": "1",
            },
        )
        resp.raise_for_status()
        rows = resp.json()
        return rows[0] if rows else None

    async def delete(self, user_id: str, farm_id: str) -> bool:
        client = get_client()
        resp = await client.delete(
            _rest_url("farms"),
            params={"id": f"eq.{farm_id}", "user_id": f"eq.{user_id}"},
            headers={"Prefer": "return=representation"},
        )
        resp.raise_for_status()
        return len(resp.json()) > 0


farm_service = FarmService()
