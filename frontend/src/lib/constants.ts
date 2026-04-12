export const CROPS = [
  { value: "tomato", label: "Tomato" },
  { value: "potato", label: "Potato" },
  { value: "maize", label: "Maize / Corn" },
  { value: "rice", label: "Rice" },
  { value: "wheat", label: "Wheat" },
  { value: "soybean", label: "Soybean" },
  { value: "cotton", label: "Cotton" },
  { value: "apple", label: "Apple" },
  { value: "grape", label: "Grape" },
  { value: "cherry", label: "Cherry" },
  { value: "peach", label: "Peach" },
  { value: "pepper", label: "Bell Pepper" },
  { value: "strawberry", label: "Strawberry" },
  { value: "generic", label: "Generic / Other" },
] as const;

export const RISK_COLORS = {
  Low: { bg: "bg-green-600", text: "text-green-600", hex: "#40916C" },
  Moderate: { bg: "bg-yellow-500", text: "text-yellow-500", hex: "#eab308" },
  High: { bg: "bg-orange-500", text: "text-orange-500", hex: "#f97316" },
  Severe: { bg: "bg-red-500", text: "text-red-500", hex: "#ef4444" },
} as const;

export const RISK_BAND_ORDER = ["Low", "Moderate", "High", "Severe"] as const;

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const STRESS_CATEGORY_COLORS: Record<string, string> = {
  Healthy: "#40916C",
  "Fungal Disease": "#f59e0b",
  "Bacterial Disease": "#ef4444",
  "Viral Disease": "#8b5cf6",
  Blight: "#f97316",
  "Pest Damage": "#ec4899",
  "Nutrient/Abiotic Stress": "#6366f1",
  "Leaf Scorch": "#d97706",
};
