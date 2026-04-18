"""
Wave 5 — Analytics aggregation endpoints.

All endpoints are per-user (RLS-enforced via the fetched user_id filter) and
return small JSON payloads suitable for direct use in Recharts.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query

from auth import AuthUser, get_current_user
from services.analytics_service import analytics_service, _parse_date

router = APIRouter()


@router.get("/summary")
async def get_summary(user: AuthUser = Depends(get_current_user)):
    return await analytics_service.summary(user.id)


@router.get("/disease-trends")
async def disease_trends(
    field_id: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None, alias="from"),
    date_to: Optional[str] = Query(None, alias="to"),
    user: AuthUser = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    return await analytics_service.disease_trends(
        user.id,
        field_id=field_id,
        from_dt=_parse_date(date_from, now),
        to_dt=_parse_date(date_to, now),
    )


@router.get("/risk-distribution")
async def risk_distribution(
    period: str = Query("30d", pattern=r"^\d+d$"),
    field_id: Optional[str] = Query(None),
    user: AuthUser = Depends(get_current_user),
):
    days = int(period.rstrip("d")) if period.endswith("d") else 30
    return await analytics_service.risk_distribution(
        user.id, period_days=days, field_id=field_id
    )


@router.get("/field-heatmap")
async def field_heatmap(
    farm_id: Optional[str] = Query(None),
    user: AuthUser = Depends(get_current_user),
):
    return await analytics_service.field_heatmap(user.id, farm_id=farm_id)


@router.get("/yoy")
async def yoy(
    field_id: str = Query(...),
    metric: str = Query("severity", pattern=r"^(severity|risk)$"),
    weeks: int = Query(12, ge=4, le=52),
    user: AuthUser = Depends(get_current_user),
):
    return await analytics_service.yoy(
        user.id, field_id=field_id, metric=metric, weeks=weeks
    )


@router.get("/needs-attention")
async def needs_attention(
    limit: int = Query(5, ge=1, le=50),
    user: AuthUser = Depends(get_current_user),
):
    return await analytics_service.needs_attention(user.id, limit=limit)


@router.get("/fields/{field_id}/timeline")
async def field_timeline(
    field_id: str,
    limit: int = Query(500, ge=1, le=2000),
    user: AuthUser = Depends(get_current_user),
):
    return await analytics_service.field_timeline(user.id, field_id=field_id, limit=limit)
