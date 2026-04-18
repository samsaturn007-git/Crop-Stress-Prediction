"""
Core stress fusion engine.
Combines visual, weather, forecast, and soil signals into a unified risk assessment.
"""

from __future__ import annotations

import logging
from typing import Optional

from models.schemas import (
    ContributingFactor,
    FusionResult,
    ImageAnalysisResult,
    SatelliteData,
    SoilData,
    WeatherData,
)
from data.recommendations import get_recommendations

logger = logging.getLogger(__name__)

# Default component weights
_W_VISUAL = 0.35
_W_WEATHER_CURRENT = 0.22
_W_FORECAST = 0.18
_W_SOIL = 0.10
_W_SATELLITE = 0.15


class FusionEngine:
    """Deterministic multi-source stress fusion."""

    def compute(
        self,
        visual: Optional[ImageAnalysisResult],
        weather: Optional[WeatherData],
        soil: Optional[SoilData],
        crop_name: str = "Unknown",
        growth_stage_bbch: Optional[int] = None,
        satellite: Optional[SatelliteData] = None,
    ) -> FusionResult:
        """
        Fuse available data sources into a single risk assessment.

        Missing components have their weight redistributed proportionally.
        If ``growth_stage_bbch`` is supplied, the visual component is lifted when the
        crop sits in its most vulnerable flowering/fruiting window (BBCH 60–79).
        """
        # ---- Determine available components and redistribute weights ----
        components: dict[str, tuple[float, float]] = {}  # name -> (severity, base_weight)

        if visual is not None:
            # Blend severity into the visual component: high severity lifts the
            # visual score even when classification confidence is moderate.
            base_visual = visual.visual_stress_score
            if visual.severity_percent is not None and visual.severity_percent > 0:
                # Map severity% to a 0-100 pressure term; 30% severity ≈ full pressure.
                sev_pressure = min(100.0, visual.severity_percent * 3.3)
                blended = 0.65 * base_visual + 0.35 * sev_pressure
            else:
                blended = base_visual
            # Stage-aware risk lift: flowering/fruiting phase is most vulnerable to
            # fungal disease.
            if (
                growth_stage_bbch is not None
                and 60 <= growth_stage_bbch <= 79
                and visual.disease_flag
                and visual.stress_category in {"Fungal Disease", "Blight", "Bacterial Disease"}
            ):
                blended = min(100.0, blended * 1.2)
            components["Visual Analysis"] = (blended, _W_VISUAL)
        if weather is not None:
            components["Current Weather"] = (weather.severity_score, _W_WEATHER_CURRENT)
            forecast_severity = self._forecast_severity(weather)
            components["Weather Forecast"] = (forecast_severity, _W_FORECAST)
        if soil is not None:
            components["Soil Conditions"] = (soil.vulnerability_score, _W_SOIL)
        if satellite is not None:
            components["Satellite NDVI"] = (satellite.stress_score, _W_SATELLITE)

        if not components:
            return FusionResult(
                risk_score=0.0,
                risk_band="Low",
                primary_cause="No data available",
                secondary_cause=None,
                explanation="No data sources were available for analysis.",
                recommendations=get_recommendations("Mixed Stress"),
                contributing_factors=[],
            )

        # Redistribute weights
        total_weight = sum(w for _, w in components.values())
        weighted_factors: list[tuple[str, float, float]] = []  # name, severity, normalized_weight
        for name, (severity, base_w) in components.items():
            norm_w = base_w / total_weight
            weighted_factors.append((name, severity, norm_w))

        # ---- Compute overall risk score ----
        risk_score = round(
            sum(sev * w for _, sev, w in weighted_factors), 1
        )
        risk_score = max(0.0, min(100.0, risk_score))

        # ---- Risk band ----
        risk_band = self._risk_band(risk_score)

        # ---- Primary / secondary cause ----
        sorted_factors = sorted(weighted_factors, key=lambda x: x[1] * x[2], reverse=True)
        primary_cause = sorted_factors[0][0]
        secondary_cause = sorted_factors[1][0] if len(sorted_factors) > 1 else None

        # ---- Explanation ----
        explanation = self._build_explanation(
            risk_score, risk_band, primary_cause, secondary_cause,
            visual, weather, soil, crop_name,
        )

        # ---- Recommendations ----
        stress_cat = visual.stress_category if visual else "Mixed Stress"
        recs = get_recommendations(
            stress_cat,
            weather_data=weather,
            soil_data=soil,
            severity_percent=visual.severity_percent if visual else None,
            disease_label=visual.top_prediction if visual else None,
        )

        # ---- Contributing factors ----
        contributing: list[ContributingFactor] = []
        for name, severity, norm_w in weighted_factors:
            desc = self._factor_description(name, severity, visual, weather, soil, satellite)
            contributing.append(ContributingFactor(
                factor=name,
                score=round(severity, 1),
                weight=round(norm_w, 3),
                description=desc,
            ))

        return FusionResult(
            risk_score=risk_score,
            risk_band=risk_band,
            primary_cause=primary_cause,
            secondary_cause=secondary_cause,
            explanation=explanation,
            recommendations=recs,
            contributing_factors=contributing,
        )

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _risk_band(score: float) -> str:
        if score < 25:
            return "Low"
        elif score < 50:
            return "Moderate"
        elif score < 75:
            return "High"
        return "Severe"

    @staticmethod
    def _forecast_severity(weather: WeatherData) -> float:
        """Derive a 0-100 forecast severity from daily data."""
        if not weather.daily_forecast:
            return 0.0

        score = 0.0
        days = weather.daily_forecast

        # Sustained high temps
        hot_days = sum(1 for d in days if d.temp_max > 35)
        score += hot_days * 8

        # Heavy rain days
        heavy_rain_days = sum(1 for d in days if d.precipitation_sum > 20)
        score += heavy_rain_days * 10

        # Drought signal: no rain in forecast
        dry_days = sum(1 for d in days if d.precipitation_sum < 1)
        if dry_days >= 5:
            score += 20

        # Frost risk
        frost_days = sum(1 for d in days if d.temp_min < 0)
        score += frost_days * 10

        return min(100.0, score)

    @staticmethod
    def _build_explanation(
        risk_score: float,
        risk_band: str,
        primary_cause: str,
        secondary_cause: Optional[str],
        visual: Optional[ImageAnalysisResult],
        weather: Optional[WeatherData],
        soil: Optional[SoilData],
        crop_name: str,
    ) -> str:
        parts: list[str] = []

        parts.append(
            f"Overall risk for {crop_name} is {risk_band} ({risk_score:.0f}/100), "
            f"primarily driven by {primary_cause}."
        )

        if visual is not None:
            if visual.disease_flag:
                parts.append(
                    f"Visual analysis detected {visual.stress_category} "
                    f"(confidence {visual.top_confidence * 100:.0f}%)."
                )
            else:
                parts.append(
                    f"Visual analysis indicates the plant appears healthy "
                    f"(confidence {visual.top_confidence * 100:.0f}%)."
                )

        if weather is not None:
            parts.append(
                f"Current conditions: {weather.current.temperature:.1f}\u00b0C, "
                f"{weather.current.humidity:.0f}% humidity."
            )
            if weather.heat_risk > 40:
                parts.append("Elevated heat risk detected.")
            if weather.drought_risk > 40:
                parts.append("Drought conditions are a concern.")
            if weather.waterlogging_risk > 40:
                parts.append("Excess moisture may cause waterlogging.")

        if soil is not None:
            if soil.vulnerability_score > 50:
                parts.append(
                    f"Soil conditions are suboptimal (vulnerability {soil.vulnerability_score:.0f}/100)."
                )

        if secondary_cause:
            parts.append(f"Secondary concern: {secondary_cause}.")

        return " ".join(parts)

    @staticmethod
    def _factor_description(
        factor_name: str,
        severity: float,
        visual: Optional[ImageAnalysisResult],
        weather: Optional[WeatherData],
        soil: Optional[SoilData],
        satellite: Optional[SatelliteData] = None,
    ) -> str:
        if factor_name == "Visual Analysis" and visual:
            if visual.disease_flag:
                return f"{visual.stress_category} detected with {visual.top_confidence * 100:.0f}% confidence."
            return f"Plant appears healthy (health score {visual.health_score:.0f}/100)."

        if factor_name == "Current Weather" and weather:
            return (
                f"Temperature {weather.current.temperature:.1f}\u00b0C, "
                f"humidity {weather.current.humidity:.0f}%, "
                f"precipitation {weather.current.precipitation:.1f}mm."
            )

        if factor_name == "Weather Forecast" and weather:
            days = len(weather.daily_forecast)
            return f"{days}-day forecast severity: {severity:.0f}/100."

        if factor_name == "Soil Conditions" and soil:
            return (
                f"Soil vulnerability {soil.vulnerability_score:.0f}/100, "
                f"texture: {soil.texture_class}, "
                f"pH: {soil.ph if soil.ph is not None else 'N/A'}."
            )

        if factor_name == "Satellite NDVI" and satellite:
            delta_pct = None
            if satellite.baseline_ndvi:
                delta_pct = round(
                    (satellite.baseline_ndvi - satellite.mean_ndvi) / satellite.baseline_ndvi * 100, 1
                )
            return (
                f"NDVI {satellite.mean_ndvi:.2f} vs baseline {satellite.baseline_ndvi:.2f}"
                + (f" ({delta_pct}% below)" if delta_pct and delta_pct > 0 else "")
                + (f", cloud cover {satellite.cloud_cover:.0f}%" if satellite.cloud_cover is not None else "")
            )

        return f"Severity score: {severity:.0f}/100."


# Singleton instance
fusion_engine = FusionEngine()
