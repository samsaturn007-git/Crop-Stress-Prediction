from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from config import settings
from database import init_db
from middleware.rate_limit import limiter, rate_limit_handler
from routers import (
    health, analyze, environment, history, report, demo, chat,
    farms, fields, cycles,
    alerts, treatments, comments, team,
    batches,
    analytics, exports, integrations,
)
from routers.share import router as share_router, public_router as share_public_router
from telemetry import RequestIdMiddleware, configure_logging, setup_sentry

# Ensure directories exist before static mounts below.
settings.setup_dirs()
configure_logging(settings.log_level)
setup_sentry(settings.sentry_dsn)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    settings.setup_dirs()
    await init_db()

    # Pre-load ML model (lazy, will load on first request if this fails)
    from services.ml_service import ml_service
    try:
        ml_service.load()
        print("ML model loaded successfully")
    except Exception as e:
        print(f"ML model pre-load failed (will retry on first request): {e}")

    # Alert scheduler (in-process). Enable via ENABLE_ALERT_SCHEDULER=true.
    scheduler_task = None
    if settings.enable_alert_scheduler:
        from tasks.check_alerts import start_scheduler, stop_scheduler
        scheduler_task = start_scheduler()
        print("Alert scheduler started")

    # Wave 4: async job worker (batch processing, NDVI refresh, SAM segmentation).
    if settings.enable_job_worker:
        from services.job_queue import job_queue, register_default_handlers
        register_default_handlers()
        job_queue.start_worker()
        print(f"Job worker started ({settings.job_worker_concurrency} concurrency)")

    # Phase 2: stress forecast poller (lead-time alert framework).
    forecast_poller_task = None
    if settings.enable_forecast_poller:
        from tasks.forecast_poller import start_poller
        forecast_poller_task = start_poller(settings.forecast_poll_interval_hours)
        print(
            f"Stress forecast poller started (every {settings.forecast_poll_interval_hours}h)"
        )

    # Wave 4: periodic NDVI refresh enqueue.
    ndvi_task = None
    if settings.enable_ndvi_refresh:
        import asyncio as _asyncio
        from services.job_queue import job_queue as _jq

        async def _ndvi_loop():
            while True:
                try:
                    await _jq.enqueue("refresh_ndvi_all", {})
                except Exception as exc:
                    print(f"ndvi refresh enqueue failed: {exc}")
                await _asyncio.sleep(max(3600, settings.ndvi_refresh_interval_hours * 3600))

        ndvi_task = _asyncio.create_task(_ndvi_loop())
        print("NDVI refresh scheduler started")

    yield

    if scheduler_task:
        from tasks.check_alerts import stop_scheduler
        stop_scheduler()

    if settings.enable_job_worker:
        from services.job_queue import job_queue
        await job_queue.stop_worker()

    if ndvi_task:
        ndvi_task.cancel()

    if forecast_poller_task:
        from tasks.forecast_poller import stop_poller
        stop_poller()


app = FastAPI(
    title="CropGuard AI",
    description=(
        "AI-Powered Crop Stress Analysis Platform.\n\n"
        "Authenticate with a Supabase bearer token (`Authorization: Bearer <jwt>`) "
        "or an API key (`X-API-Key: cgk_...`)."
    ),
    version="1.5.0",
    lifespan=lifespan,
    openapi_tags=[
        {"name": "Health", "description": "Liveness/readiness probes."},
        {"name": "Analysis", "description": "Image analysis + fusion."},
        {"name": "Environment", "description": "Weather + soil lookups."},
        {"name": "History", "description": "Past analysis retrieval."},
        {"name": "Report", "description": "PDF report generation."},
        {"name": "Chat", "description": "Claude-grounded chat about an analysis."},
        {"name": "Farms", "description": "Farm & field management."},
        {"name": "Fields", "description": "Per-field endpoints."},
        {"name": "Cycles", "description": "Crop cycle / BBCH tracking."},
        {"name": "Alerts", "description": "Rule-driven risk alerts."},
        {"name": "Treatments", "description": "Plans + spray applications."},
        {"name": "Comments", "description": "Shared analysis comments."},
        {"name": "Share", "description": "Public-link sharing."},
        {"name": "Team", "description": "Farm membership & invites."},
        {"name": "Batches", "description": "Bulk/drone mission processing."},
        {"name": "Analytics", "description": "Aggregated dashboard stats."},
        {"name": "Exports", "description": "CSV / GeoJSON export."},
        {"name": "Integrations", "description": "Webhooks, FarmOS, API keys."},
    ],
)

# Middleware (order matters — request ID should wrap everything).
app.add_middleware(RequestIdMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID", "Retry-After", "Server-Timing"],
)

# Rate limiting
app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)
app.add_exception_handler(RateLimitExceeded, rate_limit_handler)

# Static files for uploads and demo images
app.mount("/uploads", StaticFiles(directory=str(settings.uploads_dir)), name="uploads")
app.mount("/demo_images", StaticFiles(directory=str(settings.demo_images_dir)), name="demo_images")
app.mount("/heatmaps", StaticFiles(directory=str(settings.heatmaps_dir)), name="heatmaps")

# Routers
app.include_router(health.router, prefix="/api", tags=["Health"])
app.include_router(analyze.router, prefix="/api/analyze", tags=["Analysis"])
app.include_router(environment.router, prefix="/api", tags=["Environment"])
app.include_router(history.router, prefix="/api", tags=["History"])
app.include_router(report.router, prefix="/api", tags=["Report"])
app.include_router(demo.router, prefix="/api", tags=["Demo"])
app.include_router(chat.router, prefix="/api/chat", tags=["Chat"])
app.include_router(farms.router, prefix="/api/farms", tags=["Farms"])
app.include_router(fields.router, prefix="/api/fields", tags=["Fields"])
app.include_router(cycles.router, prefix="/api/cycles", tags=["Cycles"])
app.include_router(alerts.router, prefix="/api/alerts", tags=["Alerts"])
app.include_router(treatments.router, prefix="/api", tags=["Treatments"])
app.include_router(comments.router, prefix="/api", tags=["Comments"])
app.include_router(share_router, prefix="/api", tags=["Share"])
app.include_router(share_public_router, prefix="/public", tags=["Public"])
app.include_router(team.router, prefix="/api", tags=["Team"])
app.include_router(batches.router, prefix="/api/batches", tags=["Batches"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["Analytics"])
app.include_router(exports.router, prefix="/api/exports", tags=["Exports"])
app.include_router(integrations.router, prefix="/api", tags=["Integrations"])
