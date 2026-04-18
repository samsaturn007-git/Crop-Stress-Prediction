"""
Spray-timing optimizer.

Given a disease progression baseline (from ``forecast_service``) and a set
of candidate treatments, pick the day that maximises the integral of
avoided severity subject to constraints:
- No spraying on forecast rain days.
- No spraying during bloom stages for bee-toxic actives (BBCH 60–69).
- Respect PHI where possible.

Intentionally simple — exhaustively scans days 0–6 per treatment.
"""

from __future__ import annotations

import logging
from typing import Any, Optional

from services import forecast_service

logger = logging.getLogger(__name__)


_BEE_TOXIC_INGREDIENTS = {
    "imidacloprid", "thiamethoxam", "clothianidin", "fipronil",
    "chlorpyrifos", "malathion", "carbaryl",
}


def _ingredient_bee_toxic(ingredient: Optional[str]) -> bool:
    if not ingredient:
        return False
    return ingredient.lower().strip() in _BEE_TOXIC_INGREDIENTS


def _is_rain_day(env_row: dict[str, Any], threshold_mm: float = 5.0) -> bool:
    # In our aggregated env rows we only track wet_hours; heavy wetness is a proxy.
    return env_row.get("wet_hours", 0) >= 16


async def optimize(
    *,
    baseline: dict[str, Any],
    treatments: list[dict[str, Any]],
    growth_stage_bbch: Optional[int] = None,
    days_to_harvest: Optional[int] = None,
) -> dict[str, Any]:
    """Return the best spray recommendation or ``{"action": "none"}``.

    ``treatments`` is the list from ``treatments.json`` — each needs
    ``name``, ``active_ingredient``, and ideally ``efficacy_pct`` /
    ``residual_days``. Defaults are applied when missing.
    """
    env = baseline.get("daily_env") or []
    baseline_series = baseline.get("severity_pct") or []
    if not env or not baseline_series:
        return {"action": "none", "reason": "No forecast data available."}

    baseline_auc = float(sum(baseline_series))
    in_bloom = growth_stage_bbch is not None and 60 <= growth_stage_bbch <= 69

    best: Optional[dict[str, Any]] = None
    for t in treatments:
        efficacy = float(t.get("efficacy_pct") or t.get("efficacy") or 65)
        residual = int(t.get("residual_days") or 7)
        phi = int(t.get("phi_days") or 0)
        ingredient = t.get("active_ingredient")

        if in_bloom and _ingredient_bee_toxic(ingredient):
            continue
        if days_to_harvest is not None and phi > days_to_harvest:
            continue

        for day_idx in range(min(5, len(env))):  # scan days 0–4 (too late after that)
            if _is_rain_day(env[day_idx]):
                continue

            projected = await forecast_service.simulate_with_treatment(
                baseline=baseline,
                spray_day_index=day_idx,
                efficacy_pct=efficacy,
                residual_days=residual,
            )
            if not projected:
                continue

            treated_auc = float(sum(projected))
            avoided = baseline_auc - treated_auc
            peak_with = max(projected) if projected else 0
            peak_without = max(baseline_series)

            score = avoided - (day_idx * 1.0)  # tiny preference for earlier spray
            candidate = {
                "treatment_name": t.get("name"),
                "active_ingredient": ingredient,
                "spray_day_index": day_idx,
                "spray_date": env[day_idx]["date"],
                "efficacy_pct": efficacy,
                "residual_days": residual,
                "projected_series": projected,
                "avoided_severity_auc": round(avoided, 1),
                "peak_with_treatment": round(peak_with, 1),
                "peak_without_treatment": round(peak_without, 1),
                "score": score,
            }
            if best is None or candidate["score"] > best["score"]:
                best = candidate

    if best is None:
        return {
            "action": "none",
            "reason": (
                "No suitable spray day found — rain forecast, bloom-stage "
                "restrictions, or PHI constraints block all candidates."
            ),
        }

    peak_without = best["peak_without_treatment"]
    peak_with = best["peak_with_treatment"]
    narrative = (
        f"Without treatment, projected peak severity is {peak_without:.0f}% by "
        f"day {baseline.get('dates', []).index(baseline.get('peak_day')) + 1 if baseline.get('peak_day') in (baseline.get('dates') or []) else '?'}. "
        f"Applying {best['treatment_name']} on {best['spray_date']} reduces peak to {peak_with:.0f}%."
    )
    return {
        "action": "spray",
        "recommendation": best,
        "narrative": narrative,
    }
