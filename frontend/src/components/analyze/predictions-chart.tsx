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
import { STRESS_CATEGORY_COLORS } from "@/lib/constants";
import type { ImageAnalysisResult } from "@/types";

interface PredictionsChartProps {
  visual: ImageAnalysisResult;
}

function formatLabel(label: string): string {
  return label.replace(/___/g, " - ").replace(/_/g, " ");
}

export function PredictionsChart({ visual }: PredictionsChartProps) {
  const data = visual.top_5_predictions.map((p) => ({
    name: formatLabel(p.label),
    confidence: Math.round(p.confidence * 100),
    category: p.stress_category,
  }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6 pb-5 text-center">
            <p className="text-label-upper text-muted-foreground/50">Health Score</p>
            <p className="text-display text-4xl text-primary mt-2">
              {visual.health_score.toFixed(0)}
            </p>
            <p className="text-xs text-muted-foreground/40 mt-1">out of 100</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 pb-5 text-center">
            <p className="text-label-upper text-muted-foreground/50">Stress Category</p>
            <div className="mt-3">
              <span
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                style={{
                  backgroundColor:
                    STRESS_CATEGORY_COLORS[visual.stress_category] || "#6b7280",
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
                {visual.stress_category}
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 pb-5 text-center">
            <p className="text-label-upper text-muted-foreground/50">Disease Detected</p>
            <p className="text-headline text-lg mt-2">
              {visual.disease_flag ? "Yes" : "No"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-headline text-base">Detection Confidence</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} layout="vertical" margin={{ left: 120 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.06} />
                <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "oklch(0.48 0.01 85)" }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "oklch(0.48 0.01 85)" }}
                  width={120}
                />
                <Tooltip
                  formatter={(value) => [`${value}%`, "Confidence"]}
                  contentStyle={{
                    backgroundColor: "oklch(1 0 0 / 0.9)",
                    backdropFilter: "blur(12px)",
                    border: "none",
                    borderRadius: "12px",
                    boxShadow: "0 20px 40px -12px rgba(0, 54, 41, 0.12)",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="confidence" radius={[0, 6, 6, 0]}>
                  {data.map((entry, i) => (
                    <Cell
                      key={i}
                      fill={
                        STRESS_CATEGORY_COLORS[entry.category] || "#10b981"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-5 text-sm text-muted-foreground/60 leading-relaxed">{visual.explanation}</p>
        </CardContent>
      </Card>
    </div>
  );
}
