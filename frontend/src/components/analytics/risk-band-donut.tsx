"use client";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";

interface Props {
  bands: Record<string, number>;
  height?: number;
}

const ORDER: Array<{ key: string; label: string; color: string }> = [
  { key: "low", label: "Low", color: "var(--sev-low)" },
  { key: "moderate", label: "Mod", color: "var(--sev-mod)" },
  { key: "high", label: "High", color: "var(--sev-high)" },
  { key: "severe", label: "Severe", color: "var(--sev-sev)" },
];

export function RiskBandDonut({ bands, height = 200 }: Props) {
  const data = ORDER.map((b) => ({
    name: b.label,
    value: bands[b.key] ?? 0,
    color: b.color,
  }));
  const total = data.reduce((a, b) => a + b.value, 0);

  if (total === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center text-sm text-ink-3">
        No data yet
      </div>
    );
  }

  return (
    <div className="flex items-center gap-5">
      <div className="relative" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              innerRadius="62%"
              outerRadius="92%"
              paddingAngle={2}
              strokeWidth={0}
              isAnimationActive={false}
            >
              {data.map((d, i) => (
                <Cell key={i} fill={d.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[28px] font-medium leading-none tracking-[-0.03em] text-ink tnum">
            {total}
          </span>
          <span className="eyebrow mt-1">Analyses</span>
        </div>
      </div>

      <ul className="space-y-1.5 text-[12px]">
        {data.map((d) => {
          const pct = total > 0 ? Math.round((d.value / total) * 100) : 0;
          return (
            <li key={d.name} className="flex items-center gap-2 tnum">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: d.color }}
              />
              <span className="text-ink-2 w-14">{d.name}</span>
              <span className="text-ink font-medium">{d.value}</span>
              <span className="text-ink-4">· {pct}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
