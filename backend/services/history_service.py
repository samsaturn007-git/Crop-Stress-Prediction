"""
History CRUD service for persisting and retrieving analysis results.
Uses aiosqlite to interact with the SQLite database.
"""

from __future__ import annotations

import json
import logging
from typing import Optional

import aiosqlite

from models.schemas import AnalysisResult, HistorySummary
from config import settings

logger = logging.getLogger(__name__)

DB_PATH = str(settings.database_path)


class HistoryService:
    """Async CRUD operations for analysis history."""

    async def save(self, analysis: AnalysisResult) -> None:
        """Persist a complete AnalysisResult to the database."""
        try:
            async with aiosqlite.connect(DB_PATH) as db:
                # Serialize complex sub-objects as JSON strings
                visual_data = analysis.visual
                weather_data = analysis.weather
                soil_data = analysis.soil

                all_predictions_json = None
                top_prediction = None
                confidence = None
                stress_category = None

                if visual_data is not None:
                    top_prediction = visual_data.top_prediction
                    confidence = visual_data.top_confidence
                    stress_category = visual_data.stress_category
                    all_predictions_json = json.dumps(
                        [p.model_dump() for p in visual_data.top_5_predictions]
                    )

                weather_json = (
                    weather_data.model_dump_json() if weather_data is not None else None
                )
                soil_json = (
                    soil_data.model_dump_json() if soil_data is not None else None
                )
                recs_json = json.dumps(analysis.recommendations)
                factors_json = json.dumps(
                    [f.model_dump() for f in analysis.contributing_factors]
                )

                await db.execute(
                    """
                    INSERT OR REPLACE INTO analyses (
                        id, created_at, image_path, crop_name,
                        latitude, longitude,
                        top_prediction, confidence, stress_category, all_predictions,
                        weather_data, soil_data,
                        risk_score, risk_band, primary_cause, secondary_cause,
                        recommendations, explanation, contributing_factors
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        analysis.id,
                        analysis.created_at,
                        analysis.image_path,
                        analysis.crop_name,
                        analysis.latitude,
                        analysis.longitude,
                        top_prediction,
                        confidence,
                        stress_category,
                        all_predictions_json,
                        weather_json,
                        soil_json,
                        analysis.risk_score,
                        analysis.risk_band,
                        analysis.primary_cause,
                        analysis.secondary_cause,
                        recs_json,
                        analysis.explanation,
                        factors_json,
                    ),
                )
                await db.commit()
                logger.info("Saved analysis %s to database.", analysis.id)
        except Exception as exc:
            logger.error("Failed to save analysis %s: %s", analysis.id, exc)
            raise

    async def list_all(self, limit: int = 50) -> list[HistorySummary]:
        """Return recent analysis summaries, ordered by creation date descending."""
        try:
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                cursor = await db.execute(
                    """
                    SELECT id, created_at, crop_name, latitude, longitude,
                           image_path, risk_score, risk_band, top_prediction
                    FROM analyses
                    ORDER BY created_at DESC
                    LIMIT ?
                    """,
                    (limit,),
                )
                rows = await cursor.fetchall()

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
                    top_prediction=row["top_prediction"],
                )
                for row in rows
            ]
        except Exception as exc:
            logger.error("Failed to list analyses: %s", exc)
            return []

    async def get_by_id(self, analysis_id: str) -> Optional[AnalysisResult]:
        """Retrieve a full AnalysisResult by its ID."""
        try:
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                cursor = await db.execute(
                    "SELECT * FROM analyses WHERE id = ?",
                    (analysis_id,),
                )
                row = await cursor.fetchone()

            if row is None:
                return None

            # Reconstruct visual
            from models.schemas import ImageAnalysisResult, Prediction

            visual = None
            if row["top_prediction"] is not None:
                preds_raw = json.loads(row["all_predictions"]) if row["all_predictions"] else []
                predictions = [Prediction(**p) for p in preds_raw]
                # Reconstruct the visual result from stored fields
                visual = ImageAnalysisResult(
                    top_prediction=row["top_prediction"],
                    top_confidence=row["confidence"] or 0.0,
                    top_5_predictions=predictions,
                    stress_category=row["stress_category"] or "Unknown",
                    health_score=100.0 - (row["risk_score"] or 0.0),
                    visual_stress_score=row["risk_score"] or 0.0,
                    disease_flag=(row["stress_category"] or "") != "Healthy",
                    explanation=row["explanation"] or "",
                )

            # Reconstruct weather
            from models.schemas import WeatherData

            weather = None
            if row["weather_data"]:
                weather = WeatherData.model_validate_json(row["weather_data"])

            # Reconstruct soil
            from models.schemas import SoilData

            soil = None
            if row["soil_data"]:
                soil = SoilData.model_validate_json(row["soil_data"])

            # Recommendations and contributing factors
            recs = json.loads(row["recommendations"]) if row["recommendations"] else []
            from models.schemas import ContributingFactor

            factors_raw = json.loads(row["contributing_factors"]) if row["contributing_factors"] else []
            factors = [ContributingFactor(**f) for f in factors_raw]

            return AnalysisResult(
                id=row["id"],
                created_at=row["created_at"],
                image_path=row["image_path"] or "",
                crop_name=row["crop_name"] or "Unknown",
                latitude=row["latitude"] or 0.0,
                longitude=row["longitude"] or 0.0,
                visual=visual,
                weather=weather,
                soil=soil,
                risk_score=row["risk_score"] or 0.0,
                risk_band=row["risk_band"] or "Low",
                primary_cause=row["primary_cause"] or "Unknown",
                secondary_cause=row["secondary_cause"],
                explanation=row["explanation"] or "",
                recommendations=recs,
                contributing_factors=factors,
            )
        except Exception as exc:
            logger.error("Failed to get analysis %s: %s", analysis_id, exc)
            return None

    async def delete(self, analysis_id: str) -> bool:
        """Delete an analysis by ID. Returns True if a row was deleted."""
        try:
            async with aiosqlite.connect(DB_PATH) as db:
                cursor = await db.execute(
                    "DELETE FROM analyses WHERE id = ?", (analysis_id,)
                )
                await db.commit()
                return cursor.rowcount > 0
        except Exception as exc:
            logger.error("Failed to delete analysis %s: %s", analysis_id, exc)
            return False


# Singleton instance
history_service = HistoryService()
