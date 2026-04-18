"""Crop cycle CRUD: tracks planting → harvest per field."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Optional

from database import get_client, _rest_url
from services.field_service import field_service

logger = logging.getLogger(__name__)

_CYCLE_SELECT = (
    "id,field_id,crop_name,variety,planted_at,expected_harvest_at,actual_harvest_at,status,created_at"
)


class CycleService:
    async def list_for_field(self, user_id: str, field_id: str) -> list[dict]:
        # Ownership check via field_service.get (returns None if not owned).
        if not await field_service.get(user_id, field_id):
            return []
        client = get_client()
        resp = await client.get(
            _rest_url("crop_cycles"),
            params={
                "field_id": f"eq.{field_id}",
                "order": "planted_at.desc",
                "select": _CYCLE_SELECT,
            },
        )
        resp.raise_for_status()
        return resp.json()

    async def create(
        self,
        user_id: str,
        field_id: str,
        *,
        crop_name: str,
        variety: Optional[str] = None,
        planted_at: str,
        expected_harvest_at: Optional[str] = None,
    ) -> dict:
        if not await field_service.get(user_id, field_id):
            raise PermissionError("Field not owned by user")
        client = get_client()
        # End any active cycle on this field first so only one stays active.
        await client.patch(
            _rest_url("crop_cycles"),
            params={"field_id": f"eq.{field_id}", "status": "eq.active"},
            json={"status": "harvested", "actual_harvest_at": datetime.now(timezone.utc).date().isoformat()},
        )
        resp = await client.post(
            _rest_url("crop_cycles"),
            json={
                "field_id": field_id,
                "crop_name": crop_name,
                "variety": variety,
                "planted_at": planted_at,
                "expected_harvest_at": expected_harvest_at,
                "status": "active",
            },
            headers={"Prefer": "return=representation"},
        )
        resp.raise_for_status()
        return resp.json()[0]

    async def active_cycle_for_field(self, field_id: str) -> Optional[dict]:
        """Return the single active cycle for a field, if any. No ownership check (called internally)."""
        client = get_client()
        resp = await client.get(
            _rest_url("crop_cycles"),
            params={
                "field_id": f"eq.{field_id}",
                "status": "eq.active",
                "order": "planted_at.desc",
                "limit": "1",
                "select": _CYCLE_SELECT,
            },
        )
        if resp.status_code != 200:
            return None
        rows = resp.json()
        return rows[0] if rows else None

    async def end_cycle(self, user_id: str, cycle_id: str, harvested_at: str) -> Optional[dict]:
        client = get_client()
        resp = await client.get(
            _rest_url("crop_cycles"),
            params={"id": f"eq.{cycle_id}", "limit": "1", "select": _CYCLE_SELECT},
        )
        if resp.status_code != 200 or not resp.json():
            return None
        cycle = resp.json()[0]
        if not await field_service.get(user_id, cycle["field_id"]):
            raise PermissionError("Cycle not owned by user")
        patch = {
            "status": "harvested",
            "actual_harvest_at": harvested_at,
        }
        pr = await client.patch(
            _rest_url("crop_cycles"),
            params={"id": f"eq.{cycle_id}"},
            json=patch,
            headers={"Prefer": "return=representation"},
        )
        pr.raise_for_status()
        rows = pr.json()
        return rows[0] if rows else None


cycle_service = CycleService()
