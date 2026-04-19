export interface Prediction {
  label: string;
  confidence: number;
  stress_category: string;
}

export interface ImageAnalysisResult {
  top_prediction: string;
  top_confidence: number;
  top_5_predictions: Prediction[];
  stress_category: string;
  health_score: number;
  visual_stress_score: number;
  disease_flag: boolean;
  explanation: string;
  severity_percent?: number | null;
  heatmap_base64?: string | null;
}

export interface WeatherCurrent {
  temperature: number;
  humidity: number;
  precipitation: number;
  wind_speed: number;
  apparent_temperature?: number;
}

export interface WeatherDaily {
  date: string;
  temp_max: number;
  temp_min: number;
  precipitation_sum: number;
  wind_speed_max: number;
  et0?: number;
}

export interface WeatherData {
  current: WeatherCurrent;
  daily_forecast: WeatherDaily[];
  severity_score: number;
  heat_risk: number;
  drought_risk: number;
  waterlogging_risk: number;
  humidity_risk: number;
}

export interface SoilProperty {
  name: string;
  value: number;
  unit: string;
  rating: string;
}

export interface SoilData {
  ph: number | null;
  organic_carbon: number | null;
  sand: number | null;
  silt: number | null;
  clay: number | null;
  bulk_density: number | null;
  cec: number | null;
  nitrogen: number | null;
  properties: SoilProperty[];
  vulnerability_score: number;
  texture_class: string;
}

export interface ContributingFactor {
  factor: string;
  score: number;
  weight: number;
  description: string;
}

export interface FeatureAttribution {
  feature: string;
  contribution: number;
}

export interface StressForecast {
  lead_hours: number;
  heat_prob: number;
  water_prob: number;
  waterlog_prob: number;
  top_drivers: FeatureAttribution[];
  confidence: number;
  generated_at: string;
  model_version: string;
}

export interface AnalysisResult {
  id: string;
  created_at: string;
  image_path: string;
  crop_name: string;
  latitude: number;
  longitude: number;
  visual: ImageAnalysisResult | null;
  weather: WeatherData | null;
  soil: SoilData | null;
  risk_score: number;
  risk_band: string;
  primary_cause: string;
  secondary_cause: string | null;
  explanation: string;
  recommendations: string[];
  contributing_factors: ContributingFactor[];
  warnings: string[];
  severity_percent?: number | null;
  heatmap_url?: string | null;
  field_id?: string | null;
  crop_cycle_id?: string | null;
  growth_stage_bbch?: number | null;
  stress_forecast?: StressForecast | null;
  /** False when the backend failed to persist this analysis to the DB.
   * Follow-up calls (forecast, treatments, segmentation) will 404 in that
   * case, so callers should gate on this before requesting them. */
  persisted?: boolean;
}

export interface HistorySummary {
  id: string;
  created_at: string;
  crop_name: string;
  latitude: number;
  longitude: number;
  image_path: string;
  risk_score: number;
  risk_band: string;
  top_prediction: string | null;
}

export interface DemoScenario extends AnalysisResult {
  scenario_name?: string;
  scenario_description?: string;
}
