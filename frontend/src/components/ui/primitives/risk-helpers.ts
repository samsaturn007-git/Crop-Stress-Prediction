// Risk band + color helpers — port of cropguard's primitives.jsx riskColor / riskBand / stressColor.

export type StressKind = "heat" | "water" | "drought" | "none" | null | undefined;
export type RiskBand = "Low" | "Moderate" | "High" | "Severe";

export function riskColor(score: number): string {
  if (score < 25) return "var(--sev-low)";
  if (score < 50) return "var(--sev-mod)";
  if (score < 75) return "var(--sev-high)";
  return "var(--sev-sev)";
}

export function riskBand(score: number): RiskBand {
  if (score < 25) return "Low";
  if (score < 50) return "Moderate";
  if (score < 75) return "High";
  return "Severe";
}

export function stressColor(kind: StressKind): string {
  if (kind === "heat") return "var(--heat)";
  if (kind === "water") return "var(--water)";
  if (kind === "drought") return "var(--drought)";
  return "var(--moss)";
}

export function stressLabel(kind: StressKind): string {
  if (kind === "heat") return "Heat";
  if (kind === "water") return "Waterlog";
  if (kind === "drought") return "Drought";
  return "—";
}

export function pillToneForBand(band: RiskBand): "low" | "mod" | "high" | "sev" {
  if (band === "Low") return "low";
  if (band === "Moderate") return "mod";
  if (band === "High") return "high";
  return "sev";
}
