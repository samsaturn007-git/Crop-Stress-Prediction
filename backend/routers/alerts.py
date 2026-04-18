"""HTTP routes for alert rules, fired alerts, and push subscriptions."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth import AuthUser, get_current_user
from services.alert_service import alert_service
from services.epidemiology_service import available_rule_types

router = APIRouter()


class AlertRuleCreate(BaseModel):
    field_id: str
    rule_type: str = Field(..., description="late_blight, apple_scab, heat_stress, drought, custom")
    thresholds: dict[str, Any] = Field(default_factory=dict)
    channels: list[str] = Field(default_factory=lambda: ["email"])


class AlertRulePatch(BaseModel):
    enabled: Optional[bool] = None
    thresholds: Optional[dict[str, Any]] = None
    channels: Optional[list[str]] = None
    rule_type: Optional[str] = None


class PushSubBody(BaseModel):
    endpoint: str
    p256dh: str
    auth: str
    user_agent: Optional[str] = None


@router.get("/rules")
async def list_rules(
    field_id: Optional[str] = None,
    user: AuthUser = Depends(get_current_user),
):
    rules = await alert_service.list_rules_for_user(user.id, field_id)
    return {"rules": rules}


@router.post("/rules")
async def create_rule(body: AlertRuleCreate, user: AuthUser = Depends(get_current_user)):
    try:
        rule = await alert_service.create_rule(
            user.id,
            body.field_id,
            body.rule_type,
            body.thresholds,
            body.channels,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return rule


@router.patch("/rules/{rule_id}")
async def patch_rule(
    rule_id: str,
    body: AlertRulePatch,
    user: AuthUser = Depends(get_current_user),
):
    rule = await alert_service.update_rule(
        user.id, rule_id, body.model_dump(exclude_none=True)
    )
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    return rule


@router.delete("/rules/{rule_id}")
async def delete_rule(rule_id: str, user: AuthUser = Depends(get_current_user)):
    ok = await alert_service.delete_rule(user.id, rule_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Rule not found")
    return {"deleted": True}


@router.post("/rules/{rule_id}/evaluate")
async def evaluate_rule_now(rule_id: str, user: AuthUser = Depends(get_current_user)):
    rules = await alert_service.list_rules_for_user(user.id)
    rule = next((r for r in rules if r["id"] == rule_id), None)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    return await alert_service.evaluate_one(rule)


@router.get("/types")
async def list_rule_types():
    return {"types": available_rule_types()}


@router.get("")
async def list_fired(
    unread: bool = False,
    user: AuthUser = Depends(get_current_user),
):
    alerts = await alert_service.list_alerts(user.id, only_unacknowledged=unread)
    return {"alerts": alerts}


@router.get("/unread-count")
async def unread_count(user: AuthUser = Depends(get_current_user)):
    count = await alert_service.unread_count(user.id)
    return {"count": count}


@router.post("/{alert_id}/acknowledge")
async def ack_alert(alert_id: str, user: AuthUser = Depends(get_current_user)):
    ok = await alert_service.acknowledge(user.id, alert_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"acknowledged": True}


@router.post("/acknowledge-all")
async def ack_all(user: AuthUser = Depends(get_current_user)):
    n = await alert_service.acknowledge_all(user.id)
    return {"acknowledged": n}


@router.post("/push/subscribe")
async def push_subscribe(body: PushSubBody, user: AuthUser = Depends(get_current_user)):
    sub = await alert_service.save_push_subscription(
        user.id, body.endpoint, body.p256dh, body.auth, body.user_agent
    )
    return {"subscription": sub}


@router.post("/push/unsubscribe")
async def push_unsubscribe(body: PushSubBody, user: AuthUser = Depends(get_current_user)):
    ok = await alert_service.remove_push_subscription(user.id, body.endpoint)
    return {"unsubscribed": ok}
