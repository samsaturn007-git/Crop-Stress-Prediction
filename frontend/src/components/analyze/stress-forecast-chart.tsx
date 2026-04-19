"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { StressForecast } from "@/types";

interface StressForecastChartProps {
  forecast: StressForecast;
}

const HOURS_GRID = [0, 6, 12, 18, 24, 30, 36, 42, 48];

export function StressForecastChart({ forecast }: StressForecastChartProps) {
  const horizon = forecast.lead_hours || 48;
  const data = HOURS_GRID.filter((h) => h <= horizon).map((h) => {
    const f = h / horizon;
    return {
      hour: `+${h}h`,
      Heat: +(forecast.heat_prob * f * 100).toFixed(1),
      Water: +(forecast.water_prob * f * 100).toFixed(1),
      Waterlog: +(forecast.waterlog_prob * f * 100).toFixed(1),
    };
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <CardTitle className="text-headline text-base">
            Predicted Stress (next {horizon}h)
          </CardTitle>
          <span className="text-[11px] text-muted-foreground/60 uppercase tracking-wider">
            BiLSTM · {forecast.model_version}
          </span>
        </div>
        <p className="text-xs text-muted-foreground/70 mt-1">
          Ramp from current observation to forecast horizon. Model confidence:{" "}
          <span className="font-medium text-foreground/80">
            {(forecast.confidence * 100).toFixed(0)}%
          </span>
        </p>
      </CardHeader>
      <CardContent>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data}>
              <defs>
                <linearGradient id="heat-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.55} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0.05} />
                </linearGradient>
                <linearGradient id="water-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.55} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.05} />
                </linearGradient>
                <linearGradient id="waterlog-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.55} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" opacity={0.06} />
              <XAxis
                dataKey="hour"
                tick={{ fontSize: 11, fill: "oklch(0.48 0.01 85)" }}
              />
              <YAxis
                domain={[0, 100]}
                unit="%"
                tick={{ fontSize: 11, fill: "oklch(0.48 0.01 85)" }}
              />
              <Tooltip
                formatter={(v) => `${Number(v).toFixed(1)}%`}
                contentStyle={{
                  backgroundColor: "oklch(1 0 0 / 0.92)",
                  backdropFilter: "blur(12px)",
                  border: "none",
                  borderRadius: "12px",
                  boxShadow: "0 20px 40px -12px rgba(0, 54, 41, 0.12)",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Area
                type="monotone"
                dataKey="Heat"
                stackId="1"
                stroke="#ef4444"
                fill="url(#heat-grad)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="Water"
                stackId="1"
                stroke="#f59e0b"
                fill="url(#water-grad)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="Waterlog"
                stackId="1"
                stroke="#3b82f6"
                fill="url(#waterlog-grad)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
