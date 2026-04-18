"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ContributingFactor } from "@/types";

interface ContributionChartProps {
  factors: ContributingFactor[];
}

const COLORS = ["#10b981", "#f59e0b", "#3b82f6", "#8b5cf6", "#ef4444", "#ec4899"];

export function ContributionChart({ factors }: ContributionChartProps) {
  const data = factors.map((f) => ({
    name: f.factor,
    score: Math.round(f.score),
    weight: Math.round(f.weight * 100),
    description: f.description,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-headline text-base">Contributing Factors</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64 mb-6">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.06} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "oklch(0.48 0.01 85)" }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "oklch(0.48 0.01 85)" }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "oklch(1 0 0 / 0.9)",
                  backdropFilter: "blur(12px)",
                  border: "none",
                  borderRadius: "12px",
                  boxShadow: "0 20px 40px -12px rgba(0, 54, 41, 0.12)",
                  fontSize: "12px",
                }}
                formatter={(value) => [`${value}%`, "Severity"]}
              />
              <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                {data.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="space-y-3">
          {factors.map((f, i) => (
            <div key={i} className="flex items-start gap-3.5 rounded-xl p-3 bg-surface-container-low/40">
              <div
                className="h-3 w-3 rounded-full mt-1.5 shrink-0"
                style={{ backgroundColor: COLORS[i % COLORS.length] }}
              />
              <div>
                <p className="text-sm font-medium">
                  {f.factor}{" "}
                  <span className="text-muted-foreground/50 font-normal">
                    ({(f.weight * 100).toFixed(0)}% weight)
                  </span>
                </p>
                <p className="text-xs text-muted-foreground/60 mt-0.5">{f.description}</p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
