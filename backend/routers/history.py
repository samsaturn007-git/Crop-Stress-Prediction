from fastapi import APIRouter, HTTPException
from services.history_service import history_service

router = APIRouter()


@router.get("/history")
async def list_history():
    analyses = await history_service.list_all()
    return {"analyses": analyses}


@router.get("/history/{analysis_id}")
async def get_history(analysis_id: str):
    analysis = await history_service.get_by_id(analysis_id)
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return analysis
