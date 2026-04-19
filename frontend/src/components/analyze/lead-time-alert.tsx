"use client";

import { Thermometer, Drop, CloudRain, Warning } from "@phosphor-icons/react";
import { Eyebrow, Pill, type PillProps } from "@/components/ui/primitives";
import type { StressForecast } from "@/types";

interface LeadTimeAlertProps {
  forecast: StressForecast;
}

type StressType = "heat" | "water" | "waterlog";

const META: Record<
  StressType,
  { label: string; icon: typeof Thermometer; tone: PillProps["tone"]; varName: string }
> = {
  heat: {
    label: "Heat stress",
    icon: Thermometer,
    tone: "heat",
    varName: "var(--heat)",
  },
  water: {
    label: "Water stress (drought)",
    icon: Drop,
    tone: "drought",
    varName: "var(--drought)",
  },
  waterlog: {
    label: "Waterlogging",
    icon: CloudRain,
    tone: "water",
    varName: "var(--water)",
  },
};

function severityTone(prob: number): PillProps["tone"] {
  if (prob >= 0.75) return "sev";
  if (prob >= 0.6) return "high";
  if (prob >= 0.4) return "mod";
  return "low";
}

function severityLabel(prob: number): string {
  if (prob >= 0.75) return "Severe";
  if (prob >= 0.6) return "High";
  if (prob >= 0.4) return "Moderate";
  return "Low";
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
  const horizon = forecast.lead_hours || 48;
  const crossed = dominant.prob >= 0.6;

  return (
    <div
      className="rounded-2xl p-5"
      style={{
        background: `linear-gradient(90deg, color-mix(in oklab, ${meta.varName} 14%, transparent), transparent)`,
        border: "1px solid var(--rule-soft)",
        borderLeft: `3px solid ${meta.varName}`,
      }}
    >
      <div className="flex items-start gap-4">
        <div
          className="h-12 w-12 shrink-0 rounded-xl flex items-center justify-center"
          style={{
            background:
              "color-mix(in oklab, var(--card) 80%, transparent)",
            color: meta.varName,
          }}
        >
          <Icon size={22} weight="fill" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {crossed && (
              <Warning
                size={14}
                weight="fill"
                style={{ color: meta.varName }}
              />
            )}
            <Eyebrow>Lead-time forecast · {horizon}h horizon</Eyebrow>
            <Pill tone={severityTone(dominant.prob)} mono>
              {severityLabel(dominant.prob)}
            </Pill>
          </div>
          <p
            className="mt-1.5 text-base text-ink"
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 500,
              fontSize: 18,
              lineHeight: 1.3,
            }}
          >
            {meta.label} probable in ~{horizon}h ({(dominant.prob * 100).toFixed(0)}%)
          </p>
          <div
            className="mt-2 flex items-center gap-4 text-xs flex-wrap"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {entries.slice(1).map((e) => {
              const m = META[e.type];
              return (
                <span
                  key={e.type}
                  className="inline-flex items-center gap-1.5 text-ink-2"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: m.varName }}
                  />
                  {m.label.split(" ")[0]} {(e.prob * 100).toFixed(0)}%
                </span>
              );
            })}
            <span className="text-ink-3">
              · confidence {(forecast.confidence * 100).toFixed(0)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
