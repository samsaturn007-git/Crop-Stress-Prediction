"""CRUD for fields + polygon area computation + point-in-field lookup."""

from __future__ import annotations

import logging
import math
from typing import Any, Optional

from database import get_client, _rest_url

logger = logging.getLogger(__name__)

_FIELD_SELECT = (
    "id,farm_id,name,crop_name,area_hectares,boundary,centroid_lat,centroid_lon,planted_at,created_at"
)

_EARTH_RADIUS_M = 6_371_008.8


def _ring_area_m2(coords: list[list[float]]) -> float:
    """Spherical-excess area for a closed lon/lat ring. Returns m²."""
    if len(coords) < 4:
        return 0.0
    total = 0.0
    for i in range(len(coords) - 1):
        lon1, lat1 = coords[i]
        lon2, lat2 = coords[i + 1]
        total += math.radians(lon2 - lon1) * (2 + math.sin(math.radians(lat1)) + math.sin(math.radians(lat2)))
    return abs(total * _EARTH_RADIUS_M * _EARTH_RADIUS_M / 2.0)


def _polygon_area_ha(geometry: Any) -> Optional[float]:
    """Compute polygon/multi-polygon area in hectares from GeoJSON geometry."""
    if not isinstance(geometry, dict):
        return None
    gtype = geometry.get("type")
    coords = geometry.get("coordinates")
    if not coords:
        return None
    m2 = 0.0
    try:
        if gtype == "Polygon":
            # First ring outer, rest are holes.
            rings = coords
            if rings:
                m2 = _ring_area_m2(rings[0]) - sum(_ring_area_m2(r) for r in rings[1:])
        elif gtype == "MultiPolygon":
            for poly in coords:
                if not poly:
                    continue
                m2 += _ring_area_m2(poly[0]) - sum(_ring_area_m2(r) for r in poly[1:])
        else:
            return None
    except Exception:
        return None
    if m2 <= 0:
        return 0.0
    return round(m2 / 10_000.0, 4)


def _polygon_centroid(geometry: Any) -> Optional[tuple[float, float]]:
    """Approximate centroid (mean of outer-ring vertices). Good enough for display."""
    if not isinstance(geometry, dict):
        return None
    coords = geometry.get("coordinates")
    if not coords:
        return None
    try:
        if geometry.get("type") == "Polygon":
            ring = coords[0]
        elif geometry.get("type") == "MultiPolygon":
            ring = coords[0][0]
        else:
            return None
        if not ring:
            return None
        # Drop the repeated closing vertex to avoid bias.
        pts = ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring
        n = len(pts)
        if n == 0:
            return None
        lon = sum(p[0] for p in pts) / n
        lat = sum(p[1] for p in pts) / n
        return (lat, lon)
    except Exception:
        return None


def _point_in_ring(lat: float, lon: float, ring: list[list[float]]) -> bool:
    """Standard ray-casting point-in-polygon test."""
    inside = False
    n = len(ring)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        intersect = ((yi > lat) != (yj > lat)) and (
            lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi
        )
        if intersect:
            inside = not inside
        j = i
    return inside


def _point_in_geometry(lat: float, lon: float, geometry: Any) -> bool:
    if not isinstance(geometry, dict):
        return False
    gtype = geometry.get("type")
    coords = geometry.get("coordinates")
    if not coords:
        return False
    try:
        if gtype == "Polygon":
            if not _point_in_ring(lat, lon, coords[0]):
                return False
            for hole in coords[1:]:
                if _point_in_ring(lat, lon, hole):
                    return False
            return True
        if gtype == "MultiPolygon":
            for poly in coords:
                if not poly:
                    continue
                if _point_in_ring(lat, lon, poly[0]) and not any(
                    _point_in_ring(lat, lon, h) for h in poly[1:]
                ):
                    return True
            return False
    except Exception:
        return False
    return False


class FieldService:
    async def _owned_farm_ids(self, user_id: str) -> list[str]:
        client = get_client()
        resp = await client.get(
            _rest_url("farms"),
            params={"user_id": f"eq.{user_id}", "select": "id"},
        )
        resp.raise_for_status()
        return [r["id"] for r in resp.json()]

    async def list_for_farm(self, user_id: str, farm_id: str) -> list[dict]:
        # Verify ownership
        owned = await self._owned_farm_ids(user_id)
        if farm_id not in owned:
            return []
        client = get_client()
        resp = await client.get(
            _rest_url("fields"),
            params={
                "farm_id": f"eq.{farm_id}",
                "order": "created_at.desc",
                "select": _FIELD_SELECT,
            },
        )
        resp.raise_for_status()
        return resp.json()

    async def create(
        self,
        user_id: str,
        farm_id: str,
        *,
        name: str,
        crop_name: Optional[str] = None,
        boundary: Any = None,
        centroid_lat: Optional[float] = None,
        centroid_lon: Optional[float] = None,
        planted_at: Optional[str] = None,
    ) -> dict:
        owned = await self._owned_farm_ids(user_id)
        if farm_id not in owned:
            raise PermissionError("Farm not owned by user")

        area_ha = _polygon_area_ha(boundary) if boundary else None
        if (centroid_lat is None or centroid_lon is None) and boundary:
            c = _polygon_centroid(boundary)
            if c:
                centroid_lat, centroid_lon = c

        payload = {
            "farm_id": farm_id,
            "name": name,
            "crop_name": crop_name,
            "boundary": boundary,
            "area_hectares": area_ha,
            "centroid_lat": centroid_lat,
            "centroid_lon": centroid_lon,
            "planted_at": planted_at,
        }
        client = get_client()
        resp = await client.post(
            _rest_url("fields"),
            json=payload,
            headers={"Prefer": "return=representation"},
        )
        resp.raise_for_status()
        return resp.json()[0]

    async def get(self, user_id: str, field_id: str) -> Optional[dict]:
        client = get_client()
        resp = await client.get(
            _rest_url("fields"),
            params={"id": f"eq.{field_id}", "limit": "1", "select": _FIELD_SELECT + ",farm_id"},
        )
        resp.raise_for_status()
        rows = resp.json()
        if not rows:
            return None
        row = rows[0]
        owned = await self._owned_farm_ids(user_id)
        if row["farm_id"] not in owned:
            return None
        return row

    async def update(self, user_id: str, field_id: str, patch: dict) -> Optional[dict]:
        existing = await self.get(user_id, field_id)
        if not existing:
            return None
        allowed = {"name", "crop_name", "boundary", "planted_at", "centroid_lat", "centroid_lon"}
        body = {k: v for k, v in patch.items() if k in allowed}
        if "boundary" in body and body["boundary"]:
            body["area_hectares"] = _polygon_area_ha(body["boundary"])
            if "centroid_lat" not in body or "centroid_lon" not in body:
                c = _polygon_centroid(body["boundary"])
                if c:
                    body.setdefault("centroid_lat", c[0])
                    body.setdefault("centroid_lon", c[1])
        if not body:
            return existing
        client = get_client()
        resp = await client.patch(
            _rest_url("fields"),
            params={"id": f"eq.{field_id}"},
            json=body,
            headers={"Prefer": "return=representation"},
        )
        resp.raise_for_status()
        rows = resp.json()
        return rows[0] if rows else existing

    async def delete(self, user_id: str, field_id: str) -> bool:
        existing = await self.get(user_id, field_id)
        if not existing:
            return False
        client = get_client()
        resp = await client.delete(
            _rest_url("fields"),
            params={"id": f"eq.{field_id}"},
            headers={"Prefer": "return=representation"},
        )
        resp.raise_for_status()
        return len(resp.json()) > 0

    async def find_field_at(self, user_id: str, lat: float, lon: float) -> Optional[str]:
        """Return id of first owned field whose boundary contains (lat, lon)."""
        farm_ids = await self._owned_farm_ids(user_id)
        if not farm_ids:
            return None
        client = get_client()
        resp = await client.get(
            _rest_url("fields"),
            params={
                "farm_id": f"in.({','.join(farm_ids)})",
                "select": "id,boundary",
            },
        )
        if resp.status_code != 200:
            return None
        for row in resp.json():
            if _point_in_geometry(lat, lon, row.get("boundary")):
                return row["id"]
        return None


field_service = FieldService()
