import asyncio
import uuid
from datetime import datetime, timezone
from functools import partial

from fastapi import APIRouter, File, Form, UploadFile, HTTPException

from config import settings
from models.schemas import AnalysisResult, ImageAnalysisResult
from services.ml_service import ml_service
from services.weather_service import weather_service
from services.soil_service import soil_service
from services.fusion_engine import fusion_engine
from services.history_service import history_service

router = APIRouter()


@router.post("/image", response_model=ImageAnalysisResult)
async def analyze_image(image: UploadFile = File(...)):
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    contents = await image.read()
    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image must be under 10MB")

    # Save image
    ext = image.filename.split(".")[-1] if image.filename else "jpg"
    image_id = str(uuid.uuid4())
    image_path = settings.uploads_dir / f"{image_id}.{ext}"
    with open(image_path, "wb") as f:
        f.write(contents)

    # Run inference (sync call in thread pool)
    try:
        if not ml_service.is_loaded:
            ml_service.load()
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, ml_service.classify, image_path)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Model inference failed: {str(e)}")


@router.post("/full", response_model=AnalysisResult)
async def analyze_full(
    image: UploadFile = File(...),
    crop_name: str = Form("Generic"),
    latitude: float = Form(...),
    longitude: float = Form(...),
):
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    contents = await image.read()
    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image must be under 10MB")

    # Save image
    ext = image.filename.split(".")[-1] if image.filename else "jpg"
    analysis_id = str(uuid.uuid4())
    image_path = settings.uploads_dir / f"{analysis_id}.{ext}"
    with open(image_path, "wb") as f:
        f.write(contents)

    # Run all three data sources concurrently
    loop = asyncio.get_event_loop()

    async def run_ml():
        if not ml_service.is_loaded:
            ml_service.load()
        return await loop.run_in_executor(None, ml_service.classify, image_path)

    results = await asyncio.gather(
        run_ml(), weather_service.fetch(latitude, longitude), soil_service.fetch(latitude, longitude),
        return_exceptions=True,
    )

    visual_result = results[0] if not isinstance(results[0], Exception) else None
    weather_result = results[1] if not isinstance(results[1], Exception) else None
    soil_result = results[2] if not isinstance(results[2], Exception) else None

    if visual_result is None and weather_result is None and soil_result is None:
        raise HTTPException(
            status_code=500,
            detail="All data sources failed. Please try again.",
        )

    # Log any failures
    warnings = []
    if isinstance(results[0], Exception):
        warnings.append(f"Image analysis unavailable: {results[0]}")
    if isinstance(results[1], Exception):
        warnings.append(f"Weather data unavailable: {results[1]}")
    if isinstance(results[2], Exception):
        warnings.append(f"Soil data unavailable: {results[2]}")

    # Run fusion engine
    fusion_result = fusion_engine.compute(
        visual=visual_result,
        weather=weather_result,
        soil=soil_result,
        crop_name=crop_name,
    )

    # Build full result
    analysis = AnalysisResult(
        id=analysis_id,
        created_at=datetime.now(timezone.utc).isoformat(),
        image_path=f"/uploads/{analysis_id}.{ext}",
        crop_name=crop_name,
        latitude=latitude,
        longitude=longitude,
        visual=visual_result,
        weather=weather_result,
        soil=soil_result,
        risk_score=fusion_result.risk_score,
        risk_band=fusion_result.risk_band,
        primary_cause=fusion_result.primary_cause,
        secondary_cause=fusion_result.secondary_cause,
        explanation=fusion_result.explanation,
        recommendations=fusion_result.recommendations,
        contributing_factors=fusion_result.contributing_factors,
        warnings=warnings,
    )

    # Save to history
    await history_service.save(analysis)

    return analysis
