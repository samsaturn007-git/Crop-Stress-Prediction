from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from auth import AuthUser, get_optional_user
from services.history_service import history_service
from services.report_service import report_service

router = APIRouter()


@router.get("/report/{analysis_id}")
async def get_report(
    analysis_id: str,
    user: Optional[AuthUser] = Depends(get_optional_user),
):
    analysis = await history_service.get_by_id(
        analysis_id, user_id=user.id if user else None
    )
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")

    try:
        # ReportLab is synchronous; run the CPU-bound PDF render in a worker
        # thread so we don't block the event loop.
        import asyncio
        pdf_buffer = await asyncio.to_thread(report_service.generate, analysis)
        return StreamingResponse(
            pdf_buffer,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="cropguard_report_{analysis_id[:8]}.pdf"'
            },
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Report generation failed: {str(e)}")
