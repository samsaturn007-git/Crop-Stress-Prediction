"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DiseaseTrendsSeriesPoint } from "@/lib/api";

interface Props {
  series: DiseaseTrendsSeriesPoint[];
  topN?: number;
  height?: number;
}

const COLORS = [
  "var(--moss)",
  "var(--heat)",
  "var(--water)",
  "var(--drought)",
  "var(--moss-2)",
];

export function DiseaseStackChart({ series, topN = 4, height = 260 }: Props) {
  const totals = new Map<string, number>();
  for (const p of series) {
    for (const [name, n] of Object.entries(p.diseases || {})) {
      totals.set(name, (totals.get(name) ?? 0) + n);
    }
  }
  const top = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([name]) => name);

  if (top.length === 0 || series.length === 0) {
    return (
      <div className="flex h-[260px] items-center justify-center text-sm text-ink-3">
        No disease breakdown yet
      </div>
    );
  }

  const data = series.map((p) => {
    const row: Record<string, number | string> = { date: p.date };
    let other = p.total;
    for (const name of top) {
      const v = p.diseases?.[name] ?? 0;
      row[name] = v;
      other -= v;
    }
    row.Other = Math.max(0, other);
    return row;
  });

  const keys = [...top, "Other"];

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
        <defs>
          {keys.map((k, i) => (
            <linearGradient key={k} id={`stack-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={COLORS[i % COLORS.length]} stopOpacity={0.55} />
              <stop offset="100%" stopColor={COLORS[i % COLORS.length]} stopOpacity={0.15} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.35} />
        <XAxis
          dataKey="date"
          tickFormatter={(v) => String(v).slice(5)}
          stroke="var(--muted-foreground)"
          fontSize={11}
        />
        <YAxis stroke="var(--muted-foreground)" fontSize={11} width={28} />
        <Tooltip
          contentStyle={{
            background: "var(--popover)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            fontSize: 12,
          }}
        />
        {keys.map((k, i) => (
          <Area
            key={k}
            type="monotone"
            dataKey={k}
            stackId="d"
            stroke={COLORS[i % COLORS.length]}
            strokeWidth={1.25}
            fill={`url(#stack-${i})`}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}
