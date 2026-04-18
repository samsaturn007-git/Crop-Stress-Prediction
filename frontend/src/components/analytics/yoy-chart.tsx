"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { YoYPayload } from "@/lib/api";

interface Props {
  data: YoYPayload;
  height?: number;
}

export function YoYChart({ data, height = 260 }: Props) {
  if (data.insufficient_history) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-muted-foreground px-4 text-center">
        Insufficient history — year-over-year comparisons appear once you have ≥1 year of analyses for this field.
      </div>
    );
  }
  const series = data.weeks.map((w) => ({
    week: w.week_ending.slice(5),
    current: w.current,
    previous: w.previous,
  }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={series} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.35} />
        <XAxis dataKey="week" stroke="var(--muted-foreground)" fontSize={11} />
        <YAxis stroke="var(--muted-foreground)" fontSize={11} width={32} />
        <Tooltip
          contentStyle={{
            background: "var(--popover)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            fontSize: 12,
          }}
        />
        <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
        <Line
          name="This season"
          type="monotone"
          dataKey="current"
          stroke="var(--primary)"
          strokeWidth={2}
          dot={{ r: 3 }}
          connectNulls
        />
        <Line
          name="Last season"
          type="monotone"
          dataKey="previous"
          stroke="var(--muted-foreground)"
          strokeWidth={2}
          strokeDasharray="5 5"
          dot={false}
          connectNulls
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
