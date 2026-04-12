"use client";

import { useState } from "react";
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

export default function AnalyzePage() {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
              <Leaf size={16} className="text-primary" weight="fill" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Crop Stress Analysis</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload a crop image, set your location, and run the analysis engine.
          </p>
        </div>
      </div>

      {/* Step Indicators */}
      {!result && !isAnalyzing && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            return (
              <div
                key={step.label}
                className="flex items-center gap-3 rounded-xl bg-card border border-border p-4"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                  <Icon size={20} className="text-primary" weight="duotone" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                      {i + 1}
                    </span>
                    <span className="text-sm font-semibold">{step.label}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{step.description}</p>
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
                  <div className="h-20 w-20 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Plant size={28} className="text-primary" weight="fill" />
                  </div>
                </div>
                <p className="mt-6 text-lg font-semibold">Analyzing your crop...</p>
                <p className="mt-2 text-sm text-muted-foreground max-w-xs text-center">
                  Running AI inference, fetching real-time weather and soil data for your location.
                </p>
                <div className="flex items-center gap-4 mt-6">
                  {["Image AI", "Weather", "Soil", "Fusion"].map((step, i) => (
                    <motion.div
                      key={step}
                      initial={{ opacity: 0.3 }}
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1.5, delay: i * 0.4, repeat: Infinity }}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground"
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
                  <div className="h-24 w-24 rounded-3xl gradient-accent flex items-center justify-center mb-6">
                    <Plant size={44} className="text-primary" weight="duotone" />
                  </div>
                  <div className="absolute -top-1 -right-1 h-6 w-6 rounded-full bg-primary/20 flex items-center justify-center">
                    <Lightning size={12} className="text-primary" weight="fill" />
                  </div>
                </div>
                <h3 className="text-lg font-bold text-foreground">
                  Ready to Analyze
                </h3>
                <p className="mt-2 text-sm text-muted-foreground max-w-sm">
                  Upload a crop image and enter your location to get AI-powered stress analysis with weather and soil intelligence.
                </p>
                <div className="flex items-center gap-6 mt-6 text-xs text-muted-foreground">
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
