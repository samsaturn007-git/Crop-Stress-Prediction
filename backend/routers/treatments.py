"""Treatment plan + application log routes."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import AuthUser, get_current_user
from database import _rest_url, get_client
from services.field_service import field_service
from services.history_service import history_service
from services.treatment_service import treatment_service

router = APIRouter()


class ApplicationCreate(BaseModel):
    treatment_name: str
    active_ingredient: Optional[str] = None
    applied_at: Optional[str] = None
    dosage_applied: Optional[str] = None
    area_hectares: Optional[float] = None
    cost_usd: Optional[float] = None
    operator: Optional[str] = None
    notes: Optional[str] = None
    analysis_id: Optional[str] = None
    field_id: Optional[str] = None


@router.get("/analyses/{analysis_id}/treatments")
async def get_treatments_for_analysis(
    analysis_id: str, user: AuthUser = Depends(get_current_user)
):
    analysis = await history_service.get_by_id(analysis_id, user_id=user.id)
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")

    field = None
    if analysis.field_id:
        field = await field_service.get(user.id, analysis.field_id)

    cycle = None
    if analysis.crop_cycle_id:
        client = get_client()
        resp = await client.get(
            _rest_url("crop_cycles"),
            params={"id": f"eq.{analysis.crop_cycle_id}", "limit": "1"},
        )
        if resp.status_code == 200 and resp.json():
            cycle = resp.json()[0]

    plan = await treatment_service.build_plan_for_analysis(
        analysis=analysis, field=field, cycle=cycle
    )
    return plan


@router.post("/analyses/{analysis_id}/treatments/log")
async def log_application_for_analysis(
    analysis_id: str,
    body: ApplicationCreate,
    user: AuthUser = Depends(get_current_user),
):
    analysis = await history_service.get_by_id(analysis_id, user_id=user.id)
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return await treatment_service.log_application(
        user_id=user.id,
        analysis_id=analysis_id,
        field_id=analysis.field_id,
        treatment_name=body.treatment_name,
        active_ingredient=body.active_ingredient,
        applied_at=body.applied_at,
        dosage_applied=body.dosage_applied,
        area_hectares=body.area_hectares,
        cost_usd=body.cost_usd,
        operator=body.operator,
        notes=body.notes,
    )


@router.get("/fields/{field_id}/applications")
async def list_applications(
    field_id: str, user: AuthUser = Depends(get_current_user)
):
    if not await field_service.get(user.id, field_id):
        raise HTTPException(status_code=404, detail="Field not found")
    apps = await treatment_service.list_applications_for_field(user.id, field_id)
    return {"applications": apps}


@router.post("/fields/{field_id}/applications")
async def log_field_application(
    field_id: str,
    body: ApplicationCreate,
    user: AuthUser = Depends(get_current_user),
):
    if not await field_service.get(user.id, field_id):
        raise HTTPException(status_code=404, detail="Field not found")
    return await treatment_service.log_application(
        user_id=user.id,
        analysis_id=body.analysis_id,
        field_id=field_id,
        treatment_name=body.treatment_name,
        active_ingredient=body.active_ingredient,
        applied_at=body.applied_at,
        dosage_applied=body.dosage_applied,
        area_hectares=body.area_hectares,
        cost_usd=body.cost_usd,
        operator=body.operator,
        notes=body.notes,
    )
