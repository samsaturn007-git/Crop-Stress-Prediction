"""
Weather-driven disease risk models.

Implements classic epidemiological rules used to predict outbreaks:

- Smith Period (late blight of potato/tomato): 2 consecutive days with
  min_temp > 10°C and >= 11 hours of RH > 90%.
- Mills Period (apple scab): leaf wetness hours vs temperature lookup.
- Heat stress: sustained days over crop-specific max.
- Drought stress: rolling dry-day count + ET0.
- Generic humidity/RH trigger: RH above threshold for N consecutive hours.

Each evaluator takes a forecast payload (Open-Meteo hourly + daily) and
returns:
    {
        "triggered": bool,
        "risk_level": "low" | "moderate" | "high" | "severe",
        "trigger_date": "YYYY-MM-DD" | None,
        "message": str,
        "detail": {...},
    }
"""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from typing import Any, Iterable, Optional

import httpx

from config import settings

logger = logging.getLogger(__name__)

_TIMEOUT = 15.0

# Mills leaf-wetness requirement for primary apple-scab infection
# (hours leaf-wetness needed at a given mean temp, °C).
_MILLS_TABLE: list[tuple[float, float]] = [
    (26.6, 13.0),
    (25.5, 11.0),
    (24.0, 9.0),
    (22.0, 8.0),
    (20.0, 7.0),
    (18.0, 6.5),
    (16.0, 6.0),
    (14.0, 7.0),
    (12.0, 9.0),
    (10.0, 12.0),
    (8.0, 15.0),
    (6.0, 19.0),
    (4.0, 28.0),
    (2.0, 41.0),
]


async def fetch_forecast_hourly(lat: float, lon: float, days: int = 5) -> dict[str, Any]:
    """Fetch hourly + daily forecast from Open-Meteo for risk evaluation."""
    params = {
        "latitude": lat,
        "longitude": lon,
        "hourly": "temperature_2m,relative_humidity_2m,precipitation,dew_point_2m",
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration,relative_humidity_2m_max,relative_humidity_2m_min",
        "timezone": "auto",
        "forecast_days": days,
    }
    async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
        resp = await client.get(settings.open_meteo_url, params=params)
        resp.raise_for_status()
        return resp.json()


def _group_hours_by_date(times: list[str], values: list[Any]) -> dict[str, list[Any]]:
    grouped: dict[str, list[Any]] = {}
    for t, v in zip(times, values):
        d = t.split("T", 1)[0]
        grouped.setdefault(d, []).append(v)
    return grouped


def _risk_band(score: float) -> str:
    if score >= 80:
        return "severe"
    if score >= 60:
        return "high"
    if score >= 30:
        return "moderate"
    return "low"


def evaluate_late_blight(forecast: dict[str, Any], thresholds: Optional[dict] = None) -> dict[str, Any]:
    """Smith Period / Wallin DSV detection for late blight.

    Smith Period is 'two consecutive days each with min_temp > 10°C and
    >= 11 hours of RH > 90%'. We also accumulate a simple daily severity
    score loosely based on the Wallin table (hours of high RH near the
    critical range of 18–22°C).
    """
    t = thresholds or {}
    min_temp_c = float(t.get("min_temp_c", 10.0))
    rh_pct = float(t.get("rh_pct", 90.0))
    rh_hours = int(t.get("rh_hours", 11))

    hourly = forecast.get("hourly", {})
    times = hourly.get("time", []) or []
    temps = hourly.get("temperature_2m", []) or []
    rhs = hourly.get("relative_humidity_2m", []) or []
    if not times:
        return {"triggered": False, "risk_level": "low", "trigger_date": None,
                "message": "No forecast data available.", "detail": {}}

    temp_by_day = _group_hours_by_date(times, temps)
    rh_by_day = _group_hours_by_date(times, rhs)

    daily: list[dict] = []
    for day in sorted(temp_by_day.keys()):
        min_t = min(temp_by_day[day]) if temp_by_day[day] else None
        high_rh_hours = sum(1 for r in rh_by_day.get(day, []) if r is not None and r > rh_pct)
        smith = (min_t is not None and min_t > min_temp_c and high_rh_hours >= rh_hours)
        # DSV-like accumulation: hours within 18–22°C AND RH > 90%.
        dsv = 0
        for ti, hour_rh in zip(temp_by_day[day], rh_by_day.get(day, [])):
            if ti is None or hour_rh is None:
                continue
            if 18.0 <= ti <= 22.0 and hour_rh > rh_pct:
                dsv += 1
        daily.append({"date": day, "min_temp": min_t, "high_rh_hours": high_rh_hours,
                      "smith": smith, "dsv": dsv})

    # Need two consecutive "smith" days.
    trigger_date = None
    consec = 0
    for row in daily:
        if row["smith"]:
            consec += 1
            if consec >= 2:
                trigger_date = row["date"]
                break
        else:
            consec = 0

    if trigger_date is None:
        max_dsv = max((r["dsv"] for r in daily), default=0)
        if max_dsv >= 6:
            return {
                "triggered": True,
                "risk_level": _risk_band(40 + max_dsv * 3),
                "trigger_date": next((r["date"] for r in daily if r["dsv"] == max_dsv), None),
                "message": f"Elevated late-blight risk: {max_dsv}h of 18–22°C + RH>{rh_pct}%.",
                "detail": {"daily": daily, "max_dsv": max_dsv},
            }
        return {
            "triggered": False,
            "risk_level": "low",
            "trigger_date": None,
            "message": "No Smith Period detected in next forecast window.",
            "detail": {"daily": daily},
        }

    return {
        "triggered": True,
        "risk_level": "high",
        "trigger_date": trigger_date,
        "message": (
            f"Smith Period detected: min temp > {min_temp_c}°C and "
            f">= {rh_hours}h of RH > {rh_pct}% for 2 consecutive days ending {trigger_date}."
        ),
        "detail": {"daily": daily},
    }


def _mills_hours_required(mean_temp: float) -> Optional[float]:
    """Interpolate required leaf wetness hours for a given mean temp."""
    if mean_temp < 2 or mean_temp > 27:
        return None
    # Walk the table to find hours required.
    last_t, last_h = _MILLS_TABLE[0]
    for t, h in _MILLS_TABLE[1:]:
        if t <= mean_temp <= last_t:
            # Linear interp.
            span = last_t - t
            if span == 0:
                return h
            frac = (last_t - mean_temp) / span
            return last_h + (h - last_h) * frac
        last_t, last_h = t, h
    return _MILLS_TABLE[-1][1]


def evaluate_apple_scab(forecast: dict[str, Any], thresholds: Optional[dict] = None) -> dict[str, Any]:
    """Approximate Mills Period for apple scab.

    We proxy 'leaf wetness' as hours with RH >= 95% or with precipitation > 0.
    Then compare accumulated wetness against the Mills lookup at the mean
    temperature for each run.
    """
    t = thresholds or {}
    wet_rh = float(t.get("leaf_wet_rh", 95.0))

    hourly = forecast.get("hourly", {})
    times = hourly.get("time", []) or []
    temps = hourly.get("temperature_2m", []) or []
    rhs = hourly.get("relative_humidity_2m", []) or []
    precip = hourly.get("precipitation", []) or []
    if not times:
        return {"triggered": False, "risk_level": "low", "trigger_date": None,
                "message": "No forecast data.", "detail": {}}

    # Walk hours and find continuous wetness runs.
    runs: list[dict] = []
    run_temps: list[float] = []
    run_start: Optional[str] = None
    for i, ts in enumerate(times):
        rh = rhs[i] if i < len(rhs) else None
        p = precip[i] if i < len(precip) else 0
        temp = temps[i] if i < len(temps) else None
        wet = (rh is not None and rh >= wet_rh) or (p is not None and p > 0)
        if wet:
            if run_start is None:
                run_start = ts
            if temp is not None:
                run_temps.append(temp)
        else:
            if run_start is not None:
                mean_t = sum(run_temps) / len(run_temps) if run_temps else 0.0
                runs.append({"start": run_start, "hours": len(run_temps), "mean_temp": mean_t})
                run_start = None
                run_temps = []
    if run_start is not None:
        mean_t = sum(run_temps) / len(run_temps) if run_temps else 0.0
        runs.append({"start": run_start, "hours": len(run_temps), "mean_temp": mean_t})

    triggered_run: Optional[dict] = None
    for r in runs:
        req = _mills_hours_required(r["mean_temp"])
        if req is not None and r["hours"] >= req:
            triggered_run = {**r, "required": req}
            break

    if triggered_run is None:
        return {
            "triggered": False,
            "risk_level": "low",
            "trigger_date": None,
            "message": "No Mills Period (leaf-wetness) threshold reached.",
            "detail": {"runs": runs},
        }

    return {
        "triggered": True,
        "risk_level": "high",
        "trigger_date": triggered_run["start"].split("T", 1)[0],
        "message": (
            f"Mills Period: {triggered_run['hours']}h leaf wetness at "
            f"{triggered_run['mean_temp']:.1f}°C (>= {triggered_run['required']:.1f}h required)."
        ),
        "detail": triggered_run,
    }


def evaluate_heat_stress(forecast: dict[str, Any], thresholds: Optional[dict] = None) -> dict[str, Any]:
    t = thresholds or {}
    max_c = float(t.get("max_temp_c", 35.0))
    days_needed = int(t.get("days", 2))

    daily = forecast.get("daily", {})
    dates = daily.get("time", []) or []
    highs = daily.get("temperature_2m_max", []) or []

    hot = [(d, h) for d, h in zip(dates, highs) if h is not None and h >= max_c]
    if len(hot) < days_needed:
        return {
            "triggered": False, "risk_level": "low", "trigger_date": None,
            "message": f"Heat stress: only {len(hot)}/{days_needed} days above {max_c}°C.",
            "detail": {"hot_days": hot},
        }
    peak = max(h for _, h in hot)
    return {
        "triggered": True,
        "risk_level": _risk_band(50 + (peak - max_c) * 5),
        "trigger_date": hot[0][0],
        "message": f"Heat stress: {len(hot)} forecast days at or above {max_c}°C (peak {peak:.1f}°C).",
        "detail": {"hot_days": hot, "peak": peak},
    }


def evaluate_drought(forecast: dict[str, Any], thresholds: Optional[dict] = None) -> dict[str, Any]:
    t = thresholds or {}
    min_precip = float(t.get("min_precip_mm_7d", 3.0))
    min_humidity = float(t.get("min_humidity_pct", 35.0))

    daily = forecast.get("daily", {})
    precip_sum = sum(v for v in daily.get("precipitation_sum", []) if v is not None)
    et0_sum = sum(v for v in daily.get("et0_fao_evapotranspiration", []) if v is not None)
    rh_min = daily.get("relative_humidity_2m_min", []) or []
    rh_low_days = sum(1 for r in rh_min if r is not None and r < min_humidity)

    if precip_sum >= min_precip and rh_low_days < 3:
        return {
            "triggered": False, "risk_level": "low", "trigger_date": None,
            "message": f"Drought: {precip_sum:.1f}mm forecast precipitation (threshold {min_precip}mm).",
            "detail": {"precip_sum": precip_sum, "et0_sum": et0_sum, "rh_low_days": rh_low_days},
        }
    score = 40 + max(0.0, min_precip - precip_sum) * 10 + rh_low_days * 5
    return {
        "triggered": True,
        "risk_level": _risk_band(score),
        "trigger_date": (daily.get("time") or [None])[0],
        "message": (
            f"Drought risk: {precip_sum:.1f}mm forecast (threshold {min_precip}mm), "
            f"{rh_low_days} days with RH < {min_humidity}%."
        ),
        "detail": {"precip_sum": precip_sum, "et0_sum": et0_sum, "rh_low_days": rh_low_days},
    }


def evaluate_custom(forecast: dict[str, Any], thresholds: Optional[dict] = None) -> dict[str, Any]:
    """Generic rule: humidity above X for Y consecutive hours."""
    t = thresholds or {}
    rh_pct = float(t.get("rh_pct", 85.0))
    hours_needed = int(t.get("hours", 8))

    hourly = forecast.get("hourly", {})
    times = hourly.get("time", []) or []
    rhs = hourly.get("relative_humidity_2m", []) or []

    run = 0
    best_run = 0
    best_end: Optional[str] = None
    for ts, r in zip(times, rhs):
        if r is not None and r >= rh_pct:
            run += 1
            if run > best_run:
                best_run = run
                best_end = ts
        else:
            run = 0
    if best_run < hours_needed:
        return {
            "triggered": False, "risk_level": "low", "trigger_date": None,
            "message": f"RH above {rh_pct}% never sustained for {hours_needed}h (max {best_run}h).",
            "detail": {"max_run_hours": best_run},
        }
    return {
        "triggered": True,
        "risk_level": _risk_band(50 + (best_run - hours_needed) * 3),
        "trigger_date": best_end.split("T", 1)[0] if best_end else None,
        "message": f"Humidity >= {rh_pct}% held for {best_run} consecutive hours.",
        "detail": {"max_run_hours": best_run, "end": best_end},
    }


_EVALUATORS = {
    "late_blight": evaluate_late_blight,
    "apple_scab": evaluate_apple_scab,
    "heat_stress": evaluate_heat_stress,
    "drought": evaluate_drought,
    "custom": evaluate_custom,
}


async def evaluate_rule(
    rule_type: str,
    lat: float,
    lon: float,
    thresholds: Optional[dict] = None,
) -> dict[str, Any]:
    evaluator = _EVALUATORS.get(rule_type)
    if evaluator is None:
        raise ValueError(f"Unknown rule_type: {rule_type}")
    forecast = await fetch_forecast_hourly(lat, lon)
    return evaluator(forecast, thresholds or {})


def available_rule_types() -> list[str]:
    return list(_EVALUATORS.keys())
