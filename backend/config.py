from pydantic_settings import BaseSettings
from pathlib import Path


class Settings(BaseSettings):
    # Server
    host: str = "0.0.0.0"
    port: int = 8000
    debug: bool = True

    # CORS
    frontend_url: str = "http://localhost:3000"

    # Models
    primary_model: str = "linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification"
    fallback_model: str = "openai/clip-vit-base-patch32"
    enable_fallback_model: bool = False

    # APIs
    open_meteo_url: str = "https://api.open-meteo.com/v1/forecast"
    soilgrids_url: str = "https://rest.isric.org/soilgrids/v2.0/properties/query"

    # Supabase
    supabase_url: str = "https://mlrfyebftjswtvfxbnrb.supabase.co"
    supabase_anon_key: str = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1scmZ5ZWJmdGpzd3R2ZnhibnJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU5ODM5NTgsImV4cCI6MjA5MTU1OTk1OH0.w-ptvimNIGnJPcvMVSRTEjS_bEEUY5TJzl6oLASER_k"
    supabase_service_role_key: str = ""  # optional, for admin ops
    supabase_jwt_secret: str = ""  # REQUIRED for auth — set in .env

    # Anthropic (for chatbot / explanations)
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-opus-4-6"

    # Redis / cache
    redis_url: str = ""  # e.g. redis://localhost:6379/0
    cache_ttl_seconds: int = 1800

    # Sentinel Hub (satellite NDVI)
    sentinelhub_client_id: str = ""
    sentinelhub_client_secret: str = ""
    sentinelhub_instance_id: str = ""
    ndvi_refresh_interval_hours: int = 24
    enable_ndvi_refresh: bool = False
    ndvi_min_field_ha: float = 0.5  # skip fields smaller than this for NDVI
    ndvi_max_cloud_cover: float = 30.0  # % — scenes above this are skipped

    # Async job queue
    enable_job_worker: bool = True
    job_worker_concurrency: int = 2
    job_poll_interval_seconds: float = 3.0
    job_lock_seconds: int = 900

    # Batch upload
    batch_max_files: int = 500
    batch_max_mb_per_file: int = 20

    # SAM segmentation
    sam_enabled: bool = False
    sam_model_variant: str = "mobile"  # "mobile" | "vit_b"
    replicate_api_token: str = ""  # optional remote GPU fallback

    # Notifications
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "alerts@cropguard.local"
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""

    # Web Push (VAPID)
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:alerts@cropguard.local"

    # Alert scheduler
    enable_alert_scheduler: bool = False
    alert_interval_hours: int = 6

    # Stress forecast poller (Phase 2)
    enable_forecast_poller: bool = False
    forecast_poll_interval_hours: int = 3
    stress_alert_prob_threshold: float = 0.6
    stress_alert_dedup_hours: int = 12

    # Rate limiting
    default_rate_limit_per_min: int = 60
    analyze_rate_limit_per_day: int = 50
    chat_rate_limit_per_hour: int = 20
    anon_rate_limit_per_min: int = 10

    # Observability
    sentry_dsn: str = ""
    log_level: str = "INFO"

    # Webhooks
    webhook_max_attempts: int = 3

    # Paths
    base_dir: Path = Path(__file__).parent
    uploads_dir: Path = Path(__file__).parent / "uploads"
    reports_dir: Path = Path(__file__).parent / "reports"
    demo_images_dir: Path = Path(__file__).parent / "demo_images"
    heatmaps_dir: Path = Path(__file__).parent / "heatmaps"

    model_config = {"env_file": ".env", "extra": "ignore"}

    def setup_dirs(self):
        self.uploads_dir.mkdir(exist_ok=True)
        self.reports_dir.mkdir(exist_ok=True)
        self.heatmaps_dir.mkdir(exist_ok=True)


settings = Settings()
