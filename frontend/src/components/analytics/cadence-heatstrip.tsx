"use client";

import type { DiseaseTrendsSeriesPoint } from "@/lib/api";

interface Props {
  series: DiseaseTrendsSeriesPoint[];
  weeks?: number;
}

interface Cell {
  date: string;
  total: number;
  avgRisk: number;
}

const DOW = ["S", "M", "T", "W", "T", "F", "S"];

function cellBg(total: number, maxTotal: number, avgRisk: number): string {
  if (total === 0) return "var(--rule-soft)";
  const intensity = Math.min(1, total / Math.max(1, maxTotal));
  let color = "var(--moss)";
  if (avgRisk >= 60) color = "var(--heat)";
  else if (avgRisk >= 40) color = "var(--drought)";
  const alpha = 0.18 + intensity * 0.72;
  return `oklch(from ${color} l c h / ${alpha.toFixed(2)})`;
}

export function CadenceHeatstrip({ series, weeks = 12 }: Props) {
  const map = new Map<string, Cell>();
  for (const p of series) {
    map.set(p.date, { date: p.date, total: p.total, avgRisk: p.avg_risk });
  }

  const days = weeks * 7;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endDow = today.getDay();
  const end = new Date(today);
  end.setDate(end.getDate() + (6 - endDow));

  const grid: Cell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: Cell[] = [];
    for (let d = 0; d < 7; d++) {
      const offset = (weeks - 1 - w) * 7 + (6 - d);
      const date = new Date(end);
      date.setDate(date.getDate() - offset);
      const iso = date.toISOString().slice(0, 10);
      col.push(map.get(iso) ?? { date: iso, total: 0, avgRisk: 0 });
    }
    grid.push(col);
  }

  const maxTotal = Math.max(1, ...series.map((s) => s.total));
  const sumAnalyses = grid.flat().reduce((a, b) => a + b.total, 0);
  const activeDays = grid.flat().filter((c) => c.total > 0).length;
  const coverage = Math.round((activeDays / days) * 100);

  return (
    <div>
      <div className="mb-3 flex items-baseline gap-5">
        <div>
          <p className="eyebrow">Analyses · {weeks}w</p>
          <p className="font-display text-[24px] leading-none tracking-[-0.03em] text-ink tnum mt-1">
            {sumAnalyses.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="eyebrow">Active days</p>
          <p className="font-display text-[24px] leading-none tracking-[-0.03em] text-ink tnum mt-1">
            {coverage}
            <span className="text-[13px] text-ink-3 ml-0.5">%</span>
          </p>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto">
        <div className="flex flex-col gap-[3px] pr-1 text-[9px] text-ink-4 select-none">
          {DOW.map((d, i) => (
            <span key={i} className="h-3 flex items-center" style={{ fontFamily: "var(--font-mono)" }}>
              {i % 2 === 1 ? d : ""}
            </span>
          ))}
        </div>
        {grid.map((col, wi) => (
          <div key={wi} className="flex flex-col gap-[3px]">
            {col.map((c) => (
              <div
                key={c.date}
                title={`${c.date} · ${c.total} analyses · avg ${c.avgRisk.toFixed(1)}`}
                className="h-3 w-3 rounded-[3px] transition-transform hover:scale-125"
                style={{ background: cellBg(c.total, maxTotal, c.avgRisk) }}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-3 text-[10px] text-ink-3">
        <span style={{ fontFamily: "var(--font-mono)" }}>Less</span>
        {[0.2, 0.4, 0.6, 0.85].map((a, i) => (
          <span
            key={i}
            className="h-3 w-3 rounded-[3px]"
            style={{ background: `oklch(from var(--moss) l c h / ${a})` }}
          />
        ))}
        <span style={{ fontFamily: "var(--font-mono)" }}>More</span>
        <span className="mx-2 h-3 w-px bg-rule" />
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--moss)" }} />
          Low risk
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--drought)" }} />
          Mod
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--heat)" }} />
          High
        </span>
      </div>
    </div>
  );
}
