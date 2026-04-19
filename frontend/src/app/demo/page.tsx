"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Lightning, Eye, Sparkle } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { ResultsDashboard } from "@/components/analyze/results-dashboard";
import { Eyebrow, PageHead, Pill } from "@/components/ui/primitives";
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
    description:
      "Severe fungal disease in hot, humid conditions — high-risk scenario with critical intervention required.",
    highlight: "Critical",
  },
  "demo-corn-rust": {
    name: "Corn Common Rust",
    description:
      "Moderate fungal infection with warm weather — intermediate risk requiring monitored treatment.",
    highlight: "Moderate",
  },
  "demo-healthy-apple": {
    name: "Healthy Apple",
    description:
      "Healthy crop in mild, favorable conditions — baseline scenario showing optimal growth patterns.",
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
      <div className="page animate-in" style={{ padding: 0 }}>
        <PageHead
          eyebrow="Demo · pre-analyzed scenario"
          title={SCENARIO_META[selected.id]?.name || "Demo analysis"}
          sub="Replays the full predictive pipeline — forecast, drivers, lead-time crossing, and mitigation — without a live model call."
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelected(null)}
            >
              <ArrowLeft size={14} />
              Back to scenarios
            </Button>
          }
        />
        <ResultsDashboard result={selected} />
      </div>
    );
  }

  return (
    <div className="page animate-in" style={{ padding: 0 }}>
      <PageHead
        eyebrow="Demo scenarios · end-to-end"
        title="Three scripted scenarios"
        sub="Experience CropGuard's precision detection across different environmental stress factors and crop varieties."
      />

      {/* Info banner */}
      <div
        className="rounded-2xl p-5 flex items-center gap-4"
        style={{
          background:
            "linear-gradient(135deg, var(--moss-soft), var(--moss-tint))",
          marginBottom: "var(--gap)",
        }}
      >
        <div
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
          style={{
            background: "color-mix(in oklab, var(--moss) 18%, transparent)",
          }}
        >
          <Lightning size={20} className="text-moss" weight="fill" />
        </div>
        <div>
          <p className="text-sm font-semibold text-ink flex items-center gap-2">
            <Sparkle size={12} className="text-moss" weight="fill" />
            Interactive demos
          </p>
          <p className="text-xs text-ink-3 mt-0.5">
            Click any scenario to explore the full analysis dashboard with
            weather, soil, and AI predictions.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-2xl overflow-hidden"
              style={{ background: "var(--card)" }}
            >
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
            const meta =
              SCENARIO_META[scenario.id] || {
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
                transition={{ delay: i * 0.1, ease: [0.4, 0, 0.2, 1] }}
              >
                <div
                  className="card-hover rounded-2xl overflow-hidden cursor-pointer group"
                  style={{
                    background: "var(--card)",
                    border: "1px solid var(--rule-soft)",
                  }}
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
                    <div className="absolute top-4 left-4">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] font-semibold text-white"
                        style={{
                          background: "rgba(0,0,0,0.32)",
                          backdropFilter: "blur(8px)",
                        }}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ background: riskColor.hex }}
                        />
                        {meta.highlight}
                      </span>
                    </div>
                    <div className="absolute bottom-4 left-4 right-4">
                      <p
                        className="text-white text-lg tracking-tight"
                        style={{
                          fontFamily: "var(--font-display)",
                          fontWeight: 500,
                        }}
                      >
                        {meta.name}
                      </p>
                      <Eyebrow style={{ color: "rgba(255,255,255,0.6)", marginTop: 2 }}>
                        {scenario.crop_name}
                      </Eyebrow>
                    </div>
                  </div>
                  <div className="p-5">
                    <p className="text-sm text-ink-3 mb-5 line-clamp-2 leading-relaxed">
                      {meta.description}
                    </p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-baseline gap-1">
                        <span
                          className="tabular-nums"
                          style={{
                            color: riskColor.hex,
                            fontFamily: "var(--font-display)",
                            fontWeight: 500,
                            fontSize: 30,
                            lineHeight: 1,
                          }}
                        >
                          {scenario.risk_score.toFixed(0)}
                        </span>
                        <Pill mono>/100</Pill>
                      </div>
                      <Button size="sm">
                        <Eye size={14} />
                        View analysis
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
