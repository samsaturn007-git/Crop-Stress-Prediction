"use client";

import { Thermometer, Drop, CloudRain, Warning } from "@phosphor-icons/react";
import type { StressForecast } from "@/types";

interface LeadTimeAlertProps {
  forecast: StressForecast;
}

type StressType = "heat" | "water" | "waterlog";

const META: Record<
  StressType,
  { label: string; icon: typeof Thermometer; color: string; bg: string; ring: string }
> = {
  heat: {
    label: "Heat stress",
    icon: Thermometer,
    color: "text-red-600",
    bg: "bg-red-500/10",
    ring: "ring-red-500/30",
  },
  water: {
    label: "Water stress (drought)",
    icon: Drop,
    color: "text-amber-600",
    bg: "bg-amber-500/10",
    ring: "ring-amber-500/30",
  },
  waterlog: {
    label: "Waterlogging",
    icon: CloudRain,
    color: "text-blue-600",
    bg: "bg-blue-500/10",
    ring: "ring-blue-500/30",
  },
};

function severityChip(prob: number) {
  if (prob >= 0.75) return { label: "Severe", cls: "bg-red-500/15 text-red-700" };
  if (prob >= 0.6) return { label: "High", cls: "bg-orange-500/15 text-orange-700" };
  if (prob >= 0.4) return { label: "Moderate", cls: "bg-amber-500/15 text-amber-700" };
  return { label: "Low", cls: "bg-emerald-500/15 text-emerald-700" };
}

export function LeadTimeAlert({ forecast }: LeadTimeAlertProps) {
  const entries: Array<{ type: StressType; prob: number }> = [
    { type: "heat", prob: forecast.heat_prob },
    { type: "water", prob: forecast.water_prob },
    { type: "waterlog", prob: forecast.waterlog_prob },
  ];
  entries.sort((a, b) => b.prob - a.prob);
  const dominant = entries[0];
  const meta = META[dominant.type];
  const Icon = meta.icon;
  const sev = severityChip(dominant.prob);
  const horizon = forecast.lead_hours || 48;
  const crossed = dominant.prob >= 0.6;

  return (
    <div
      className={`rounded-2xl p-5 shadow-[var(--shadow-ambient)] ring-1 ${
        crossed ? meta.ring : "ring-foreground/5"
      } ${meta.bg}`}
    >
      <div className="flex items-start gap-4">
        <div className={`h-12 w-12 shrink-0 rounded-xl bg-white/60 flex items-center justify-center ${meta.color}`}>
          <Icon size={22} weight="fill" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {crossed ? (
              <Warning size={14} className={meta.color} weight="fill" />
            ) : null}
            <span className="text-label-upper text-muted-foreground/60">
              Lead-time forecast · {horizon}h horizon
            </span>
            <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${sev.cls}`}>
              {sev.label}
            </span>
          </div>
          <p className="mt-1 text-base font-semibold text-foreground">
            {meta.label} probable in ~{horizon}h ({(dominant.prob * 100).toFixed(0)}%)
          </p>
          <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground/80 flex-wrap">
            {entries.slice(1).map((e) => {
              const m = META[e.type];
              return (
                <span key={e.type} className="inline-flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${m.bg}`} />
                  {m.label.split(" ")[0]} {(e.prob * 100).toFixed(0)}%
                </span>
              );
            })}
            <span className="text-muted-foreground/60">
              · confidence {(forecast.confidence * 100).toFixed(0)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
