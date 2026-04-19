"use client";

import { Info, Warning } from "@phosphor-icons/react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Eyebrow, Pill, type PillProps } from "@/components/ui/primitives";

interface SeverityIndicatorProps {
  percent: number;
  cropName?: string;
}

const PURPLE_RED_CULTIVARS = [
  "purple cabbage",
  "red cabbage",
  "red lettuce",
  "purple kale",
  "red amaranth",
  "beetroot",
  "red basil",
];

function isPurpleOrRedCultivar(cropName?: string): boolean {
  if (!cropName) return false;
  const c = cropName.toLowerCase();
  return PURPLE_RED_CULTIVARS.some((x) => c.includes(x));
}

interface SeverityMeta {
  label: string;
  tone: PillProps["tone"];
  fill: string;
  fg: string;
}

function severityMeta(pct: number): SeverityMeta {
  if (pct < 5)
    return {
      label: "Mild",
      tone: "low",
      fill: "var(--sev-low)",
      fg: "oklch(0.40 0.10 150)",
    };
  if (pct < 20)
    return {
      label: "Moderate",
      tone: "mod",
      fill: "var(--sev-mod)",
      fg: "oklch(0.40 0.12 85)",
    };
  if (pct < 50)
    return {
      label: "Severe",
      tone: "high",
      fill: "var(--sev-high)",
      fg: "oklch(0.42 0.14 45)",
    };
  return {
    label: "Critical",
    tone: "sev",
    fill: "var(--sev-sev)",
    fg: "oklch(0.40 0.18 25)",
  };
}

export function SeverityIndicator({ percent, cropName }: SeverityIndicatorProps) {
  const rounded = Math.max(0, Math.min(100, percent));
  const { label, tone, fill, fg } = severityMeta(rounded);
  const unreliable = isPurpleOrRedCultivar(cropName);
  return (
    <div className="fi-card">
      <div className="flex items-center justify-between mb-3">
        <div>
          <Eyebrow className="flex items-center gap-1.5">
            Severity (estimated)
            <TooltipProvider delay={120}>
              <Tooltip>
                <TooltipTrigger className="text-ink-3 hover:text-ink">
                  <Info size={12} weight="duotone" />
                </TooltipTrigger>
                <TooltipContent>
                  Estimated via HSV color analysis. See Grad-CAM for exact regions.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </Eyebrow>
          <p className="mt-1 text-lg">
            <span
              className="tabular-nums"
              style={{
                color: fg,
                fontFamily: "var(--font-display)",
                fontWeight: 500,
                fontSize: 22,
              }}
            >
              {rounded.toFixed(1)}%
            </span>
            <span className="text-ink-3 text-sm font-medium ml-2">
              leaf area affected
            </span>
          </p>
        </div>
        <Pill tone={tone} mono>
          {label}
        </Pill>
      </div>
      <div
        className="h-2.5 w-full rounded-full overflow-hidden"
        style={{ background: "var(--paper-dim)" }}
      >
        <div
          className="h-full transition-all duration-500"
          style={{ width: `${rounded}%`, background: fill }}
        />
      </div>
      {unreliable ? (
        <div
          className="mt-3 flex items-start gap-2 rounded-xl p-3 text-xs"
          style={{
            background:
              "color-mix(in oklab, var(--heat-soft) 70%, var(--card))",
            color: "oklch(0.40 0.13 50)",
            borderLeft: "3px solid var(--heat)",
          }}
        >
          <Warning size={14} weight="duotone" className="mt-0.5 shrink-0" />
          <span>
            This cultivar has purple/red foliage — the color-based severity
            estimate is unreliable. Rely on the Grad-CAM heatmap and the model&apos;s
            prediction instead.
          </span>
        </div>
      ) : (
        <p className="mt-2 text-xs text-ink-4">
          HSV color-based proxy — not ground truth. For precise regions see the
          heatmap.
        </p>
      )}
    </div>
  );
}
