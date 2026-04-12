"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Play, ArrowLeft, Lightning, Eye, Leaf, Sparkle } from "@phosphor-icons/react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ResultsDashboard } from "@/components/analyze/results-dashboard";
import { getDemoScenarios } from "@/lib/api";
import { RISK_COLORS } from "@/lib/constants";
import { getImageUrl } from "@/lib/api";
import type { AnalysisResult } from "@/types";

const SCENARIO_META: Record<
  string,
  { name: string; description: string; highlight: string }
> = {
  "demo-tomato-blight": {
    name: "Tomato Late Blight",
    description: "Severe fungal disease in hot, humid conditions -- high risk scenario",
    highlight: "High severity",
  },
  "demo-corn-rust": {
    name: "Corn Common Rust",
    description: "Moderate fungal infection with warm weather -- moderate risk scenario",
    highlight: "Moderate risk",
  },
  "demo-healthy-apple": {
    name: "Healthy Apple",
    description: "Healthy crop in mild, favorable conditions -- low risk scenario",
    highlight: "Low risk",
  },
};

export default function DemoPage() {
  const [scenarios, setScenarios] = useState<AnalysisResult[]>([]);
  const [selected, setSelected] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDemoScenarios()
      .then((data) => setScenarios(data.scenarios))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (selected) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => setSelected(null)} className="gap-2 rounded-xl">
            <ArrowLeft size={16} />
            Back to Scenarios
          </Button>
          <div>
            <h1 className="text-xl font-bold">
              {SCENARIO_META[selected.id]?.name || "Demo Analysis"}
            </h1>
            <p className="text-xs text-muted-foreground">Pre-analyzed demo scenario</p>
          </div>
        </div>
        <ResultsDashboard result={selected} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Sparkle size={16} className="text-primary" weight="fill" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Demo Scenarios</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Explore pre-analyzed scenarios to see the analysis engine in action -- no image upload needed.
        </p>
      </div>

      {/* Info banner */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-xl gradient-accent border border-primary/10 p-4 flex items-center gap-3"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
          <Lightning size={18} className="text-primary" weight="fill" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">Interactive Demos</p>
          <p className="text-xs text-muted-foreground">
            Click any scenario to explore the full analysis dashboard with weather, soil, and AI predictions.
          </p>
        </div>
      </motion.div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="h-52 animate-shimmer" />
              <div className="p-5 space-y-3">
                <div className="h-5 animate-shimmer rounded w-2/3" />
                <div className="h-4 animate-shimmer rounded w-full" />
                <div className="h-10 animate-shimmer rounded-xl w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {scenarios.map((scenario, i) => {
            const meta = SCENARIO_META[scenario.id] || {
              name: scenario.crop_name,
              description: "",
              highlight: "",
            };
            const riskColor =
              RISK_COLORS[scenario.risk_band as keyof typeof RISK_COLORS] ||
              RISK_COLORS.Moderate;

            return (
              <motion.div
                key={scenario.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
              >
                <Card className="card-hover overflow-hidden border-0 shadow-sm group cursor-pointer"
                  onClick={() => setSelected(scenario)}
                >
                  <div className="relative h-52 bg-muted">
                    <img
                      src={getImageUrl(scenario.image_path)}
                      alt={meta.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
                      <div>
                        <p className="text-white font-bold text-base">{meta.name}</p>
                        <p className="text-white/60 text-xs capitalize">
                          {scenario.crop_name}
                        </p>
                      </div>
                      <Badge className={`${riskColor.bg} text-white font-semibold`}>
                        {scenario.risk_band}
                      </Badge>
                    </div>
                  </div>
                  <CardContent className="pt-4 pb-4">
                    <p className="text-sm text-muted-foreground mb-4 line-clamp-2">
                      {meta.description}
                    </p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-bold tabular-nums" style={{ color: riskColor.hex }}>
                          {scenario.risk_score.toFixed(0)}
                        </span>
                        <span className="text-xs text-muted-foreground">/100</span>
                      </div>
                      <Button size="sm" className="gap-2 rounded-xl group-hover:shadow-md transition-all">
                        <Eye size={14} />
                        View Analysis
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
