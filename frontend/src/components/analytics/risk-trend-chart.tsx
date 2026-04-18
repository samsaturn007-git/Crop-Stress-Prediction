"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Area,
  AreaChart,
  ResponsiveContainer,
} from "recharts";
import type { DiseaseTrendsSeriesPoint } from "@/lib/api";

interface Props {
  series: DiseaseTrendsSeriesPoint[];
  height?: number;
}

export function RiskTrendChart({ series, height = 280 }: Props) {
  const data = series.map((s) => ({
    date: s.date,
    risk: s.avg_risk,
    total: s.total,
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="riskGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.35} />
        <XAxis
          dataKey="date"
          tickFormatter={(v) => v.slice(5)}
          stroke="var(--muted-foreground)"
          fontSize={11}
        />
        <YAxis
          domain={[0, 100]}
          stroke="var(--muted-foreground)"
          fontSize={11}
          width={32}
        />
        <Tooltip
          contentStyle={{
            background: "var(--popover)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            fontSize: 12,
          }}
          formatter={(value, name) => {
            const num = typeof value === "number" ? value : Number(value ?? 0);
            return name === "risk"
              ? [num.toFixed(1), "Avg risk"]
              : [num, "Analyses"];
          }}
        />
        <Area
          type="monotone"
          dataKey="risk"
          stroke="var(--primary)"
          strokeWidth={2}
          fill="url(#riskGrad)"
        />
        <Line
          type="monotone"
          dataKey="total"
          stroke="var(--muted-foreground)"
          strokeWidth={1}
          dot={false}
          yAxisId={0}
          strokeDasharray="4 4"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
