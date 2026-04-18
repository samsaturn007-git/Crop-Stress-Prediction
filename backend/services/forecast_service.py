"""
Disease progression forecast.

Given a current infection severity and a weather forecast, project the
severity trajectory for the next 7 days using a logistic-growth model with
environment-modulated rate constant:

    dI/dt = r(T, RH, wetness) * I * (1 - I/K)

Outputs a daily severity series with a Monte-Carlo 95% CI band. Widens
confidence past day 5 to reflect weather-forecast uncertainty.

Calibrated for: late blight, early blight, powdery mildew. Unknown diseases
fall back to a conservative generic model.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any, Optional

import numpy as np

from services import epidemiology_service

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class DiseaseParams:
    name: str
    base_r: float           # intrinsic rate per day under optimal conditions
    topt_c: float           # optimal temperature (°C)
    t_halfwidth: float      # temperature tolerance half-width (°C)
    rh_threshold: float     # relative humidity threshold (%)
    wetness_boost: float    # multiplier when leaf-wet hours in a day >= 8
    carrying_capacity: float  # K, asymptotic severity % (0-100)


# Published coefficients (Cornell, UC IPM extension bulletins — approximate).
_DISEASE_PARAMS: dict[str, DiseaseParams] = {
    "late_blight": DiseaseParams(
        name="Late Blight",
        base_r=0.55,
        topt_c=18.0,
        t_halfwidth=6.0,
        rh_threshold=90.0,
        wetness_boost=1.6,
        carrying_capacity=85.0,
    ),
    "early_blight": DiseaseParams(
        name="Early Blight",
        base_r=0.32,
        topt_c=26.0,
        t_halfwidth=8.0,
        rh_threshold=80.0,
        wetness_boost=1.35,
        carrying_capacity=70.0,
    ),
    "powdery_mildew": DiseaseParams(
        name="Powdery Mildew",
        base_r=0.38,
        topt_c=22.0,
        t_halfwidth=7.0,
        rh_threshold=70.0,
        wetness_boost=0.9,  # prefers *dry* leaves
        carrying_capacity=75.0,
    ),
    "generic": DiseaseParams(
        name="Generic fungal stress",
        base_r=0.22,
        topt_c=22.0,
        t_halfwidth=10.0,
        rh_threshold=85.0,
        wetness_boost=1.2,
        carrying_capacity=60.0,
    ),
}


_DISEASE_ALIASES = {
    "late_blight": "late_blight",
    "tomato_late_blight": "late_blight",
    "potato_late_blight": "late_blight",
    "tomato___late_blight": "late_blight",
    "potato___late_blight": "late_blight",
    "early_blight": "early_blight",
    "tomato_early_blight": "early_blight",
    "tomato___early_blight": "early_blight",
    "powdery_mildew": "powdery_mildew",
}


def _match_disease(label: Optional[str]) -> DiseaseParams:
    if not label:
        return _DISEASE_PARAMS["generic"]
    key = label.lower().replace(" ", "_").strip()
    if key in _DISEASE_ALIASES:
        return _DISEASE_PARAMS[_DISEASE_ALIASES[key]]
    for alias, target in _DISEASE_ALIASES.items():
        if alias in key:
            return _DISEASE_PARAMS[target]
    if "blight" in key:
        return _DISEASE_PARAMS["late_blight"]
    if "mildew" in key:
        return _DISEASE_PARAMS["powdery_mildew"]
    return _DISEASE_PARAMS["generic"]


def _rate_modifier(
    params: DiseaseParams,
    temp_c: float,
    rh_pct: float,
    wet_hours: float,
) -> float:
    """Combine environment factors into a multiplier on base_r. Returns 0–1.6."""
    # Temperature: Gaussian around topt.
    temp_factor = float(np.exp(-((temp_c - params.topt_c) ** 2) / (2 * params.t_halfwidth ** 2)))

    # Humidity: sigmoid-like; below threshold rate approaches 0, at/above → 1.
    if rh_pct >= params.rh_threshold:
        rh_factor = 1.0
    elif rh_pct >= params.rh_threshold - 15:
        rh_factor = (rh_pct - (params.rh_threshold - 15)) / 15
    else:
        rh_factor = 0.05

    # Leaf wetness boost (or penalty for powdery mildew).
    if wet_hours >= 8:
        wet_factor = params.wetness_boost
    elif wet_hours >= 4:
        wet_factor = 1.0 + (params.wetness_boost - 1.0) * 0.5
    else:
        wet_factor = 1.0

    return max(0.0, temp_factor * rh_factor * wet_factor)


def _group_hourly_by_day(forecast: dict[str, Any]) -> list[dict[str, float]]:
    """Aggregate hourly forecast to per-day mean temp, mean RH, leaf-wet hours."""
    hourly = forecast.get("hourly", {})
    times = hourly.get("time") or []
    temps = hourly.get("temperature_2m") or []
    rhs = hourly.get("relative_humidity_2m") or []
    precip = hourly.get("precipitation") or []
    if not times:
        return []

    by_day: dict[str, dict[str, list]] = {}
    for i, ts in enumerate(times):
        d = ts.split("T", 1)[0]
        by_day.setdefault(d, {"t": [], "rh": [], "wet": []})
        if i < len(temps) and temps[i] is not None:
            by_day[d]["t"].append(temps[i])
        if i < len(rhs) and rhs[i] is not None:
            by_day[d]["rh"].append(rhs[i])
            p = precip[i] if i < len(precip) else 0
            wet = (rhs[i] is not None and rhs[i] >= 95) or (p is not None and p > 0)
            by_day[d]["wet"].append(1 if wet else 0)

    rows: list[dict[str, float]] = []
    for d in sorted(by_day.keys()):
        t = by_day[d]["t"]
        rh = by_day[d]["rh"]
        w = by_day[d]["wet"]
        rows.append({
            "date": d,
            "temp_c": float(np.mean(t)) if t else 22.0,
            "rh_pct": float(np.mean(rh)) if rh else 70.0,
            "wet_hours": float(sum(w)),
        })
    return rows


def _simulate(
    params: DiseaseParams,
    initial_severity: float,
    daily_env: list[dict[str, float]],
    r_noise: float = 0.0,
) -> np.ndarray:
    """Integrate logistic growth with Euler steps (1 day per step)."""
    K = params.carrying_capacity
    I = max(0.1, initial_severity)  # seed value for growth
    out: list[float] = []
    for row in daily_env:
        mod = _rate_modifier(params, row["temp_c"], row["rh_pct"], row["wet_hours"])
        r = params.base_r * mod * (1.0 + r_noise)
        dI = r * I * max(0.0, 1.0 - I / K)
        I = min(100.0, I + dI)
        out.append(I)
    return np.array(out)


async def forecast_progression(
    *,
    current_severity: float,
    disease_label: Optional[str],
    lat: float,
    lon: float,
    days: int = 7,
    mc_samples: int = 200,
) -> dict[str, Any]:
    """Return 7-day severity forecast with CI band.

    Output shape:
        {
          "disease": str,
          "dates": [...], "severity_pct": [...],
          "ci_lower": [...], "ci_upper": [...],
          "peak_day": str, "peak_severity": float,
          "daily_env": [...],
        }
    """
    params = _match_disease(disease_label)
    forecast = await epidemiology_service.fetch_forecast_hourly(lat, lon, days=days)
    env = _group_hourly_by_day(forecast)[:days]
    if not env:
        return {
            "disease": params.name,
            "dates": [],
            "severity_pct": [],
            "ci_lower": [],
            "ci_upper": [],
            "peak_day": None,
            "peak_severity": current_severity,
            "daily_env": [],
        }

    mean = _simulate(params, current_severity, env, r_noise=0.0)

    # Monte Carlo with ±20% rate noise for CI.
    rng = np.random.default_rng(42)
    samples = np.zeros((mc_samples, len(env)))
    for i in range(mc_samples):
        noise = float(rng.normal(0, 0.20))
        samples[i] = _simulate(params, current_severity, env, r_noise=noise)

    lower = np.quantile(samples, 0.025, axis=0)
    upper = np.quantile(samples, 0.975, axis=0)

    # Widen CI past day 5 to reflect weather-forecast uncertainty.
    for d in range(len(env)):
        if d >= 5:
            widen = (d - 4) * 0.10
            lower[d] = max(0.0, lower[d] - widen * mean[d])
            upper[d] = min(100.0, upper[d] + widen * mean[d])

    peak_idx = int(np.argmax(mean))
    return {
        "disease": params.name,
        "dates": [r["date"] for r in env],
        "severity_pct": [round(float(v), 2) for v in mean],
        "ci_lower": [round(float(v), 2) for v in lower],
        "ci_upper": [round(float(v), 2) for v in upper],
        "peak_day": env[peak_idx]["date"],
        "peak_severity": round(float(mean[peak_idx]), 2),
        "daily_env": env,
    }


async def simulate_with_treatment(
    *,
    baseline: dict[str, Any],
    spray_day_index: int,
    efficacy_pct: float,
    residual_days: int,
) -> list[float]:
    """Re-run the projection assuming treatment applied on a given day.

    Reduces severity on spray day by efficacy, and dampens growth rate for
    ``residual_days`` afterwards. Used by the spray-timing optimizer.
    """
    if not baseline.get("severity_pct"):
        return []
    sev = list(baseline["severity_pct"])
    if spray_day_index >= len(sev):
        return sev
    reduction = max(0.0, min(1.0, efficacy_pct / 100.0))
    sev[spray_day_index] = sev[spray_day_index] * (1.0 - reduction)
    # Dampen rate through residual window: set each subsequent day as
    # smoothed toward the reduced value.
    damp = 1.0 - reduction * 0.7
    for i in range(spray_day_index + 1, min(spray_day_index + 1 + residual_days, len(sev))):
        prev = sev[i - 1]
        growth = max(0.0, baseline["severity_pct"][i] - baseline["severity_pct"][i - 1])
        sev[i] = prev + growth * damp
    return [round(float(v), 2) for v in sev]
