"""
History CRUD service for persisting and retrieving analysis results.
Uses Supabase REST API (PostgREST) via httpx.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Optional

from database import get_client, _rest_url
from models.schemas import AnalysisResult, HistorySummary
from services.stress_forecast_service import StressForecast

logger = logging.getLogger(__name__)


class HistoryService:
    """Async CRUD operations for analysis history via Supabase."""

    async def save(
        self,
        analysis: AnalysisResult,
        user_id: Optional[str] = None,
        field_id: Optional[str] = None,
        crop_cycle_id: Optional[str] = None,
        growth_stage_bbch: Optional[int] = None,
    ) -> None:
        """Persist a complete AnalysisResult to Supabase."""
        try:
            visual_data = analysis.visual
            weather_data = analysis.weather
            soil_data = analysis.soil

            all_predictions = None
            top_prediction = None
            confidence = None
            stress_category = None

            if visual_data is not None:
                top_prediction = visual_data.top_prediction
                confidence = visual_data.top_confidence
                stress_category = visual_data.stress_category
                all_predictions = [p.model_dump() for p in visual_data.top_5_predictions]

            weather_json = weather_data.model_dump() if weather_data is not None else None
            soil_json = soil_data.model_dump() if soil_data is not None else None
            recs = analysis.recommendations
            factors = [f.model_dump() for f in analysis.contributing_factors]

            row = {
                "id": analysis.id,
                "created_at": analysis.created_at,
                "image_path": analysis.image_path,
                "crop_name": analysis.crop_name,
                "latitude": analysis.latitude,
                "longitude": analysis.longitude,
                "top_prediction": top_prediction,
                "confidence": confidence,
                "stress_category": stress_category,
                "all_predictions": all_predictions,
                "weather_data": weather_json,
                "soil_data": soil_json,
                "risk_score": analysis.risk_score,
                "risk_band": analysis.risk_band,
                "primary_cause": analysis.primary_cause,
                "secondary_cause": analysis.secondary_cause,
                "recommendations": recs,
                "explanation": analysis.explanation,
                "contributing_factors": factors,
                "severity_pct": analysis.severity_percent,
                "heatmap_path": analysis.heatmap_url,
            }
            if user_id is not None:
                row["user_id"] = user_id
            if field_id is not None:
                row["field_id"] = field_id
            if crop_cycle_id is not None:
                row["crop_cycle_id"] = crop_cycle_id
            if growth_stage_bbch is not None:
                row["growth_stage_bbch"] = growth_stage_bbch

            client = get_client()
            resp = await client.post(
                _rest_url("analyses"),
                json=row,
                headers={"Prefer": "resolution=merge-duplicates,return=representation"},
            )
            if resp.status_code >= 400:
                logger.error(
                    "Supabase insert failed for analysis %s: status=%s body=%s",
                    analysis.id,
                    resp.status_code,
                    resp.text,
                )
            resp.raise_for_status()
            logger.info("Saved analysis %s to Supabase.", analysis.id)
        except Exception as exc:
            logger.error("Failed to save analysis %s: %s", analysis.id, exc)
            raise

    async def list_all(
        self,
        limit: int = 50,
        user_id: Optional[str] = None,
        field_id: Optional[str] = None,
    ) -> list[HistorySummary]:
        """Return recent analysis summaries, ordered by creation date descending."""
        try:
            client = get_client()
            params = {
                "select": "id,created_at,crop_name,latitude,longitude,image_path,risk_score,risk_band,top_prediction",
                "order": "created_at.desc",
                "limit": str(limit),
            }
            # Owner rows + legacy public rows (user_id is null).
            if user_id is not None:
                params["or"] = f"(user_id.eq.{user_id},user_id.is.null)"
            if field_id is not None:
                params["field_id"] = f"eq.{field_id}"
            resp = await client.get(_rest_url("analyses"), params=params)
            resp.raise_for_status()
            rows = resp.json()

            return [
                HistorySummary(
                    id=row["id"],
                    created_at=row["created_at"],
                    crop_name=row["crop_name"],
                    latitude=row["latitude"],
                    longitude=row["longitude"],
                    image_path=row["image_path"],
                    risk_score=row["risk_score"],
                    risk_band=row["risk_band"],
                    top_prediction=row.get("top_prediction"),
                )
                for row in rows
            ]
        except Exception as exc:
            logger.error("Failed to list analyses: %s", exc)
            return []

    async def get_by_id(
        self,
        analysis_id: str,
        user_id: Optional[str] = None,
    ) -> Optional[AnalysisResult]:
        """Retrieve a full AnalysisResult by its ID."""
        try:
            client = get_client()
            params = {
                "id": f"eq.{analysis_id}",
                "limit": "1",
            }
            if user_id is not None:
                params["or"] = f"(user_id.eq.{user_id},user_id.is.null)"
            resp = await client.get(_rest_url("analyses"), params=params)
            resp.raise_for_status()
            rows = resp.json()

            if not rows:
                return None

            row = rows[0]

            # Reconstruct visual
            from models.schemas import ImageAnalysisResult, Prediction

            visual = None
            if row.get("top_prediction") is not None:
                preds_raw = row.get("all_predictions") or []
                predictions = [Prediction(**p) for p in preds_raw]
                visual = ImageAnalysisResult(
                    top_prediction=row["top_prediction"],
                    top_confidence=row.get("confidence") or 0.0,
                    top_5_predictions=predictions,
                    stress_category=row.get("stress_category") or "Unknown",
                    health_score=100.0 - (row.get("risk_score") or 0.0),
                    visual_stress_score=row.get("risk_score") or 0.0,
                    disease_flag=(row.get("stress_category") or "") != "Healthy",
                    explanation=row.get("explanation") or "",
                    severity_percent=row.get("severity_pct"),
                )

            # Reconstruct weather
            from models.schemas import WeatherData

            weather = None
            if row.get("weather_data"):
                weather = WeatherData.model_validate(row["weather_data"])

            # Reconstruct soil
            from models.schemas import SoilData

            soil = None
            if row.get("soil_data"):
                soil = SoilData.model_validate(row["soil_data"])

            # Recommendations and contributing factors
            recs = row.get("recommendations") or []
            from models.schemas import ContributingFactor

            factors_raw = row.get("contributing_factors") or []
            factors = [ContributingFactor(**f) for f in factors_raw]

            return AnalysisResult(
                id=row["id"],
                created_at=row["created_at"],
                image_path=row.get("image_path") or "",
                crop_name=row.get("crop_name") or "Unknown",
                latitude=row.get("latitude") or 0.0,
                longitude=row.get("longitude") or 0.0,
                visual=visual,
                weather=weather,
                soil=soil,
                risk_score=row.get("risk_score") or 0.0,
                risk_band=row.get("risk_band") or "Low",
                primary_cause=row.get("primary_cause") or "Unknown",
                secondary_cause=row.get("secondary_cause"),
                explanation=row.get("explanation") or "",
                recommendations=recs,
                contributing_factors=factors,
                severity_percent=row.get("severity_pct"),
                heatmap_url=row.get("heatmap_path"),
                field_id=row.get("field_id"),
                crop_cycle_id=row.get("crop_cycle_id"),
                growth_stage_bbch=row.get("growth_stage_bbch"),
            )
        except Exception as exc:
            logger.error("Failed to get analysis %s: %s", analysis_id, exc)
            return None

    async def save_stress_forecast(
        self,
        lat: float,
        lon: float,
        forecast: StressForecast,
    ) -> None:
        """Persist a stress forecast to Supabase for later backtesting."""
        try:
            row = {
                "latitude": lat,
                "longitude": lon,
                "lead_hours": forecast.lead_hours,
                "heat_prob": forecast.heat_prob,
                "water_prob": forecast.water_prob,
                "waterlog_prob": forecast.waterlog_prob,
                "confidence": forecast.confidence,
                "top_drivers": [d.model_dump() for d in forecast.top_drivers],
                "model_version": forecast.model_version,
                "generated_at": forecast.generated_at.isoformat(),
            }
            client = get_client()
            resp = await client.post(
                _rest_url("stress_forecasts"),
                json=row,
                headers={"Prefer": "return=minimal"},
            )
            if resp.status_code >= 400:
                logger.warning(
                    "stress_forecasts insert failed: status=%s body=%s",
                    resp.status_code,
                    resp.text[:200],
                )
        except Exception as exc:
            logger.warning("save_stress_forecast error: %s", exc)

    async def list_tracked_locations(
        self,
        since_days: int = 14,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        """Return distinct (lat, lon) pairs seen in recent analyses.

        Used by the forecast poller to know which locations to re-score.
        Rounded to 3 decimal places (~100m) to merge near-duplicates.
        """
        try:
            client = get_client()
            resp = await client.get(
                _rest_url("analyses"),
                params={
                    "select": "latitude,longitude,user_id,field_id",
                    "order": "created_at.desc",
                    "limit": str(limit),
                },
            )
            if resp.status_code != 200:
                return []
            seen: set[tuple[float, float]] = set()
            out: list[dict[str, Any]] = []
            for row in resp.json():
                lat = row.get("latitude")
                lon = row.get("longitude")
                if lat is None or lon is None:
                    continue
                key = (round(float(lat), 3), round(float(lon), 3))
                if key in seen:
                    continue
                seen.add(key)
                out.append({
                    "lat": float(lat),
                    "lon": float(lon),
                    "user_id": row.get("user_id"),
                    "field_id": row.get("field_id"),
                })
            return out
        except Exception as exc:
            logger.warning("list_tracked_locations failed: %s", exc)
            return []

    async def delete(self, analysis_id: str, user_id: Optional[str] = None) -> bool:
        """Delete an analysis by ID. Returns True if a row was deleted."""
        try:
            client = get_client()
            params = {"id": f"eq.{analysis_id}"}
            if user_id is not None:
                params["user_id"] = f"eq.{user_id}"
            resp = await client.delete(
                _rest_url("analyses"),
                params=params,
                headers={"Prefer": "return=representation"},
            )
            resp.raise_for_status()
            return len(resp.json()) > 0
        except Exception as exc:
            logger.error("Failed to delete analysis %s: %s", analysis_id, exc)
            return False


# Singleton instance
history_service = HistoryService()
