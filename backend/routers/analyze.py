import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile, HTTPException

logger = logging.getLogger(__name__)

from auth import AuthUser, get_current_user, get_optional_user
from config import settings
from middleware.rate_limit_deps import analyze_rate_limit
from database import _rest_url, get_client, _storage_url
from models.schemas import AnalysisResult, ImageAnalysisResult
from services.ml_service import ml_service
from services.plant_validator import validate_is_plant
from services.weather_service import weather_service
from services.soil_service import soil_service
from services.fusion_engine import fusion_engine
from services.history_service import history_service
from services.severity_service import estimate_severity
from services.gradcam_service import generate as generate_gradcam, save_jpeg_bytes
from services.phenology_service import phenology_service
from services.field_service import field_service
from services.cycle_service import cycle_service
from services.treatment_service import treatment_service
from services.stress_forecast_service import StressForecast, stress_forecast_service
from services.cache import get_cache
from services import forecast_service, spray_timing_service

STRESS_FORECAST_CACHE_TTL = 3 * 3600  # 3h per phase-2 spec


def _stress_cache_key(lat: float, lon: float, lead_hours: int) -> str:
    return f"stress_forecast:{round(lat, 3)}:{round(lon, 3)}:{lead_hours}"


async def _get_stress_forecast(
    lat: float, lon: float, lead_hours: int = 48
) -> Optional[StressForecast]:
    """Return a cached-or-fresh StressForecast, persisting new ones."""
    if not stress_forecast_service.is_ready():
        return None
    cache = get_cache()
    key = _stress_cache_key(lat, lon, lead_hours)
    cached = await cache.get(key)
    if cached:
        try:
            return StressForecast.model_validate(cached)
        except Exception:
            await cache.delete(key)
    try:
        forecast = await stress_forecast_service.forecast(lat, lon, lead_hours=lead_hours)
    except Exception as exc:
        import logging as _log
        _log.getLogger(__name__).warning("stress forecast failed: %s", exc)
        return None
    if forecast is None:
        return None
    await cache.set(key, forecast.model_dump(mode="json"), STRESS_FORECAST_CACHE_TTL)
    try:
        await history_service.save_stress_forecast(lat, lon, forecast)
    except Exception as exc:
        import logging as _log
        _log.getLogger(__name__).warning("stress forecast persist failed: %s", exc)
    return forecast

router = APIRouter()


async def _upload_to_storage(
    file_bytes: bytes,
    filename: str,
    content_type: str,
    user_id: Optional[str] = None,
) -> str:
    """Upload image to Supabase Storage and return the public URL path."""
    key = f"{user_id}/{filename}" if user_id else filename
    client = get_client()
    resp = await client.post(
        _storage_url(f"/object/crop-images/{key}"),
        content=file_bytes,
        headers={
            "Content-Type": content_type or "image/jpeg",
            "Prefer": "",  # override default Prefer header
        },
    )
    if resp.status_code not in (200, 201):
        raise Exception(f"Storage upload failed: {resp.status_code} {resp.text}")

    return f"{settings.supabase_url}/storage/v1/object/public/crop-images/{key}"


async def _try_upload_heatmap(
    jpeg_bytes: bytes,
    filename: str,
    user_id: Optional[str] = None,
) -> Optional[str]:
    try:
        return await _upload_to_storage(jpeg_bytes, filename, "image/jpeg", user_id=user_id)
    except Exception:
        local = settings.heatmaps_dir / filename
        try:
            with open(local, "wb") as f:
                f.write(jpeg_bytes)
            return f"/heatmaps/{filename}"
        except Exception:
            return None


@router.post("/image", response_model=ImageAnalysisResult, dependencies=[Depends(analyze_rate_limit)])
async def analyze_image(
    image: UploadFile = File(...),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    contents = await image.read()
    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image must be under 10MB")

    # Save image locally for ML inference
    ext = image.filename.split(".")[-1] if image.filename else "jpg"
    image_id = str(uuid.uuid4())
    local_path = settings.uploads_dir / f"{image_id}.{ext}"
    with open(local_path, "wb") as f:
        f.write(contents)

    validation = validate_is_plant(local_path)
    if not validation.is_plant:
        try:
            local_path.unlink()
        except Exception:
            pass
        raise HTTPException(
            status_code=422,
            detail=validation.reason
            or "Image does not appear to contain a crop or plant.",
        )

    try:
        if not ml_service.is_loaded:
            ml_service.load()
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, ml_service.classify, local_path)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Model inference failed: {str(e)}")


@router.post("/full", response_model=AnalysisResult, dependencies=[Depends(analyze_rate_limit)])
async def analyze_full(
    image: UploadFile = File(...),
    crop_name: str = Form("Generic"),
    latitude: float = Form(...),
    longitude: float = Form(...),
    captured_at: Optional[str] = Form(None),
    field_id: Optional[str] = Form(None),
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    captured_dt: Optional[datetime] = None
    if captured_at:
        try:
            captured_dt = datetime.fromisoformat(captured_at.replace("Z", "+00:00"))
            if captured_dt.tzinfo is None:
                captured_dt = captured_dt.replace(tzinfo=timezone.utc)
        except ValueError:
            captured_dt = None
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    contents = await image.read()
    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image must be under 10MB")

    # Auto-suggest field from EXIF location if not explicitly set.
    if field_id is None and user is not None:
        try:
            field_id = await field_service.find_field_at(user.id, latitude, longitude)
        except Exception:
            field_id = None

    # Save image locally for ML inference
    ext = image.filename.split(".")[-1] if image.filename else "jpg"
    analysis_id = str(uuid.uuid4())
    local_path = settings.uploads_dir / f"{analysis_id}.{ext}"
    with open(local_path, "wb") as f:
        f.write(contents)

    validation = validate_is_plant(local_path)
    if not validation.is_plant:
        try:
            local_path.unlink()
        except Exception:
            pass
        raise HTTPException(
            status_code=422,
            detail=validation.reason
            or "Image does not appear to contain a crop or plant.",
        )

    loop = asyncio.get_event_loop()

    async def run_ml():
        if not ml_service.is_loaded:
            ml_service.load()
        return await loop.run_in_executor(
            None, ml_service.classify, local_path, crop_name
        )

    storage_filename = f"{analysis_id}.{ext}"
    user_id = user.id if user else None

    results = await asyncio.gather(
        run_ml(),
        weather_service.fetch(latitude, longitude, captured_at=captured_dt),
        soil_service.fetch(latitude, longitude),
        _upload_to_storage(contents, storage_filename, image.content_type, user_id=user_id),
        _get_stress_forecast(latitude, longitude, lead_hours=48),
        return_exceptions=True,
    )

    visual_result = results[0] if not isinstance(results[0], Exception) else None
    weather_result = results[1] if not isinstance(results[1], Exception) else None
    soil_result = results[2] if not isinstance(results[2], Exception) else None
    storage_url = results[3] if not isinstance(results[3], Exception) else None
    stress_forecast_result = results[4] if not isinstance(results[4], Exception) else None

    if visual_result is None and weather_result is None and soil_result is None:
        raise HTTPException(
            status_code=500,
            detail="All data sources failed. Please try again.",
        )

    image_url = storage_url if storage_url else f"/uploads/{analysis_id}.{ext}"

    warnings = []
    if isinstance(results[0], Exception):
        warnings.append(f"Image analysis unavailable: {results[0]}")
    if isinstance(results[1], Exception):
        warnings.append(f"Weather data unavailable: {results[1]}")
    if isinstance(results[2], Exception):
        warnings.append(f"Soil data unavailable: {results[2]}")
    if isinstance(results[3], Exception):
        warnings.append(f"Image storage upload failed (using local): {results[3]}")

    # Severity + Grad-CAM (visual explainability) — best effort, ignore failures.
    heatmap_url: Optional[str] = None
    if visual_result is not None:
        try:
            sev = await loop.run_in_executor(
                None, estimate_severity, local_path, visual_result.stress_category
            )
            visual_result.severity_percent = sev
        except Exception as exc:
            warnings.append(f"Severity estimation failed: {exc}")

        try:
            data_url = await loop.run_in_executor(
                None, generate_gradcam, local_path, ml_service._pipeline
            )
            if data_url:
                visual_result.heatmap_base64 = data_url
                jpeg_bytes = save_jpeg_bytes(data_url)
                if jpeg_bytes:
                    heatmap_url = await _try_upload_heatmap(
                        jpeg_bytes, f"{analysis_id}_cam.jpg", user_id=user_id
                    )
        except Exception as exc:
            warnings.append(f"Heatmap generation failed: {exc}")

    # Resolve active crop cycle + BBCH growth stage for the field (if any).
    crop_cycle_id: Optional[str] = None
    growth_stage_bbch: Optional[int] = None
    if field_id:
        try:
            cycle = await cycle_service.active_cycle_for_field(field_id)
            if cycle:
                crop_cycle_id = cycle["id"]
                growth_stage_bbch = phenology_service.estimate_bbch_from_cycle(
                    cycle["crop_name"], cycle["planted_at"], datetime.now(timezone.utc)
                )
                # Let the fusion engine use stage-aware multipliers.
        except Exception as exc:
            warnings.append(f"Crop cycle lookup failed: {exc}")

    # Resolve latest NDVI for field (if available), build SatelliteData.
    satellite_data = None
    if field_id:
        try:
            from services import satellite_service as _sat
            from models.schemas import SatelliteData as _SatelliteData
            client = get_client()
            ndvi_resp = await client.get(
                _rest_url("field_ndvi_history"),
                params={"field_id": f"eq.{field_id}", "order": "captured_at.desc", "limit": "1"},
            )
            if ndvi_resp.status_code == 200 and ndvi_resp.json():
                entry = ndvi_resp.json()[0]
                baseline = _sat.expected_ndvi_for(crop_name, growth_stage_bbch)
                mean_ndvi = float(entry.get("mean_ndvi") or 0)
                stress = max(0.0, (baseline - mean_ndvi) / max(baseline, 0.1) * 100.0)
                satellite_data = _SatelliteData(
                    mean_ndvi=mean_ndvi,
                    baseline_ndvi=baseline,
                    zscore=entry.get("zscore"),
                    cloud_cover=entry.get("cloud_cover"),
                    captured_at=entry.get("captured_at"),
                    stress_score=min(100.0, stress),
                )
        except Exception as exc:
            warnings.append(f"NDVI lookup failed: {exc}")

    fusion_result = fusion_engine.compute(
        visual=visual_result,
        weather=weather_result,
        soil=soil_result,
        crop_name=crop_name,
        growth_stage_bbch=growth_stage_bbch,
        satellite=satellite_data,
    )

    analysis = AnalysisResult(
        id=analysis_id,
        created_at=datetime.now(timezone.utc).isoformat(),
        image_path=image_url,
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
        severity_percent=visual_result.severity_percent if visual_result else None,
        heatmap_url=heatmap_url,
        field_id=field_id,
        crop_cycle_id=crop_cycle_id,
        growth_stage_bbch=growth_stage_bbch,
        stress_forecast=stress_forecast_result,
    )

    try:
        await history_service.save(
            analysis,
            user_id=user_id,
            field_id=field_id,
            crop_cycle_id=crop_cycle_id,
            growth_stage_bbch=growth_stage_bbch,
        )
        analysis.persisted = True
    except Exception as exc:
        logger.error(
            "History save failed for analysis %s (user_id=%s): %s",
            analysis.id,
            user_id,
            exc,
            exc_info=True,
        )
        warnings.append(f"History save failed: {exc}")
        analysis.warnings = warnings
        analysis.persisted = False

    if user_id:
        try:
            from services.webhooks import fire_event as _fire
            await _fire(
                "analysis.created",
                {
                    "id": analysis.id,
                    "field_id": field_id,
                    "crop_name": analysis.crop_name,
                    "risk_score": analysis.risk_score,
                    "risk_band": analysis.risk_band,
                    "top_prediction": visual_result.top_prediction if visual_result else None,
                    "severity_pct": analysis.severity_percent,
                },
                user_id=user_id,
            )
            if analysis.risk_band in {"High", "Severe"}:
                await _fire(
                    "analysis.high_risk",
                    {
                        "id": analysis.id,
                        "risk_score": analysis.risk_score,
                        "risk_band": analysis.risk_band,
                        "field_id": field_id,
                    },
                    user_id=user_id,
                )
        except Exception:
            pass

    # Auto-enqueue SAM segmentation upgrade (when enabled).
    if settings.sam_enabled and visual_result and visual_result.disease_flag:
        try:
            from services.job_queue import job_queue as _jq
            await _jq.enqueue("segment_analysis", {"analysis_id": analysis_id})
        except Exception:
            pass

    return analysis


# ------------------------------------------------------------------
# Stress forecast endpoint (Phase 2) — lead-time abiotic-stress probabilities.
# ------------------------------------------------------------------


@router.get("/forecast/stress", response_model=StressForecast)
async def get_stress_forecast(
    lat: float,
    lon: float,
    lead_hours: int = 48,
):
    """Calibrated abiotic-stress (heat/water/waterlog) probabilities for a point.

    Cached for 3 hours and persisted for later backtesting. Returns 503 when
    the model artifact is not yet trained (Phase 1 train_forecast.py).
    """
    if lead_hours not in (24, 48):
        raise HTTPException(status_code=400, detail="lead_hours must be 24 or 48")
    if not stress_forecast_service.is_ready():
        raise HTTPException(
            status_code=503,
            detail="Stress forecast model not loaded. Run data/training/train_forecast.py first.",
        )
    forecast = await _get_stress_forecast(lat, lon, lead_hours=lead_hours)
    if forecast is None:
        raise HTTPException(status_code=502, detail="Forecast generation failed")
    return forecast


# ------------------------------------------------------------------
# Disease progression forecast (Wave 4)
# ------------------------------------------------------------------

_FORECAST_TTL = timedelta(hours=6)


async def _load_cached_forecast(analysis_id: str) -> Optional[dict]:
    client = get_client()
    resp = await client.get(
        _rest_url("disease_forecasts"),
        params={"analysis_id": f"eq.{analysis_id}", "limit": "1"},
    )
    if resp.status_code != 200:
        return None
    rows = resp.json()
    if not rows:
        return None
    row = rows[0]
    try:
        generated = datetime.fromisoformat(row["generated_at"].replace("Z", "+00:00"))
        if datetime.now(timezone.utc) - generated < _FORECAST_TTL:
            return row["payload"]
    except Exception:
        pass
    return None


async def _save_forecast(analysis_id: str, payload: dict) -> None:
    client = get_client()
    try:
        await client.post(
            _rest_url("disease_forecasts"),
            json={"analysis_id": analysis_id, "payload": payload},
            headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
        )
    except Exception as exc:
        # Non-fatal — forecast will just regenerate next call.
        import logging
        logging.getLogger(__name__).warning("forecast cache save failed: %s", exc)


async def _build_forecast_payload(analysis: AnalysisResult) -> dict:
    current_severity = analysis.severity_percent or 0.0
    if (current_severity is None or current_severity <= 0) and analysis.visual:
        # If no HSV severity yet but we know it's a disease, seed low.
        if analysis.visual.disease_flag:
            current_severity = 2.0
    if current_severity <= 0:
        current_severity = 1.0
    disease_label = analysis.visual.top_prediction if analysis.visual else None

    baseline = await forecast_service.forecast_progression(
        current_severity=current_severity,
        disease_label=disease_label,
        lat=analysis.latitude,
        lon=analysis.longitude,
    )

    # Treatment options for spray-timing optimizer.
    spray = {"action": "none"}
    try:
        plan = treatment_service.build_plan(
            prediction=disease_label or "",
            area_hectares=None,
            growth_stage_bbch=analysis.growth_stage_bbch,
        )
        candidates = plan.get("conventional", []) + plan.get("organic", [])
        # Default efficacy if missing.
        for c in candidates:
            c.setdefault("efficacy_pct", 65)
            c.setdefault("residual_days", 7)
        if baseline.get("severity_pct") and candidates:
            spray = await spray_timing_service.optimize(
                baseline=baseline,
                treatments=candidates,
                growth_stage_bbch=analysis.growth_stage_bbch,
            )
    except Exception as exc:
        import logging
        logging.getLogger(__name__).warning("spray optimizer failed: %s", exc)

    return {"baseline": baseline, "spray_recommendation": spray}


@router.get("/{analysis_id}/forecast")
async def get_progression_forecast(
    analysis_id: str,
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    """Return cached 7-day progression forecast or generate one."""
    analysis = await history_service.get_by_id(
        analysis_id, user_id=(user.id if user else None)
    )
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")

    cached = await _load_cached_forecast(analysis_id)
    if cached:
        return cached

    payload = await _build_forecast_payload(analysis)
    await _save_forecast(analysis_id, payload)
    return payload


@router.post("/{analysis_id}/forecast/refresh")
async def refresh_progression_forecast(
    analysis_id: str,
    user: AuthUser = Depends(get_current_user),
):
    analysis = await history_service.get_by_id(analysis_id, user_id=user.id)
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    payload = await _build_forecast_payload(analysis)
    await _save_forecast(analysis_id, payload)
    return payload


# ------------------------------------------------------------------
# SAM segmentation endpoints (Wave 4)
# ------------------------------------------------------------------


@router.get("/{analysis_id}/segmentation")
async def get_segmentation(
    analysis_id: str,
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    """Return segmentation masks + lesion stats if ready."""
    client = get_client()
    resp = await client.get(
        _rest_url("analyses"),
        params={
            "id": f"eq.{analysis_id}",
            "limit": "1",
            "select": "id,user_id,segmentation_url,segmentation_status,leaf_count,lesion_count,severity_precise",
        },
    )
    if resp.status_code != 200 or not resp.json():
        raise HTTPException(status_code=404, detail="Analysis not found")
    row = resp.json()[0]
    status = row.get("segmentation_status") or "none"
    payload: dict = {
        "status": status,
        "leaf_count": row.get("leaf_count"),
        "lesion_count": row.get("lesion_count"),
        "severity_precise": row.get("severity_precise"),
    }
    url = row.get("segmentation_url")
    if url and status == "ready":
        try:
            import httpx
            async with httpx.AsyncClient(timeout=10.0) as http:
                r = await http.get(url)
                if r.status_code == 200:
                    payload.update(r.json())
        except Exception:
            pass
    return payload


@router.post("/{analysis_id}/segmentation/trigger")
async def trigger_segmentation(
    analysis_id: str,
    user: AuthUser = Depends(get_current_user),
):
    from services.job_queue import job_queue as _jq
    await _jq.enqueue("segment_analysis", {"analysis_id": analysis_id})
    return {"enqueued": True}
