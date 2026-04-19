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

// Severity bands match the cropguard `--sev-*` tokens. Hex values are static
// fallbacks for canvas/SVG fills that can't reference CSS variables; visual
// language stays consistent with the global tokens in globals.css.
export const RISK_COLORS = {
  Low:      { bg: "bg-sev-low",  text: "text-sev-low",  hex: "#7DB395" },
  Moderate: { bg: "bg-sev-mod",  text: "text-sev-mod",  hex: "#D9B33D" },
  High:     { bg: "bg-sev-high", text: "text-sev-high", hex: "#E08854" },
  Severe:   { bg: "bg-sev-sev",  text: "text-sev-sev",  hex: "#C8462C" },
} as const;

export const RISK_BAND_ORDER = ["Low", "Moderate", "High", "Severe"] as const;

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Stress-category palette derived from cropguard's moss/heat/water/drought
// tokens. These are static hex values for chart fills.
export const STRESS_CATEGORY_COLORS: Record<string, string> = {
  Healthy: "#5C8B6F",                  // moss
  "Fungal Disease": "#D9B33D",          // sev-mod (amber)
  "Bacterial Disease": "#C8462C",       // sev-sev (rust)
  "Viral Disease": "#7A5FB5",           // ink-violet
  Blight: "#E08854",                    // sev-high (terracotta)
  "Pest Damage": "#C26B8A",             // dusty rose
  "Nutrient/Abiotic Stress": "#6F8FB0", // water
  "Leaf Scorch": "#A6602F",             // drought
};
