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

    # Paths
    base_dir: Path = Path(__file__).parent
    uploads_dir: Path = Path(__file__).parent / "uploads"
    reports_dir: Path = Path(__file__).parent / "reports"
    demo_images_dir: Path = Path(__file__).parent / "demo_images"
    database_path: Path = Path(__file__).parent / "cropguard.db"

    model_config = {"env_file": ".env", "extra": "ignore"}

    def setup_dirs(self):
        self.uploads_dir.mkdir(exist_ok=True)
        self.reports_dir.mkdir(exist_ok=True)


settings = Settings()
