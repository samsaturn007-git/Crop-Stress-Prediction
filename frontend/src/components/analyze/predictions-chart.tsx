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
import { Badge } from "@/components/ui/badge";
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
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6 text-center">
            <p className="text-xs text-muted-foreground">Health Score</p>
            <p className="text-3xl font-bold text-primary mt-1">
              {visual.health_score.toFixed(0)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">out of 100</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 text-center">
            <p className="text-xs text-muted-foreground">Stress Category</p>
            <Badge
              className="mt-2"
              style={{
                backgroundColor:
                  STRESS_CATEGORY_COLORS[visual.stress_category] || "#6b7280",
                color: "white",
              }}
            >
              {visual.stress_category}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 text-center">
            <p className="text-xs text-muted-foreground">Disease Detected</p>
            <p className="text-lg font-bold mt-1">
              {visual.disease_flag ? "Yes" : "No"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Top Predictions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} layout="vertical" margin={{ left: 120 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                <XAxis type="number" domain={[0, 100]} unit="%" />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 12 }}
                  width={120}
                />
                <Tooltip
                  formatter={(value) => [`${value}%`, "Confidence"]}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                />
                <Bar dataKey="confidence" radius={[0, 4, 4, 0]}>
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
          <p className="mt-4 text-sm text-muted-foreground">{visual.explanation}</p>
        </CardContent>
      </Card>
    </div>
  );
}
