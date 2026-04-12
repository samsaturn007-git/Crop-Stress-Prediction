from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from services.history_service import history_service
from services.report_service import report_service

router = APIRouter()


@router.get("/report/{analysis_id}")
async def get_report(analysis_id: str):
    analysis = await history_service.get_by_id(analysis_id)
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")

    try:
        pdf_buffer = await report_service.generate(analysis)
        return StreamingResponse(
            pdf_buffer,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="cropguard_report_{analysis_id[:8]}.pdf"'
            },
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Report generation failed: {str(e)}")
