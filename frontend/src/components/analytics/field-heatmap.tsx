"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import type { FieldHeatmapEntry } from "@/lib/api";

interface Props {
  fields: FieldHeatmapEntry[];
}

function riskColor(score: number | null): string {
  if (score === null) return "bg-surface-container text-muted-foreground";
  if (score < 25) return "bg-green-500/20 text-green-700 dark:text-green-300";
  if (score < 50) return "bg-yellow-500/20 text-yellow-700 dark:text-yellow-300";
  if (score < 75) return "bg-orange-500/20 text-orange-700 dark:text-orange-300";
  return "bg-red-500/20 text-red-700 dark:text-red-300";
}

export function FieldHeatmap({ fields }: Props) {
  if (fields.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
        No fields yet — set one up under Farms & Fields.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {fields.map((f) => (
        <Link
          key={f.id}
          href={`/fields/${f.id}/analytics`}
          className={cn(
            "group rounded-2xl p-4 transition-all duration-200 ring-1 ring-border/50 hover:ring-primary/40 hover:shadow-md",
            riskColor(f.current_risk),
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{f.name}</p>
              <p className="text-[10px] uppercase tracking-wider opacity-70 mt-0.5">
                {f.crop_name || "—"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xl font-bold tabular-nums">
                {f.current_risk !== null ? f.current_risk.toFixed(0) : "—"}
              </p>
              <p className="text-[10px] opacity-70">risk</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-[10px] opacity-80">
            <span>{f.analysis_count} analyses · 30d</span>
            {f.dominant_disease && (
              <span className="truncate max-w-[120px]">{f.dominant_disease}</span>
            )}
          </div>
        </Link>
      ))}
    </div>
  );
}
