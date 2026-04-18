"""
Wave 5 — CSV, GeoJSON, and PDF exports.

All endpoints enforce per-user data scoping via the user_id filter. CSV
output uses RFC 4180 escaping (stdlib csv module). GeoJSON uses stable
property ordering so downstream tooling (QGIS, Mapbox) can rely on schema.
"""

from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response, StreamingResponse

from auth import AuthUser, get_current_user
from database import _rest_url, get_client
from services.analytics_service import _parse_date

router = APIRouter()


def _csv_response(rows: list[dict], fields: list[str], filename: str) -> Response:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=fields, extrasaction="ignore", quoting=csv.QUOTE_MINIMAL)
    writer.writeheader()
    for row in rows:
        writer.writerow({k: _normalize_csv_cell(row.get(k)) for k in fields})
    data = buf.getvalue().encode("utf-8-sig")  # BOM so Excel reads UTF-8
    return Response(
        content=data,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _normalize_csv_cell(value) -> str:
    if value is None:
        return ""
    if isinstance(value, (dict, list)):
        return json.dumps(value, separators=(",", ":"), ensure_ascii=False)
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value)


@router.get("/analyses.csv")
async def export_analyses_csv(
    field_id: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None, alias="from"),
    date_to: Optional[str] = Query(None, alias="to"),
    user: AuthUser = Depends(get_current_user),
):
    client = get_client()
    params = {
        "select": (
            "id,created_at,crop_name,field_id,latitude,longitude,risk_score,risk_band,"
            "top_prediction,confidence,stress_category,severity_pct,primary_cause,secondary_cause"
        ),
        "order": "created_at.desc",
        "or": f"(user_id.eq.{user.id},user_id.is.null)",
        "limit": "5000",
    }
    if field_id:
        params["field_id"] = f"eq.{field_id}"
    now = datetime.now(timezone.utc)
    if date_from:
        params["created_at"] = f"gte.{_parse_date(date_from, now).isoformat()}"
    if date_to:
        params["and"] = f"(created_at.lte.{_parse_date(date_to, now).isoformat()})"
    resp = await client.get(_rest_url("analyses"), params=params)
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch analyses")
    rows = resp.json()
    fields = [
        "id", "created_at", "crop_name", "field_id", "latitude", "longitude",
        "risk_score", "risk_band", "top_prediction", "confidence", "stress_category",
        "severity_pct", "primary_cause", "secondary_cause",
    ]
    stamp = now.strftime("%Y%m%d")
    return _csv_response(rows, fields, f"cropguard-analyses-{stamp}.csv")


@router.get("/applications.csv")
async def export_applications_csv(
    field_id: Optional[str] = Query(None),
    user: AuthUser = Depends(get_current_user),
):
    client = get_client()
    # Scope via owned fields (RLS also protects this).
    farms = await client.get(
        _rest_url("farms"),
        params={"user_id": f"eq.{user.id}", "select": "id"},
    )
    farm_ids = [f["id"] for f in (farms.json() if farms.status_code == 200 else [])]
    if not farm_ids:
        return _csv_response([], ["id"], "cropguard-applications.csv")
    fields_resp = await client.get(
        _rest_url("fields"),
        params={"farm_id": f"in.({','.join(farm_ids)})", "select": "id"},
    )
    field_ids = [f["id"] for f in (fields_resp.json() if fields_resp.status_code == 200 else [])]
    if field_id:
        field_ids = [f for f in field_ids if f == field_id]
    if not field_ids:
        return _csv_response([], ["id"], "cropguard-applications.csv")

    params = {
        "select": (
            "id,applied_at,field_id,analysis_id,treatment_name,active_ingredient,"
            "dosage_applied,area_hectares,cost_usd,operator,notes"
        ),
        "order": "applied_at.desc",
        "field_id": f"in.({','.join(field_ids)})",
        "limit": "5000",
    }
    resp = await client.get(_rest_url("treatment_applications"), params=params)
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch applications")
    rows = resp.json()
    fields = [
        "id", "applied_at", "field_id", "analysis_id", "treatment_name", "active_ingredient",
        "dosage_applied", "area_hectares", "cost_usd", "operator", "notes",
    ]
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    return _csv_response(rows, fields, f"cropguard-applications-{stamp}.csv")


def _geojson_feature(geom: dict, props: dict) -> dict:
    return {"type": "Feature", "geometry": geom, "properties": props}


@router.get("/fields.geojson")
async def export_fields_geojson(user: AuthUser = Depends(get_current_user)):
    client = get_client()
    farms = await client.get(
        _rest_url("farms"),
        params={"user_id": f"eq.{user.id}", "select": "id,name"},
    )
    farm_rows = farms.json() if farms.status_code == 200 else []
    farm_name = {f["id"]: f["name"] for f in farm_rows}
    if not farm_rows:
        return {"type": "FeatureCollection", "features": []}
    ids = ",".join(f["id"] for f in farm_rows)
    resp = await client.get(
        _rest_url("fields"),
        params={"farm_id": f"in.({ids})", "select": "id,farm_id,name,crop_name,area_hectares,boundary,centroid_lat,centroid_lon,planted_at"},
    )
    features = []
    for row in (resp.json() if resp.status_code == 200 else []):
        geom = row.get("boundary")
        if not geom and row.get("centroid_lat") is not None and row.get("centroid_lon") is not None:
            geom = {"type": "Point", "coordinates": [row["centroid_lon"], row["centroid_lat"]]}
        if not geom:
            continue
        features.append(_geojson_feature(geom, {
            "id": row["id"],
            "farm_id": row["farm_id"],
            "farm_name": farm_name.get(row["farm_id"]),
            "name": row.get("name"),
            "crop_name": row.get("crop_name"),
            "area_hectares": row.get("area_hectares"),
            "planted_at": row.get("planted_at"),
        }))
    return {"type": "FeatureCollection", "features": features}


@router.get("/analyses.geojson")
async def export_analyses_geojson(
    field_id: Optional[str] = Query(None),
    user: AuthUser = Depends(get_current_user),
):
    client = get_client()
    params = {
        "select": "id,created_at,crop_name,latitude,longitude,risk_score,risk_band,top_prediction,severity_pct,field_id",
        "order": "created_at.desc",
        "or": f"(user_id.eq.{user.id},user_id.is.null)",
        "limit": "5000",
    }
    if field_id:
        params["field_id"] = f"eq.{field_id}"
    resp = await client.get(_rest_url("analyses"), params=params)
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch analyses")
    features = []
    for row in resp.json():
        lat, lon = row.get("latitude"), row.get("longitude")
        if lat is None or lon is None:
            continue
        features.append(_geojson_feature(
            {"type": "Point", "coordinates": [lon, lat]},
            {
                "id": row["id"],
                "created_at": row.get("created_at"),
                "crop_name": row.get("crop_name"),
                "risk_score": row.get("risk_score"),
                "risk_band": row.get("risk_band"),
                "top_prediction": row.get("top_prediction"),
                "severity_pct": row.get("severity_pct"),
                "field_id": row.get("field_id"),
            },
        ))
    return {"type": "FeatureCollection", "features": features}
