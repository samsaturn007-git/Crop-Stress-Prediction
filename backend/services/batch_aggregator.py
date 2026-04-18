"""
Aggregate analyses within a batch into a summary payload.

Computes disease distribution, mean/std severity, spatial heatmap cells
(when images are geotagged), and the worst-10 analyses by risk score.
"""

from __future__ import annotations

import logging
from collections import Counter
from statistics import mean, pstdev
from typing import Any

from database import _rest_url, get_client

logger = logging.getLogger(__name__)


_HEATMAP_GRID = 12  # cells per axis


async def aggregate(batch_id: str) -> dict[str, Any]:
    client = get_client()
    resp = await client.get(
        _rest_url("analyses"),
        params={
            "batch_id": f"eq.{batch_id}",
            "select": "id,risk_score,severity_pct,top_prediction,stress_category,latitude,longitude,image_path",
            "order": "risk_score.desc",
        },
    )
    resp.raise_for_status()
    rows = resp.json() or []

    if not rows:
        return {
            "disease_distribution": {},
            "mean_severity": 0.0,
            "std_severity": 0.0,
            "heatmap_cells": [],
            "worst_images": [],
            "total": 0,
        }

    # Disease distribution (by stress_category; fall back to top_prediction).
    labels = [
        (r.get("stress_category") or r.get("top_prediction") or "Unknown") for r in rows
    ]
    dist = dict(Counter(labels))

    sev_vals = [float(r["severity_pct"]) for r in rows if r.get("severity_pct") is not None]
    mean_sev = round(mean(sev_vals), 2) if sev_vals else 0.0
    std_sev = round(pstdev(sev_vals), 2) if len(sev_vals) >= 2 else 0.0

    # Spatial heatmap from GPS coords.
    geotagged = [
        r for r in rows
        if r.get("latitude") is not None and r.get("longitude") is not None
    ]
    heatmap_cells: list[dict[str, Any]] = []
    if geotagged:
        lats = [float(r["latitude"]) for r in geotagged]
        lons = [float(r["longitude"]) for r in geotagged]
        lat_min, lat_max = min(lats), max(lats)
        lon_min, lon_max = min(lons), max(lons)
        lat_span = max(1e-6, lat_max - lat_min)
        lon_span = max(1e-6, lon_max - lon_min)
        cells: dict[tuple[int, int], list[float]] = {}
        for r in geotagged:
            lat = float(r["latitude"])
            lon = float(r["longitude"])
            row_i = min(_HEATMAP_GRID - 1, int((lat - lat_min) / lat_span * _HEATMAP_GRID))
            col_i = min(_HEATMAP_GRID - 1, int((lon - lon_min) / lon_span * _HEATMAP_GRID))
            cells.setdefault((row_i, col_i), []).append(float(r.get("risk_score") or 0))
        for (row_i, col_i), risks in cells.items():
            cell_lat = lat_min + (row_i + 0.5) / _HEATMAP_GRID * lat_span
            cell_lon = lon_min + (col_i + 0.5) / _HEATMAP_GRID * lon_span
            heatmap_cells.append({
                "lat": round(cell_lat, 6),
                "lon": round(cell_lon, 6),
                "risk": round(mean(risks), 1),
                "count": len(risks),
            })

    worst = [
        {
            "id": r["id"],
            "risk_score": float(r.get("risk_score") or 0),
            "severity_pct": r.get("severity_pct"),
            "image_path": r.get("image_path"),
            "top_prediction": r.get("top_prediction"),
        }
        for r in rows[:10]
    ]

    return {
        "disease_distribution": dist,
        "mean_severity": mean_sev,
        "std_severity": std_sev,
        "heatmap_cells": heatmap_cells,
        "worst_images": worst,
        "total": len(rows),
    }
