from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health_check():
    from services.ml_service import ml_service
    return {
        "status": "healthy",
        "model_loaded": ml_service.is_loaded,
        "version": "1.0.0",
    }
