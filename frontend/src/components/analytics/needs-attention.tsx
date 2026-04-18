"use client";

import Link from "next/link";
import { TrendUp, ArrowRight } from "@phosphor-icons/react";
import type { NeedsAttentionEntry } from "@/lib/api";

interface Props {
  entries: NeedsAttentionEntry[];
}

export function NeedsAttention({ entries }: Props) {
  if (entries.length === 0) {
    return (
      <div className="text-sm text-muted-foreground py-6 text-center">
        All fields look stable over the last 7 days.
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {entries.map((f) => (
        <Link
          key={f.field_id}
          href={`/fields/${f.field_id}/analytics`}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-container-low transition-all group"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-500/10">
            <TrendUp size={16} weight="bold" className="text-red-500" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">{f.field_name}</p>
            <p className="text-[11px] text-muted-foreground/70">
              7d avg {f.recent_avg_risk.toFixed(0)}
              {" · "}
              <span className={f.delta > 0 ? "text-red-500" : "text-green-500"}>
                {f.delta > 0 ? "+" : ""}
                {f.delta.toFixed(1)} vs baseline
              </span>
              {" · "}
              {f.analyses_last_7d} analyses
            </p>
          </div>
          <ArrowRight size={14} className="text-muted-foreground/40 group-hover:text-primary transition-colors" />
        </Link>
      ))}
    </div>
  );
}
