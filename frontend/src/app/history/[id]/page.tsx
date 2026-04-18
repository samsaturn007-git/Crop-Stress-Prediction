"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, DownloadSimple, CalendarBlank, MapPin } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { ResultsDashboard } from "@/components/analyze/results-dashboard";
import { getHistoryById, getReportUrl } from "@/lib/api";
import { RISK_COLORS } from "@/lib/constants";
import type { AnalysisResult } from "@/types";

export default function HistoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getHistoryById(id)
      .then(setResult)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-32">
        <div className="relative">
          <div className="h-20 w-20 rounded-full bg-surface-container-low" />
          <div className="absolute inset-0">
            <svg className="h-20 w-20 animate-spin" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="36" fill="none" stroke="oklch(0.40 0.12 155 / 0.15)" strokeWidth="4" />
              <circle cx="40" cy="40" r="36" fill="none" stroke="oklch(0.40 0.12 155)" strokeWidth="4" strokeLinecap="round" strokeDasharray="60 170" />
            </svg>
          </div>
        </div>
        <p className="mt-5 text-sm text-muted-foreground/60">Loading analysis...</p>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="text-center py-32">
        <div className="h-20 w-20 rounded-3xl bg-destructive/8 flex items-center justify-center mx-auto mb-5">
          <span className="text-2xl text-destructive">!</span>
        </div>
        <h2 className="text-headline text-xl text-foreground">Analysis Not Found</h2>
        <p className="mt-2 text-sm text-muted-foreground/60 max-w-xs mx-auto">{error || "The analysis could not be loaded."}</p>
        <Link href="/history" className="mt-7 inline-block">
          <Button variant="outline" className="gap-2 rounded-xl">
            <ArrowLeft size={14} />
            Back to History
          </Button>
        </Link>
      </div>
    );
  }

  const riskColor = RISK_COLORS[result.risk_band as keyof typeof RISK_COLORS] || RISK_COLORS.Moderate;

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ease: [0.4, 0, 0.2, 1] }}
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          <Link href="/history">
            <Button variant="outline" size="sm" className="gap-2 rounded-xl">
              <ArrowLeft size={14} />
              History
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-headline text-xl text-foreground capitalize">{result.crop_name} Analysis</h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <span className={`h-2.5 w-2.5 rounded-full ${riskColor.bg}`} />
                {result.risk_band}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground/50 mt-1">
              <span className="flex items-center gap-1">
                <CalendarBlank size={11} />
                {new Date(result.created_at).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric" })}
              </span>
              <span className="text-muted-foreground/20">|</span>
              <span className="flex items-center gap-1">
                <MapPin size={11} />
                {result.latitude.toFixed(2)}, {result.longitude.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a href={getReportUrl(id)} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm" className="gap-2 rounded-xl">
              <DownloadSimple size={14} />
              Download PDF
            </Button>
          </a>
        </div>
      </motion.div>

      <ResultsDashboard result={result} />
    </div>
  );
}
