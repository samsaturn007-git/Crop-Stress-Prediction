"use client";

import { Info, Warning } from "@phosphor-icons/react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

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

function severityBadge(pct: number) {
  if (pct < 5) return { color: "bg-emerald-500", label: "Mild", ring: "ring-emerald-500/30", fg: "text-emerald-600" };
  if (pct < 20) return { color: "bg-yellow-500", label: "Moderate", ring: "ring-yellow-500/30", fg: "text-yellow-700" };
  if (pct < 50) return { color: "bg-orange-500", label: "Severe", ring: "ring-orange-500/30", fg: "text-orange-700" };
  return { color: "bg-red-600", label: "Critical", ring: "ring-red-500/30", fg: "text-red-700" };
}

export function SeverityIndicator({ percent, cropName }: SeverityIndicatorProps) {
  const rounded = Math.max(0, Math.min(100, percent));
  const { color, label, ring, fg } = severityBadge(rounded);
  const unreliable = isPurpleOrRedCultivar(cropName);
  return (
    <div
      className={`rounded-2xl bg-surface-container-lowest p-5 shadow-[var(--shadow-ambient)] ring-1 ${ring}`}
    >
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-label-upper text-muted-foreground/60 flex items-center gap-1.5">
            Severity (estimated)
            <TooltipProvider delay={120}>
              <Tooltip>
                <TooltipTrigger className="text-muted-foreground/60 hover:text-foreground">
                  <Info size={12} weight="duotone" />
                </TooltipTrigger>
                <TooltipContent>
                  Estimated via HSV color analysis. See Grad-CAM for exact regions.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </p>
          <p className="mt-1 font-semibold text-lg">
            <span className={fg}>{rounded.toFixed(1)}%</span>
            <span className="text-muted-foreground/60 text-sm font-medium ml-2">leaf area affected</span>
          </p>
        </div>
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full text-white ${color}`}>
          {label}
        </span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-surface-container overflow-hidden">
        <div
          className={`h-full ${color} transition-all duration-500`}
          style={{ width: `${rounded}%` }}
        />
      </div>
      {unreliable ? (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50/60 p-3 text-xs text-amber-800">
          <Warning size={14} weight="duotone" className="mt-0.5 shrink-0" />
          <span>
            This cultivar has purple/red foliage — the color-based severity estimate is
            unreliable. Rely on the Grad-CAM heatmap and the model&apos;s prediction instead.
          </span>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground/50">
          HSV color-based proxy — not ground truth. For precise regions see the heatmap.
        </p>
      )}
    </div>
  );
}
