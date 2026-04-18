"use client";

import { use, useEffect, useState } from "react";
import { ResultsDashboard } from "@/components/analyze/results-dashboard";
import { fetchPublicAnalysis } from "@/lib/api";
import type { AnalysisResult } from "@/types";

export default function PublicSharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPublicAnalysis(token)
      .then(res => setAnalysis(res.analysis))
      .catch(e => setError(e instanceof Error ? e.message : "Not found"));
  }, [token]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="text-center space-y-2">
          <h1 className="font-heading text-xl">Share link unavailable</h1>
          <p className="text-sm text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }
  if (!analysis) {
    return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
  }
  return (
    <div className="min-h-screen bg-surface">
      <div className="border-b border-foreground/5 bg-surface-container-lowest">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between">
          <p className="text-sm font-medium">CropGuard · Shared analysis</p>
          <p className="text-xs text-muted-foreground">Read-only view</p>
        </div>
      </div>
      <div className="max-w-5xl mx-auto p-6 md:p-8">
        <ResultsDashboard result={analysis} />
      </div>
    </div>
  );
}
