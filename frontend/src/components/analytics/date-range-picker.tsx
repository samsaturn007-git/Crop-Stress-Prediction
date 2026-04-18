"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";

export type DatePreset = "7d" | "30d" | "90d" | "180d" | "365d";

interface Props {
  value: DatePreset;
  onChange: (preset: DatePreset) => void;
  className?: string;
}

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: "7d", label: "7D" },
  { id: "30d", label: "30D" },
  { id: "90d", label: "90D" },
  { id: "180d", label: "6M" },
  { id: "365d", label: "1Y" },
];

export function DateRangePicker({ value, onChange, className }: Props) {
  return (
    <div className={cn("inline-flex rounded-xl bg-surface-container-low p-1 gap-0.5", className)}>
      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onChange(p.id)}
          className={cn(
            "px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150",
            value === p.id
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}

export function presetToDateRange(preset: DatePreset): { from: string; to: string } {
  const now = new Date();
  const days = parseInt(preset, 10);
  const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
}

export function usePresetRange(preset: DatePreset) {
  return useMemo(() => presetToDateRange(preset), [preset]);
}
