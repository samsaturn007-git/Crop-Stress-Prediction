"use client";

import { Area, AreaChart, ResponsiveContainer, YAxis } from "recharts";

interface Props {
  data: number[];
  tone?: "moss" | "heat" | "ink";
  height?: number;
}

const STROKE: Record<NonNullable<Props["tone"]>, string> = {
  moss: "var(--moss)",
  heat: "var(--heat)",
  ink: "var(--ink-3)",
};

export function KpiSparkline({ data, tone = "moss", height = 32 }: Props) {
  if (!data || data.length < 2) {
    return <div className="h-[32px]" />;
  }
  const series = data.map((v, i) => ({ i, v }));
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pad = (max - min) * 0.15 || 1;
  const gradId = `spark-${tone}`;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={series} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={STROKE[tone]} stopOpacity={0.3} />
            <stop offset="100%" stopColor={STROKE[tone]} stopOpacity={0} />
          </linearGradient>
        </defs>
        <YAxis hide domain={[min - pad, max + pad]} />
        <Area
          type="monotone"
          dataKey="v"
          stroke={STROKE[tone]}
          strokeWidth={1.5}
          fill={`url(#${gradId})`}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
