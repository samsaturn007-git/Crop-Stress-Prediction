from fastapi import APIRouter, Query, HTTPException
from services.weather_service import weather_service
from services.soil_service import soil_service

router = APIRouter()


@router.get("/environment")
async def get_environment(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
):
    weather = None
    soil = None
    errors = []

    try:
        weather = await weather_service.fetch(lat, lon)
    except Exception as e:
        errors.append(f"Weather fetch failed: {str(e)}")

    try:
        soil = await soil_service.fetch(lat, lon)
    except Exception as e:
        errors.append(f"Soil fetch failed: {str(e)}")

    if weather is None and soil is None:
        raise HTTPException(status_code=502, detail="All environmental data sources failed")

    return {
        "weather": weather,
        "soil": soil,
        "errors": errors if errors else None,
    }
