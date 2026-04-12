import { API_BASE } from "./constants";
import type { AnalysisResult, HistorySummary } from "@/types";

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, options);
  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown error");
    throw new ApiError(res.status, text);
  }
  return res.json();
}

export async function analyzeImage(formData: FormData): Promise<AnalysisResult> {
  const res = await fetch(`${API_BASE}/api/analyze/full`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "Analysis failed");
    throw new ApiError(res.status, text);
  }
  return res.json();
}

export async function getEnvironment(lat: number, lon: number) {
  return fetchApi(`/api/environment?lat=${lat}&lon=${lon}`);
}

export async function getHistory(): Promise<{ analyses: HistorySummary[] }> {
  return fetchApi("/api/history");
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
