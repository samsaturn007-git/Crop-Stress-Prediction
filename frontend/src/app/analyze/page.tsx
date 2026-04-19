"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plant,
  Camera,
  CloudArrowUp,
  ChartLineUp,
  Lightning,
} from "@phosphor-icons/react";
import { AnalysisForm } from "@/components/analyze/analysis-form";
import { ResultsDashboard } from "@/components/analyze/results-dashboard";
import { PageHead, Stepper } from "@/components/ui/primitives";
import type { AnalysisResult } from "@/types";

const STEPS = [
  { label: "Input" },
  { label: "Analyze" },
  { label: "Results" },
];

const STEP_DETAILS = [
  { icon: Camera, label: "Upload Image", description: "Take or upload a crop photo" },
  { icon: CloudArrowUp, label: "Set Location", description: "Enter coordinates for weather data" },
  { icon: ChartLineUp, label: "Get Results", description: "AI-powered analysis & recommendations" },
];

function AnalyzeInner() {
  const params = useSearchParams();
  const initialFieldId = params.get("field");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const currentStep = result ? 2 : isAnalyzing ? 1 : 0;

  return (
    <div className="page animate-in" style={{ padding: 0, maxWidth: "1400px" }}>
      <PageHead
        eyebrow={`Analyze · Step ${currentStep + 1} of ${STEPS.length}`}
        title="Crop stress analysis"
        sub="Multi-signal fusion of leaf imagery, weather, soil, and forecast — agronomist-reviewed."
      />

      {/* Stepper */}
      <div style={{ marginBottom: 28 }}>
        <Stepper steps={STEPS} current={currentStep} />
      </div>

      {/* Step micro-cards (cropguard-style upload helper, hidden once result/analyzing) */}
      {!result && !isAnalyzing && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ease: [0.4, 0, 0.2, 1] }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-4"
          style={{ marginBottom: "var(--gap)" }}
        >
          {STEP_DETAILS.map((step, i) => {
            const Icon = step.icon;
            return (
              <div
                key={step.label}
                className="fi-card flex items-center gap-3.5"
                style={{ padding: "16px 18px" }}
              >
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: "var(--moss-tint)" }}
                >
                  <Icon size={22} className="text-moss" weight="duotone" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold text-white"
                      style={{ background: "var(--moss)" }}
                    >
                      {i + 1}
                    </span>
                    <span className="text-sm font-semibold tracking-tight">
                      {step.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-3 mt-0.5">
                    {step.description}
                  </p>
                </div>
              </div>
            );
          })}
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4">
          <AnalysisForm
            onResult={setResult}
            isAnalyzing={isAnalyzing}
            setIsAnalyzing={setIsAnalyzing}
            initialFieldId={initialFieldId}
          />
        </div>

        <div className="lg:col-span-8">
          <AnimatePresence mode="wait">
            {isAnalyzing ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center justify-center py-32"
              >
                <div className="relative">
                  <div
                    className="h-24 w-24 rounded-full"
                    style={{ background: "var(--paper-dim)" }}
                  />
                  <div className="absolute inset-0">
                    <svg className="h-24 w-24 animate-spin" viewBox="0 0 96 96">
                      <circle cx="48" cy="48" r="44" fill="none" stroke="var(--moss-soft)" strokeWidth="4" />
                      <circle cx="48" cy="48" r="44" fill="none" stroke="var(--moss)" strokeWidth="4" strokeLinecap="round" strokeDasharray="70 210" />
                    </svg>
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Plant size={32} className="text-moss" weight="duotone" />
                  </div>
                </div>
                <p
                  className="mt-8 text-lg text-ink"
                  style={{ fontFamily: "var(--font-display)", fontWeight: 500 }}
                >
                  Analyzing your crop…
                </p>
                <p className="mt-2 text-sm text-ink-3 max-w-xs text-center">
                  Running AI inference, fetching real-time weather and soil
                  intelligence for your location.
                </p>
                <div className="flex items-center gap-5 mt-8">
                  {["Image AI", "Weather", "Soil", "Fusion"].map((step, i) => (
                    <motion.div
                      key={step}
                      initial={{ opacity: 0.3 }}
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1.5, delay: i * 0.4, repeat: Infinity }}
                      className="flex items-center gap-1.5 text-xs text-ink-3"
                    >
                      <Lightning size={10} weight="fill" className="text-moss" />
                      {step}
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            ) : result ? (
              <motion.div
                key="results"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ ease: [0.4, 0, 0.2, 1] }}
              >
                <ResultsDashboard result={result} />
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center justify-center py-28 text-center"
              >
                <div className="relative">
                  <div
                    className="h-28 w-28 rounded-3xl flex items-center justify-center mb-7"
                    style={{
                      background:
                        "linear-gradient(135deg, var(--moss-soft), var(--moss-tint))",
                      boxShadow: "var(--shadow-ambient)",
                    }}
                  >
                    <Plant size={48} className="text-moss" weight="duotone" />
                  </div>
                  <div
                    className="absolute -top-1 -right-1 h-7 w-7 rounded-full flex items-center justify-center"
                    style={{ background: "var(--moss-tint)" }}
                  >
                    <Lightning size={14} className="text-moss" weight="fill" />
                  </div>
                </div>
                <h3
                  className="text-xl text-ink"
                  style={{ fontFamily: "var(--font-display)", fontWeight: 500 }}
                >
                  Ready to analyze
                </h3>
                <p className="mt-2 text-sm text-ink-3 max-w-sm leading-relaxed">
                  Upload a crop image and enter your location to get AI-powered
                  stress analysis with weather and soil intelligence.
                </p>
                <div className="flex items-center gap-6 mt-7 text-xs text-ink-4">
                  <div className="flex items-center gap-1.5">
                    <Camera size={14} className="text-moss" />
                    <span>Image Analysis</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CloudArrowUp size={14} className="text-moss" />
                    <span>Weather Data</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ChartLineUp size={14} className="text-moss" />
                    <span>Soil Intelligence</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export default function AnalyzePage() {
  return (
    <Suspense fallback={<div className="min-h-[50vh]" />}>
      <AnalyzeInner />
    </Suspense>
  );
}
