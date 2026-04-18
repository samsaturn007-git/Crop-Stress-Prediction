"""
Treatment plan generator + application log persistence.

Reads the treatment knowledge base (``data/treatments.json``), finds
matching treatments for a disease label, applies crop-cycle / PHI / growth
stage rules, and emits a structured plan. Persists "what was actually
applied" to ``treatment_applications``.
"""

from __future__ import annotations

import json
import logging
from datetime import date, datetime
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

from config import settings
from database import _rest_url, get_client

logger = logging.getLogger(__name__)

_KB_PATH = settings.base_dir / "data" / "treatments.json"


@lru_cache(maxsize=1)
def _load_kb() -> dict[str, Any]:
    try:
        with open(_KB_PATH, "r") as f:
            return json.load(f)
    except Exception as exc:
        logger.error("Failed to load treatments KB: %s", exc)
        return {"aliases": {}, "diseases": {}}


def _normalize_key(raw: str) -> str:
    return (raw or "").lower().strip().replace(" ", "_")


def _disease_key(prediction: str) -> str:
    kb = _load_kb()
    norm = _normalize_key(prediction)
    aliases = kb.get("aliases", {})
    diseases = kb.get("diseases", {})
    if norm in diseases:
        return norm
    if norm in aliases:
        return aliases[norm]
    # partial match against alias values
    for alias_key, alias_val in aliases.items():
        if alias_key in norm:
            return alias_val
    # partial match against known disease keys
    for dkey in diseases:
        if dkey in norm or norm in dkey:
            return dkey
    return "generic_fallback"


def _parse_first_number(s: str | None) -> Optional[float]:
    if not s:
        return None
    buf = ""
    started = False
    for ch in s:
        if ch.isdigit() or ch == ".":
            buf += ch
            started = True
        elif started:
            break
    try:
        return float(buf) if buf else None
    except ValueError:
        return None


def _parse_date(s: Any) -> Optional[date]:
    if not s:
        return None
    if isinstance(s, date):
        return s
    try:
        return datetime.fromisoformat(str(s)).date()
    except Exception:
        try:
            return datetime.strptime(str(s), "%Y-%m-%d").date()
        except Exception:
            return None


def _stage_excluded(treatment: dict, entry: dict, bbch: Optional[int]) -> bool:
    """Check if treatment is flagged as excluded for the current growth stage."""
    if bbch is None:
        return False
    exclusions = entry.get("stage_exclusions") or {}
    for rng_key, active_ids in exclusions.items():
        parts = rng_key.split("_")
        # Format: "<label>_bbch_<lo>_<hi>"
        try:
            bbch_idx = parts.index("bbch")
            lo = int(parts[bbch_idx + 1])
            hi = int(parts[bbch_idx + 2])
        except (ValueError, IndexError):
            continue
        if lo <= bbch <= hi and treatment.get("active_ingredient") in active_ids:
            return True
    return False


class TreatmentService:
    def build_plan(
        self,
        *,
        prediction: str,
        area_hectares: Optional[float] = None,
        expected_harvest_at: Optional[Any] = None,
        growth_stage_bbch: Optional[int] = None,
    ) -> dict[str, Any]:
        kb = _load_kb()
        key = _disease_key(prediction)
        entry = kb.get("diseases", {}).get(key) or kb["diseases"]["generic_fallback"]

        harvest_date = _parse_date(expected_harvest_at)
        today = date.today()
        days_to_harvest = (harvest_date - today).days if harvest_date else None

        area = area_hectares if (area_hectares and area_hectares > 0) else 1.0
        conventional: list[dict] = []
        organic: list[dict] = []
        biological = entry.get("biological_controls", [])
        cultural = entry.get("cultural_practices", [])

        for t in entry.get("treatments", []):
            cost_per_ha = t.get("cost_per_ha_usd")
            total_cost = round(cost_per_ha * area, 2) if (cost_per_ha is not None) else None
            phi_days = t.get("phi_days") or 0

            phi_warning = None
            if days_to_harvest is not None and phi_days > days_to_harvest:
                phi_warning = (
                    f"Pre-harvest interval ({phi_days}d) exceeds days to expected harvest "
                    f"({days_to_harvest}d) — do not apply."
                )

            excluded = _stage_excluded(t, entry, growth_stage_bbch)

            dosage_val = _parse_first_number(t.get("dosage_per_ha"))
            dosage_total = None
            if dosage_val is not None:
                unit = (t.get("dosage_per_ha") or "").strip().split(" ", 1)
                unit_str = unit[1] if len(unit) > 1 else ""
                dosage_total = f"{round(dosage_val * area, 2)} {unit_str}".strip()

            card = {
                "name": t.get("name"),
                "active_ingredient": t.get("active_ingredient"),
                "type": t.get("type"),
                "dosage_per_ha": t.get("dosage_per_ha"),
                "dosage_total": dosage_total,
                "water_per_ha": t.get("water_per_ha"),
                "rei_hours": t.get("rei_hours"),
                "phi_days": phi_days,
                "organic": bool(t.get("organic")),
                "cost_per_ha_usd": cost_per_ha,
                "total_cost_usd": total_cost,
                "phi_warning": phi_warning,
                "stage_excluded": excluded,
                "notes": t.get("notes"),
            }
            (organic if card["organic"] else conventional).append(card)

        return {
            "disease_key": key,
            "disease_label": entry.get("label", key.replace("_", " ").title()),
            "area_hectares": area,
            "days_to_harvest": days_to_harvest,
            "growth_stage_bbch": growth_stage_bbch,
            "conventional": conventional,
            "organic": organic,
            "biological": biological,
            "cultural_practices": cultural,
            "disclaimer": kb.get("_meta", {}).get(
                "disclaimer",
                "Advisory only; verify pesticide registration in your region.",
            ),
        }

    async def build_plan_for_analysis(
        self, *, analysis, field: Optional[dict] = None, cycle: Optional[dict] = None
    ) -> dict[str, Any]:
        prediction = ""
        if analysis.visual:
            prediction = analysis.visual.top_prediction or ""
        area = (field or {}).get("area_hectares") if field else None
        harvest = (cycle or {}).get("expected_harvest_at") if cycle else None
        bbch = getattr(analysis, "growth_stage_bbch", None)
        return self.build_plan(
            prediction=prediction,
            area_hectares=area,
            expected_harvest_at=harvest,
            growth_stage_bbch=bbch,
        )

    async def log_application(
        self,
        *,
        user_id: str,
        analysis_id: Optional[str],
        field_id: Optional[str],
        treatment_name: str,
        active_ingredient: Optional[str] = None,
        applied_at: Optional[str] = None,
        dosage_applied: Optional[str] = None,
        area_hectares: Optional[float] = None,
        cost_usd: Optional[float] = None,
        operator: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> dict[str, Any]:
        row = {
            "user_id": user_id,
            "analysis_id": analysis_id,
            "field_id": field_id,
            "treatment_name": treatment_name,
            "active_ingredient": active_ingredient,
            "applied_at": applied_at or datetime.utcnow().isoformat(),
            "dosage_applied": dosage_applied,
            "area_hectares": area_hectares,
            "cost_usd": cost_usd,
            "operator": operator,
            "notes": notes,
        }
        client = get_client()
        resp = await client.post(_rest_url("treatment_applications"), json=row)
        resp.raise_for_status()
        return resp.json()[0]

    async def list_applications_for_field(self, user_id: str, field_id: str) -> list[dict]:
        client = get_client()
        resp = await client.get(
            _rest_url("treatment_applications"),
            params={
                "user_id": f"eq.{user_id}",
                "field_id": f"eq.{field_id}",
                "order": "applied_at.desc",
                "select": "*",
            },
        )
        resp.raise_for_status()
        return resp.json()


treatment_service = TreatmentService()
