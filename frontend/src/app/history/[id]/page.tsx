"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, DownloadSimple, Share, CalendarBlank } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
          <div className="h-16 w-16 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
        </div>
        <p className="mt-4 text-sm text-muted-foreground">Loading analysis...</p>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="text-center py-32">
        <div className="h-16 w-16 rounded-2xl bg-destructive/10 flex items-center justify-center mx-auto mb-4">
          <span className="text-2xl">!</span>
        </div>
        <h2 className="text-xl font-bold">Analysis Not Found</h2>
        <p className="mt-2 text-sm text-muted-foreground max-w-xs mx-auto">{error || "The analysis could not be loaded."}</p>
        <Link href="/history" className="mt-6 inline-block">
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
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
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
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold capitalize">{result.crop_name} Analysis</h1>
              <Badge className={`${riskColor.bg} text-white text-[10px] font-semibold`}>
                {result.risk_band}
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
              <CalendarBlank size={12} />
              <span>{new Date(result.created_at).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric" })}</span>
              <span className="text-muted-foreground/40">|</span>
              <span>ID: {id.slice(0, 8)}...</span>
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
