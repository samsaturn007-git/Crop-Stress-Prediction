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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { WeatherDaily } from "@/types";

interface ForecastChartProps {
  forecast: WeatherDaily[];
}

export function ForecastChart({ forecast }: ForecastChartProps) {
  const data = forecast.map((d) => ({
    date: new Date(d.date).toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    }),
    "Max Temp": d.temp_max,
    "Min Temp": d.temp_min,
    Precipitation: d.precipitation_sum,
    Wind: d.wind_speed_max,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-headline text-base">7-Day Forecast</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.06} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "oklch(0.48 0.01 85)" }} />
              <YAxis yAxisId="temp" tick={{ fontSize: 11, fill: "oklch(0.48 0.01 85)" }} unit="°C" />
              <YAxis
                yAxisId="precip"
                orientation="right"
                tick={{ fontSize: 11, fill: "oklch(0.48 0.01 85)" }}
                unit="mm"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "oklch(1 0 0 / 0.9)",
                  backdropFilter: "blur(12px)",
                  border: "none",
                  borderRadius: "12px",
                  boxShadow: "0 20px 40px -12px rgba(0, 54, 41, 0.12)",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="Max Temp"
                stroke="#ef4444"
                strokeWidth={2}
                dot={{ r: 3, strokeWidth: 0 }}
                activeDot={{ r: 5, strokeWidth: 0 }}
              />
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="Min Temp"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={{ r: 3, strokeWidth: 0 }}
                activeDot={{ r: 5, strokeWidth: 0 }}
              />
              <Line
                yAxisId="precip"
                type="monotone"
                dataKey="Precipitation"
                stroke="#10b981"
                strokeWidth={2}
                dot={{ r: 3, strokeWidth: 0 }}
                activeDot={{ r: 5, strokeWidth: 0 }}
                strokeDasharray="5 5"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
