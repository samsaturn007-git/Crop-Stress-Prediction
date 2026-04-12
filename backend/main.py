from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import settings
from database import init_db
from routers import health, analyze, environment, history, report, demo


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

    yield

    # Shutdown
    pass


app = FastAPI(
    title="CropGuard AI",
    description="AI-Powered Crop Stress Analysis Platform",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static files for uploads and demo images
app.mount("/uploads", StaticFiles(directory=str(settings.uploads_dir)), name="uploads")
app.mount("/demo_images", StaticFiles(directory=str(settings.demo_images_dir)), name="demo_images")

# Routers
app.include_router(health.router, prefix="/api", tags=["Health"])
app.include_router(analyze.router, prefix="/api/analyze", tags=["Analysis"])
app.include_router(environment.router, prefix="/api", tags=["Environment"])
app.include_router(history.router, prefix="/api", tags=["History"])
app.include_router(report.router, prefix="/api", tags=["Report"])
app.include_router(demo.router, prefix="/api", tags=["Demo"])
