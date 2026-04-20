import { API_BASE } from "./constants";
import { getSupabase } from "./supabase-client";
import type { AnalysisResult, HistorySummary, StressForecast } from "@/types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function authHeader(): Promise<Record<string, string>> {
  try {
    const supabase = getSupabase();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

function handle401() {
  if (typeof window === "undefined") return;
  const path = window.location.pathname + window.location.search;
  if (window.location.pathname === "/login" || window.location.pathname === "/signup") return;
  window.location.replace(`/login?next=${encodeURIComponent(path)}`);
}

export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  const auth = await authHeader();
  for (const [k, v] of Object.entries(auth)) headers.set(k, v);
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 401) {
    handle401();
    throw new ApiError(401, "Not authenticated");
  }
  return res;
}

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await apiFetch(path, options);
  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown error");
    throw new ApiError(res.status, text);
  }
  return res.json();
}

export async function analyzeImage(formData: FormData): Promise<AnalysisResult> {
  const headers = new Headers();
  const auth = await authHeader();
  for (const [k, v] of Object.entries(auth)) headers.set(k, v);
  const res = await fetch(`${API_BASE}/api/analyze/full`, {
    method: "POST",
    body: formData,
    headers,
  });
  if (res.status === 401) {
    handle401();
    throw new ApiError(401, "Not authenticated");
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "Analysis failed");
    throw new ApiError(res.status, extractDetail(text));
  }
  return res.json();
}

function extractDetail(body: string): string {
  try {
    const parsed = JSON.parse(body);
    if (parsed && typeof parsed.detail === "string") return parsed.detail;
  } catch {
    /* not JSON — fall through */
  }
  return body || "Analysis failed";
}

export async function getEnvironment(lat: number, lon: number) {
  return fetchApi(`/api/environment?lat=${lat}&lon=${lon}`);
}

export async function getStressForecast(
  lat: number,
  lon: number,
  leadHours: 24 | 48 = 48,
): Promise<StressForecast> {
  return fetchApi(
    `/api/analyze/forecast/stress?lat=${lat}&lon=${lon}&lead_hours=${leadHours}`,
  );
}

export interface StressAlert {
  id: string;
  location_key: string;
  user_id: string | null;
  field_id: string | null;
  stress_type: "heat" | "water" | "waterlog";
  probability: number;
  lead_hours: number;
  payload: {
    stress_type: string;
    stress_label: string;
    probability: number;
    lead_hours: number;
    lat: number;
    lon: number;
    top_drivers: Array<{ feature: string; contribution: number }>;
    mitigation: string[];
    confidence: number;
    model_version: string;
    generated_at: string;
    status?: string;
  };
  fired_at: string;
}

export async function listStressAlerts(params?: {
  stress_type?: "heat" | "water" | "waterlog";
  limit?: number;
}): Promise<{ alerts: StressAlert[] }> {
  const q = new URLSearchParams();
  if (params?.stress_type) q.set("stress_type", params.stress_type);
  if (params?.limit) q.set("limit", String(params.limit));
  const qs = q.toString();
  return fetchApi(`/api/alerts/stress${qs ? `?${qs}` : ""}`);
}

export async function getHistory(params?: { field_id?: string }): Promise<{ analyses: HistorySummary[] }> {
  const q = params?.field_id ? `?field_id=${encodeURIComponent(params.field_id)}` : "";
  return fetchApi(`/api/history${q}`);
}

export async function getHistoryById(id: string): Promise<AnalysisResult> {
  return fetchApi(`/api/history/${id}`);
}

export async function getDemoScenarios(): Promise<{ scenarios: AnalysisResult[] }> {
  return fetchApi("/api/demo/scenarios");
}

export async function getDemoScenario(id: string): Promise<AnalysisResult> {
  return fetchApi(`/api/demo/scenarios/${id}`);
}

export function getReportUrl(id: string): string {
  return `${API_BASE}/api/report/${id}`;
}

export function getImageUrl(path: string): string {
  if (path.startsWith("http")) return path;
  return `${API_BASE}${path}`;
}

export async function checkHealth(): Promise<{ status: string; model_loaded: boolean }> {
  return fetchApi("/api/health");
}

// ---------------- Farms & Fields ----------------

export interface Farm {
  id: string;
  name: string;
  created_at: string;
  field_count?: number;
  total_area_hectares?: number;
}

export interface Field {
  id: string;
  farm_id: string;
  name: string;
  crop_name: string | null;
  area_hectares: number | null;
  boundary: unknown | null;
  centroid_lat: number | null;
  centroid_lon: number | null;
  planted_at: string | null;
  created_at: string;
}

export async function listFarms(): Promise<{ farms: Farm[] }> {
  return fetchApi("/api/farms");
}

export async function createFarm(name: string): Promise<Farm> {
  return fetchApi("/api/farms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

export async function getFarm(id: string): Promise<Farm> {
  return fetchApi(`/api/farms/${id}`);
}

export async function deleteFarm(id: string): Promise<void> {
  await apiFetch(`/api/farms/${id}`, { method: "DELETE" });
}

export async function listFields(farmId: string): Promise<{ fields: Field[] }> {
  return fetchApi(`/api/farms/${farmId}/fields`);
}

export async function createField(
  farmId: string,
  body: {
    name: string;
    crop_name?: string | null;
    boundary?: unknown;
    centroid_lat?: number | null;
    centroid_lon?: number | null;
    planted_at?: string | null;
  },
): Promise<Field> {
  return fetchApi(`/api/farms/${farmId}/fields`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function getField(id: string): Promise<Field> {
  return fetchApi(`/api/fields/${id}`);
}

export async function updateField(id: string, patch: Partial<Field>): Promise<Field> {
  return fetchApi(`/api/fields/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function deleteField(id: string): Promise<void> {
  await apiFetch(`/api/fields/${id}`, { method: "DELETE" });
}

export async function listFieldAnalyses(fieldId: string): Promise<{ analyses: HistorySummary[] }> {
  return fetchApi(`/api/fields/${fieldId}/analyses`);
}

// ---------------- Crop Cycles ----------------

export interface CropCycle {
  id: string;
  field_id: string;
  crop_name: string;
  variety: string | null;
  planted_at: string;
  expected_harvest_at: string | null;
  actual_harvest_at: string | null;
  status: string;
  created_at: string;
}

export async function listCycles(fieldId: string): Promise<{ cycles: CropCycle[] }> {
  return fetchApi(`/api/fields/${fieldId}/cycles`);
}

export async function createCycle(
  fieldId: string,
  body: {
    crop_name: string;
    variety?: string | null;
    planted_at: string;
    expected_harvest_at?: string | null;
  },
): Promise<CropCycle> {
  return fetchApi(`/api/fields/${fieldId}/cycles`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function endCycle(id: string, harvested_at: string): Promise<CropCycle> {
  return fetchApi(`/api/cycles/${id}/end`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ harvested_at }),
  });
}

// ---------------- Wave 3: Alerts ----------------

export interface AlertRule {
  id: string;
  user_id: string;
  field_id: string;
  rule_type: string;
  thresholds: Record<string, unknown>;
  channels: string[];
  enabled: boolean;
  created_at: string;
}

export interface FiredAlert {
  id: string;
  rule_id: string;
  field_id: string;
  rule_type: string;
  severity: string;
  message: string;
  trigger_date: string | null;
  fired_at: string;
  acknowledged_at: string | null;
}

export async function listAlertRules(fieldId?: string): Promise<{ rules: AlertRule[] }> {
  const q = fieldId ? `?field_id=${encodeURIComponent(fieldId)}` : "";
  return fetchApi(`/api/alerts/rules${q}`);
}

export async function createAlertRule(body: {
  field_id: string;
  rule_type: string;
  thresholds?: Record<string, unknown>;
  channels?: string[];
}): Promise<AlertRule> {
  return fetchApi(`/api/alerts/rules`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function patchAlertRule(id: string, body: Partial<AlertRule>): Promise<AlertRule> {
  return fetchApi(`/api/alerts/rules/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteAlertRule(id: string): Promise<void> {
  await apiFetch(`/api/alerts/rules/${id}`, { method: "DELETE" });
}

export async function evaluateRuleNow(id: string): Promise<{ ok: boolean; triggered?: boolean; detail?: unknown }> {
  return fetchApi(`/api/alerts/rules/${id}/evaluate`, { method: "POST" });
}

export async function listAlerts(unread = false): Promise<{ alerts: FiredAlert[] }> {
  const q = unread ? "?unread=true" : "";
  return fetchApi(`/api/alerts${q}`);
}

export async function alertsUnreadCount(): Promise<{ count: number }> {
  return fetchApi(`/api/alerts/unread-count`);
}

export async function acknowledgeAlert(id: string): Promise<void> {
  await fetchApi(`/api/alerts/${id}/acknowledge`, { method: "POST" });
}

export async function acknowledgeAllAlerts(): Promise<{ acknowledged: number }> {
  return fetchApi(`/api/alerts/acknowledge-all`, { method: "POST" });
}

export async function savePushSubscription(body: {
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent?: string;
}): Promise<unknown> {
  return fetchApi(`/api/alerts/push/subscribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function removePushSubscription(body: {
  endpoint: string;
  p256dh: string;
  auth: string;
}): Promise<unknown> {
  return fetchApi(`/api/alerts/push/unsubscribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------- Wave 3: Treatments ----------------

export interface Treatment {
  name: string;
  active_ingredient: string | null;
  type: string | null;
  dosage_per_ha: string | null;
  dosage_total: string | null;
  water_per_ha: string | null;
  rei_hours: number | null;
  phi_days: number | null;
  organic: boolean;
  cost_per_ha_usd: number | null;
  total_cost_usd: number | null;
  phi_warning: string | null;
  stage_excluded: boolean;
  notes: string | null;
}

export interface TreatmentPlan {
  disease_key: string;
  disease_label: string;
  area_hectares: number;
  days_to_harvest: number | null;
  growth_stage_bbch: number | null;
  conventional: Treatment[];
  organic: Treatment[];
  biological: Array<{ name: string; rate: string }>;
  cultural_practices: string[];
  disclaimer: string;
}

export interface TreatmentApplication {
  id: string;
  analysis_id: string | null;
  field_id: string | null;
  treatment_name: string;
  active_ingredient: string | null;
  applied_at: string;
  dosage_applied: string | null;
  area_hectares: number | null;
  cost_usd: number | null;
  operator: string | null;
  notes: string | null;
}

export async function getTreatmentPlan(analysisId: string): Promise<TreatmentPlan> {
  return fetchApi(`/api/analyses/${analysisId}/treatments`);
}

export async function logTreatmentForAnalysis(analysisId: string, body: Partial<TreatmentApplication>): Promise<TreatmentApplication> {
  return fetchApi(`/api/analyses/${analysisId}/treatments/log`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function listFieldApplications(fieldId: string): Promise<{ applications: TreatmentApplication[] }> {
  return fetchApi(`/api/fields/${fieldId}/applications`);
}

export async function logFieldApplication(fieldId: string, body: Partial<TreatmentApplication>): Promise<TreatmentApplication> {
  return fetchApi(`/api/fields/${fieldId}/applications`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------- Wave 3: Comments ----------------

export interface Comment {
  id: string;
  analysis_id: string;
  user_id: string;
  body: string;
  annotations: Array<{ x: number; y: number; text: string }> | null;
  created_at: string;
}

export async function listComments(analysisId: string): Promise<{ comments: Comment[] }> {
  return fetchApi(`/api/analyses/${analysisId}/comments`);
}

export async function createComment(analysisId: string, body: { body: string; annotations?: Array<{ x: number; y: number; text: string }> }): Promise<Comment> {
  return fetchApi(`/api/analyses/${analysisId}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteComment(id: string): Promise<void> {
  await apiFetch(`/api/comments/${id}`, { method: "DELETE" });
}

// ---------------- Wave 3: Share ----------------

export interface ShareLink {
  id: string;
  token: string;
  expires_at: string | null;
  view_count: number;
  revoked: boolean;
  created_at: string;
}

export async function createShareLink(analysisId: string, ttlHours?: number): Promise<ShareLink> {
  return fetchApi(`/api/analyses/${analysisId}/share`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ttl_hours: ttlHours ?? null }),
  });
}

export async function listShareLinks(analysisId: string): Promise<{ links: ShareLink[] }> {
  return fetchApi(`/api/analyses/${analysisId}/share`);
}

export async function revokeShareLink(id: string): Promise<void> {
  await apiFetch(`/api/share/${id}`, { method: "DELETE" });
}

export async function fetchPublicAnalysis(token: string): Promise<{ analysis: AnalysisResult; view_count: number }> {
  const res = await fetch(`${API_BASE}/public/analyses/${token}`);
  if (!res.ok) throw new ApiError(res.status, await res.text().catch(() => "Not found"));
  return res.json();
}

// ---------------- Wave 3: Team ----------------

export interface FarmMember {
  farm_id: string;
  user_id: string;
  role: string;
  invited_email: string | null;
  invited_at: string;
  accepted_at: string | null;
}

export async function listFarmMembers(farmId: string): Promise<{ members: FarmMember[] }> {
  return fetchApi(`/api/farms/${farmId}/members`);
}

export async function inviteMember(farmId: string, body: { email: string; role: string }): Promise<FarmMember> {
  return fetchApi(`/api/farms/${farmId}/invites`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function acceptInvite(farmId: string): Promise<{ accepted: boolean }> {
  return fetchApi(`/api/farms/${farmId}/accept-invite`, { method: "POST" });
}

export async function removeMember(farmId: string, userId: string): Promise<void> {
  await apiFetch(`/api/farms/${farmId}/members/${userId}`, { method: "DELETE" });
}

// ---------------- Wave 4: Disease Forecast ----------------

export interface DiseaseForecast {
  disease: string;
  dates: string[];
  severity_pct: number[];
  ci_lower: number[];
  ci_upper: number[];
  peak_day: string | null;
  peak_severity: number;
  daily_env: Array<{ date: string; temp_c: number; rh_pct: number; wet_hours: number }>;
}

export interface SprayRecommendation {
  action: "spray" | "none";
  reason?: string;
  narrative?: string;
  recommendation?: {
    treatment_name: string;
    active_ingredient: string | null;
    spray_day_index: number;
    spray_date: string;
    efficacy_pct: number;
    residual_days: number;
    projected_series: number[];
    peak_with_treatment: number;
    peak_without_treatment: number;
  };
}

export interface ProgressionForecastPayload {
  baseline: DiseaseForecast;
  spray_recommendation: SprayRecommendation;
}

export async function getProgressionForecast(analysisId: string): Promise<ProgressionForecastPayload> {
  return fetchApi(`/api/analyze/${analysisId}/forecast`);
}

export async function refreshProgressionForecast(analysisId: string): Promise<ProgressionForecastPayload> {
  return fetchApi(`/api/analyze/${analysisId}/forecast/refresh`, { method: "POST" });
}

// ---------------- Wave 4: Batches ----------------

export interface Batch {
  id: string;
  user_id: string;
  field_id: string | null;
  name: string | null;
  total_images: number;
  processed_count: number;
  failed_count: number;
  status: "queued" | "processing" | "completed" | "failed";
  summary: BatchSummary | null;
  created_at: string;
  completed_at: string | null;
}

export interface BatchSummary {
  disease_distribution: Record<string, number>;
  mean_severity: number;
  std_severity: number;
  heatmap_cells?: Array<{ lat: number; lon: number; risk: number; count: number }>;
  worst_images?: Array<{
    id: string;
    risk_score: number;
    image_path: string;
    severity_pct?: number | null;
    top_prediction?: string | null;
  }>;
  total: number;
}

export interface PresignedUpload {
  storage_key: string;
  upload_url: string;
  token: string;
  public_url: string;
}

export interface CreateBatchResponse {
  batch: Batch;
  uploads: PresignedUpload[];
}

export async function createBatch(body: {
  name?: string;
  field_id?: string | null;
  file_count: number;
}): Promise<CreateBatchResponse> {
  return fetchApi(`/api/batches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function registerBatchImages(
  batchId: string,
  items: Array<{ storage_key: string; public_url: string; latitude?: number | null; longitude?: number | null; crop_name?: string | null }>,
): Promise<{ registered: number }> {
  return fetchApi(`/api/batches/${batchId}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  });
}

export async function submitBatch(batchId: string): Promise<Batch> {
  return fetchApi(`/api/batches/${batchId}/submit`, { method: "POST" });
}

export async function getBatch(batchId: string): Promise<Batch> {
  return fetchApi(`/api/batches/${batchId}`);
}

export async function listBatches(): Promise<{ batches: Batch[] }> {
  return fetchApi(`/api/batches`);
}

export async function getBatchSummary(batchId: string): Promise<BatchSummary> {
  return fetchApi(`/api/batches/${batchId}/summary`);
}

// ---------------- Wave 4: NDVI Satellite ----------------

export interface NdviEntry {
  id: string;
  field_id: string;
  captured_at: string;
  mean_ndvi: number | null;
  std_ndvi: number | null;
  cloud_cover: number | null;
  zscore: number | null;
  baseline_ndvi: number | null;
  raster_url: string | null;
  created_at: string;
}

export async function getNdviHistory(fieldId: string, weeks = 12): Promise<{ history: NdviEntry[] }> {
  return fetchApi(`/api/fields/${fieldId}/ndvi/history?weeks=${weeks}`);
}

export async function getLatestNdvi(fieldId: string): Promise<NdviEntry | null> {
  return fetchApi(`/api/fields/${fieldId}/ndvi/latest`);
}

export async function refreshNdvi(fieldId: string): Promise<{ enqueued: boolean }> {
  return fetchApi(`/api/fields/${fieldId}/ndvi/refresh`, { method: "POST" });
}

// ---------------- Wave 4: Segmentation ----------------

export interface SegmentationLesion {
  area_px: number;
  centroid: [number, number];
  bbox: [number, number, number, number];
}

export interface SegmentationResult {
  status: "none" | "pending" | "ready" | "failed";
  leaf_count?: number;
  lesion_count?: number;
  severity_precise?: number;
  lesions?: SegmentationLesion[];
  image_width?: number;
  image_height?: number;
  masks?: Array<{ polygon: Array<[number, number]> }>;
}

export async function getSegmentation(analysisId: string): Promise<SegmentationResult> {
  return fetchApi(`/api/analyze/${analysisId}/segmentation`);
}

export async function refineSegmentation(
  analysisId: string,
  points: Array<{ x: number; y: number; label: 0 | 1 }>,
): Promise<SegmentationResult> {
  return fetchApi(`/api/analyze/${analysisId}/segmentation/refine`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ points }),
  });
}

// ---------------- Wave 5: Analytics ----------------

export interface AnalyticsSummary {
  total_90d: number;
  total_7d: number;
  avg_risk_90d: number;
  avg_risk_7d: number;
  high_risk_7d: number;
  farm_count: number;
  field_count: number;
}

export interface DiseaseTrendsSeriesPoint {
  date: string;
  total: number;
  avg_risk: number;
  diseases: Record<string, number>;
}

export interface DiseaseTrends {
  series: DiseaseTrendsSeriesPoint[];
  from: string;
  to: string;
}

export interface RiskDistribution {
  period_days: number;
  total: number;
  buckets: Array<{ range: string; count: number }>;
  bands: Record<string, number>;
  diseases: Array<[string, number]>;
  severity_percentiles: { p50: number | null; p90: number | null; p99: number | null };
}

export interface FieldHeatmapEntry {
  id: string;
  farm_id: string | null;
  farm_name: string | null;
  name: string;
  crop_name: string | null;
  centroid_lat: number | null;
  centroid_lon: number | null;
  area_hectares: number | null;
  boundary: unknown;
  analysis_count: number;
  current_risk: number | null;
  max_risk: number | null;
  dominant_disease: string | null;
}

export interface FieldHeatmap {
  fields: FieldHeatmapEntry[];
  computed_at?: string;
}

export interface NeedsAttentionEntry {
  field_id: string;
  field_name: string;
  farm_id: string | null;
  crop_name: string | null;
  recent_avg_risk: number;
  baseline_avg_risk: number;
  delta: number;
  analyses_last_7d: number;
}

export interface YoYWeek {
  week_ending: string;
  weeks_ago: number;
  current: number | null;
  previous: number | null;
  current_n: number;
  previous_n: number;
}

export interface YoYPayload {
  field_id: string;
  metric: string;
  insufficient_history: boolean;
  weeks: YoYWeek[];
}

export interface FieldTimeline {
  field_id: string;
  analyses: Array<{
    id: string;
    created_at: string;
    risk_score: number | null;
    risk_band: string | null;
    severity_pct: number | null;
    top_prediction: string | null;
  }>;
  applications: Array<{
    id: string;
    applied_at: string;
    treatment_name: string;
    dosage_applied: string | null;
  }>;
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  return fetchApi(`/api/analytics/summary`);
}

export async function getDiseaseTrends(params?: {
  field_id?: string;
  from?: string;
  to?: string;
}): Promise<DiseaseTrends> {
  const q = new URLSearchParams();
  if (params?.field_id) q.set("field_id", params.field_id);
  if (params?.from) q.set("from", params.from);
  if (params?.to) q.set("to", params.to);
  const qs = q.toString();
  return fetchApi(`/api/analytics/disease-trends${qs ? `?${qs}` : ""}`);
}

export async function getRiskDistribution(params?: {
  period_days?: number;
  field_id?: string;
}): Promise<RiskDistribution> {
  const q = new URLSearchParams();
  q.set("period", `${params?.period_days ?? 30}d`);
  if (params?.field_id) q.set("field_id", params.field_id);
  return fetchApi(`/api/analytics/risk-distribution?${q.toString()}`);
}

export async function getFieldHeatmap(farmId?: string): Promise<FieldHeatmap> {
  const q = farmId ? `?farm_id=${encodeURIComponent(farmId)}` : "";
  return fetchApi(`/api/analytics/field-heatmap${q}`);
}

export async function getNeedsAttention(limit = 5): Promise<{ fields: NeedsAttentionEntry[] }> {
  return fetchApi(`/api/analytics/needs-attention?limit=${limit}`);
}

export async function getYoY(
  fieldId: string,
  metric: "severity" | "risk" = "severity",
  weeks = 12,
): Promise<YoYPayload> {
  return fetchApi(
    `/api/analytics/yoy?field_id=${encodeURIComponent(fieldId)}&metric=${metric}&weeks=${weeks}`,
  );
}

export async function getFieldTimeline(fieldId: string): Promise<FieldTimeline> {
  return fetchApi(`/api/analytics/fields/${encodeURIComponent(fieldId)}/timeline`);
}

// ---------------- Wave 5: Exports ----------------

export function getExportUrl(
  kind: "analyses.csv" | "applications.csv" | "fields.geojson" | "analyses.geojson",
  params?: { field_id?: string; from?: string; to?: string },
): string {
  const q = new URLSearchParams();
  if (params?.field_id) q.set("field_id", params.field_id);
  if (params?.from) q.set("from", params.from);
  if (params?.to) q.set("to", params.to);
  const qs = q.toString();
  return `${API_BASE}/api/exports/${kind}${qs ? `?${qs}` : ""}`;
}

export async function downloadExport(
  kind: "analyses.csv" | "applications.csv" | "fields.geojson" | "analyses.geojson",
  params?: { field_id?: string; from?: string; to?: string },
): Promise<void> {
  const res = await apiFetch(getExportUrl(kind, params).replace(API_BASE, ""));
  if (!res.ok) throw new ApiError(res.status, await res.text().catch(() => "Export failed"));
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = kind;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------------- Wave 5: Integrations ----------------

export interface Webhook {
  id: string;
  url: string;
  event_types: string[];
  active: boolean;
  created_at: string;
  last_delivery_at: string | null;
  secret?: string;
}

export interface WebhookDelivery {
  id: string;
  event_type: string;
  status_code: number | null;
  attempts: number;
  last_error: string | null;
  delivered_at: string | null;
  created_at: string;
}

export async function listWebhooks(): Promise<{ webhooks: Webhook[] }> {
  return fetchApi(`/api/webhooks`);
}

export async function createWebhook(body: {
  url: string;
  event_types?: string[];
}): Promise<Webhook> {
  return fetchApi(`/api/webhooks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function updateWebhook(
  id: string,
  patch: Partial<Pick<Webhook, "url" | "event_types" | "active">>,
): Promise<Webhook> {
  return fetchApi(`/api/webhooks/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function deleteWebhook(id: string): Promise<void> {
  await apiFetch(`/api/webhooks/${id}`, { method: "DELETE" });
}

export async function testWebhook(id: string): Promise<{ queued: boolean }> {
  return fetchApi(`/api/webhooks/${id}/test`, { method: "POST" });
}

export async function listWebhookDeliveries(id: string): Promise<{ deliveries: WebhookDelivery[] }> {
  return fetchApi(`/api/webhooks/${id}/deliveries`);
}

export interface Integration {
  id: string;
  provider: string;
  config: Record<string, unknown>;
  connected_at: string;
  last_sync_at: string | null;
  active: boolean;
}

export async function listIntegrations(): Promise<{ integrations: Integration[] }> {
  return fetchApi(`/api/integrations`);
}

export async function connectFarmOS(body: {
  base_url: string;
  username: string;
  password: string;
  client_id?: string;
}): Promise<{ connected: boolean; provider: string }> {
  return fetchApi(`/api/integrations/farmos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function disconnectIntegration(provider: string): Promise<{ disconnected: boolean }> {
  return fetchApi(`/api/integrations/${provider}`, { method: "DELETE" });
}

export interface ApiKey {
  id: string;
  name: string;
  created_at: string;
  last_used_at: string | null;
  revoked: boolean;
}

export async function listApiKeys(): Promise<{ keys: ApiKey[] }> {
  return fetchApi(`/api/api-keys`);
}

export async function createApiKey(name: string): Promise<ApiKey & { key: string }> {
  return fetchApi(`/api/api-keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

export async function revokeApiKey(id: string): Promise<void> {
  await apiFetch(`/api/api-keys/${id}`, { method: "DELETE" });
}

