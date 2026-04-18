"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Plant, Camera, CloudArrowUp, ChartLineUp, Lightning, Leaf } from "@phosphor-icons/react";
import { AnalysisForm } from "@/components/analyze/analysis-form";
import { ResultsDashboard } from "@/components/analyze/results-dashboard";
import type { AnalysisResult } from "@/types";

const STEPS = [
  { icon: Camera, label: "Upload Image", description: "Take or upload a crop photo" },
  { icon: CloudArrowUp, label: "Set Location", description: "Enter coordinates for weather data" },
  { icon: ChartLineUp, label: "Get Results", description: "AI-powered analysis & recommendations" },
];

function AnalyzeInner() {
  const params = useSearchParams();
  const initialFieldId = params.get("field");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/8">
              <Leaf size={18} className="text-primary" weight="fill" />
            </div>
            <h1 className="text-headline text-2xl text-foreground">Crop Stress Analysis</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground/70 ml-[46px]">
            Deploy AI-powered multi-spectral analysis to detect early signs of stress.
          </p>
        </div>
      </div>

      {/* Step Indicators - Organic cards */}
      {!result && !isAnalyzing && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ease: [0.4, 0, 0.2, 1] }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-4"
        >
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            return (
              <div
                key={step.label}
                className="flex items-center gap-3.5 rounded-2xl bg-surface-container-lowest p-5 shadow-[var(--shadow-ambient)] transition-all duration-300 hover:shadow-[var(--shadow-elevated)]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/8">
                  <Icon size={22} className="text-primary" weight="duotone" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full gradient-primary text-primary-foreground text-[10px] font-bold">
                      {i + 1}
                    </span>
                    <span className="text-sm font-semibold tracking-tight">{step.label}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground/60 mt-0.5">{step.description}</p>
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
                  <div className="h-24 w-24 rounded-full bg-surface-container-low" />
                  <div className="absolute inset-0">
                    <svg className="h-24 w-24 animate-spin" viewBox="0 0 96 96">
                      <circle cx="48" cy="48" r="44" fill="none" stroke="oklch(0.40 0.12 155 / 0.15)" strokeWidth="4" />
                      <circle cx="48" cy="48" r="44" fill="none" stroke="oklch(0.40 0.12 155)" strokeWidth="4" strokeLinecap="round" strokeDasharray="70 210" />
                    </svg>
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Plant size={32} className="text-primary" weight="duotone" />
                  </div>
                </div>
                <p className="mt-8 text-headline text-lg text-foreground">Analyzing your crop...</p>
                <p className="mt-2 text-sm text-muted-foreground/60 max-w-xs text-center">
                  Running AI inference, fetching real-time weather and soil data for your location.
                </p>
                <div className="flex items-center gap-5 mt-8">
                  {["Image AI", "Weather", "Soil", "Fusion"].map((step, i) => (
                    <motion.div
                      key={step}
                      initial={{ opacity: 0.3 }}
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1.5, delay: i * 0.4, repeat: Infinity }}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground/60"
                    >
                      <Lightning size={10} weight="fill" className="text-primary" />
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
                  <div className="h-28 w-28 rounded-3xl gradient-accent flex items-center justify-center mb-7 shadow-[var(--shadow-ambient)]">
                    <Plant size={48} className="text-primary" weight="duotone" />
                  </div>
                  <div className="absolute -top-1 -right-1 h-7 w-7 rounded-full bg-primary/15 flex items-center justify-center">
                    <Lightning size={14} className="text-primary" weight="fill" />
                  </div>
                </div>
                <h3 className="text-headline text-xl text-foreground">
                  Ready to Analyze
                </h3>
                <p className="mt-2 text-sm text-muted-foreground/60 max-w-sm leading-relaxed">
                  Upload a crop image and enter your location to get AI-powered stress analysis with weather and soil intelligence.
                </p>
                <div className="flex items-center gap-6 mt-7 text-xs text-muted-foreground/50">
                  <div className="flex items-center gap-1.5">
                    <Camera size={14} className="text-primary" />
                    <span>Image Analysis</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CloudArrowUp size={14} className="text-primary" />
                    <span>Weather Data</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ChartLineUp size={14} className="text-primary" />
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
