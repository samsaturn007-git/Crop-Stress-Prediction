"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Lightning, Eye, Sparkle, ArrowUpRight } from "@phosphor-icons/react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
    description: "Severe fungal disease in hot, humid conditions -- high risk scenario with critical intervention required.",
    highlight: "Critical",
  },
  "demo-corn-rust": {
    name: "Corn Common Rust",
    description: "Moderate fungal infection with warm weather -- intermediate risk requiring monitored treatment.",
    highlight: "Moderate",
  },
  "demo-healthy-apple": {
    name: "Healthy Apple",
    description: "Healthy crop in mild, favorable conditions -- baseline scenario showing optimal growth patterns.",
    highlight: "Optimal",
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
      <div className="space-y-8 max-w-7xl mx-auto">
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => setSelected(null)} className="gap-2 rounded-xl">
            <ArrowLeft size={16} />
            Back to Scenarios
          </Button>
          <div>
            <h1 className="text-headline text-xl text-foreground">
              {SCENARIO_META[selected.id]?.name || "Demo Analysis"}
            </h1>
            <p className="text-xs text-muted-foreground/50">Pre-analyzed demo scenario</p>
          </div>
        </div>
        <ResultsDashboard result={selected} />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      <div>
        <div className="flex items-center gap-2.5 mb-1.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/8">
            <Sparkle size={18} className="text-primary" weight="fill" />
          </div>
          <h1 className="text-headline text-2xl text-foreground">Demo Scenarios</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground/70 ml-[46px]">
          Experience CropGuard&apos;s precision detection across different environmental stress factors and crop varieties.
        </p>
      </div>

      {/* Info banner - glass effect */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ease: [0.4, 0, 0.2, 1] }}
        className="rounded-2xl gradient-accent p-5 flex items-center gap-4"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
          <Lightning size={20} className="text-primary" weight="fill" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">Interactive Demos</p>
          <p className="text-xs text-muted-foreground/60 mt-0.5">
            Click any scenario to explore the full analysis dashboard with weather, soil, and AI predictions.
          </p>
        </div>
      </motion.div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-3xl bg-surface-container-lowest overflow-hidden shadow-[var(--shadow-ambient)]">
              <div className="h-56 animate-shimmer" />
              <div className="p-6 space-y-3">
                <div className="h-5 animate-shimmer rounded-lg w-2/3" />
                <div className="h-4 animate-shimmer rounded-lg w-full" />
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
            const isFirst = i === 0;

            return (
              <motion.div
                key={scenario.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1, ease: [0.4, 0, 0.2, 1] }}
                className={isFirst ? "md:col-span-1" : ""}
              >
                <div
                  className="card-hover rounded-3xl bg-surface-container-lowest overflow-hidden shadow-[var(--shadow-ambient)] cursor-pointer group"
                  onClick={() => setSelected(scenario)}
                >
                  <div className="relative h-56">
                    <img
                      src={getImageUrl(scenario.image_path)}
                      alt={meta.name}
                      className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.4,0,0.2,1)] group-hover:scale-105"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                    {/* Floating status chip */}
                    <div className="absolute top-4 left-4">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/30 backdrop-blur-md px-2.5 py-1 text-[10px] font-semibold text-white">
                        <span className={`h-2 w-2 rounded-full ${riskColor.bg}`} />
                        {meta.highlight}
                      </span>
                    </div>
                    <div className="absolute bottom-4 left-4 right-4">
                      <p className="text-white font-bold text-lg tracking-tight">{meta.name}</p>
                      <p className="text-white/50 text-xs capitalize mt-0.5">
                        {scenario.crop_name}
                      </p>
                    </div>
                  </div>
                  <div className="p-5">
                    <p className="text-sm text-muted-foreground/60 mb-5 line-clamp-2 leading-relaxed">
                      {meta.description}
                    </p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-baseline gap-1">
                        <span className="text-display text-3xl tabular-nums" style={{ color: riskColor.hex }}>
                          {scenario.risk_score.toFixed(0)}
                        </span>
                        <span className="text-xs text-muted-foreground/40">/100</span>
                      </div>
                      <Button size="sm" className="gap-2 rounded-xl group-hover:shadow-[var(--shadow-elevated)] transition-all duration-300">
                        <Eye size={14} />
                        View Analysis
                      </Button>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
