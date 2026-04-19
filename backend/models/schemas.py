from datetime import datetime
from pydantic import BaseModel, Field
from typing import Optional


class FeatureAttribution(BaseModel):
    feature: str
    contribution: float = Field(description="Signed contribution in scaled feature space.")


class StressForecast(BaseModel):
    """Phase 2 payload — calibrated abiotic-stress probabilities + XAI drivers."""
    lead_hours: int
    heat_prob: float = Field(ge=0.0, le=1.0)
    water_prob: float = Field(ge=0.0, le=1.0)
    waterlog_prob: float = Field(ge=0.0, le=1.0)
    top_drivers: list[FeatureAttribution] = Field(default_factory=list)
    confidence: float = Field(ge=0.0, le=1.0)
    generated_at: datetime
    model_version: str = "bilstm-attn-v1"


class Prediction(BaseModel):
    label: str
    confidence: float
    stress_category: str


class ImageAnalysisResult(BaseModel):
    top_prediction: str
    top_confidence: float
    top_5_predictions: list[Prediction]
    stress_category: str
    health_score: float  # 0-100, higher = healthier
    visual_stress_score: float  # 0-100, higher = more stressed
    disease_flag: bool
    explanation: str
    severity_percent: Optional[float] = None  # % leaf area affected (HSV proxy)
    heatmap_base64: Optional[str] = None  # Grad-CAM overlay (data URL, transient)


class WeatherCurrent(BaseModel):
    temperature: float
    humidity: float
    precipitation: float
    wind_speed: float
    apparent_temperature: Optional[float] = None


class WeatherDaily(BaseModel):
    date: str
    temp_max: float
    temp_min: float
    precipitation_sum: float
    wind_speed_max: float
    et0: Optional[float] = None


class WeatherData(BaseModel):
    current: WeatherCurrent
    daily_forecast: list[WeatherDaily]
    severity_score: float  # 0-100
    heat_risk: float  # 0-100
    drought_risk: float  # 0-100
    waterlogging_risk: float  # 0-100
    humidity_risk: float  # 0-100


class SoilProperty(BaseModel):
    name: str
    value: float
    unit: str
    rating: str  # Low, Normal, High


class SoilData(BaseModel):
    ph: Optional[float] = None
    organic_carbon: Optional[float] = None
    sand: Optional[float] = None
    silt: Optional[float] = None
    clay: Optional[float] = None
    bulk_density: Optional[float] = None
    cec: Optional[float] = None
    nitrogen: Optional[float] = None
    properties: list[SoilProperty]
    vulnerability_score: float  # 0-100
    texture_class: str


class SatelliteData(BaseModel):
    mean_ndvi: float
    baseline_ndvi: float
    zscore: Optional[float] = None
    cloud_cover: Optional[float] = None
    captured_at: str
    stress_score: float  # 0-100, higher = more stressed


class ContributingFactor(BaseModel):
    factor: str
    score: float
    weight: float
    description: str


class FusionResult(BaseModel):
    risk_score: float  # 0-100
    risk_band: str  # Low, Moderate, High, Severe
    primary_cause: str
    secondary_cause: Optional[str] = None
    explanation: str
    recommendations: list[str]
    contributing_factors: list[ContributingFactor]


class AnalysisResult(BaseModel):
    id: str
    created_at: str
    image_path: str
    crop_name: str
    latitude: float
    longitude: float
    visual: Optional[ImageAnalysisResult] = None
    weather: Optional[WeatherData] = None
    soil: Optional[SoilData] = None
    risk_score: float
    risk_band: str
    primary_cause: str
    secondary_cause: Optional[str] = None
    explanation: str
    recommendations: list[str]
    contributing_factors: list[ContributingFactor]
    warnings: list[str] = []
    severity_percent: Optional[float] = None
    heatmap_url: Optional[str] = None
    field_id: Optional[str] = None
    crop_cycle_id: Optional[str] = None
    growth_stage_bbch: Optional[int] = None
    stress_forecast: Optional[StressForecast] = None
    persisted: bool = True


class HistorySummary(BaseModel):
    id: str
    created_at: str
    crop_name: str
    latitude: float
    longitude: float
    image_path: str
    risk_score: float
    risk_band: str
    top_prediction: Optional[str] = None
