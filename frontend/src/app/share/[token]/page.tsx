"use client";

import { use, useEffect, useState } from "react";
import { ResultsDashboard } from "@/components/analyze/results-dashboard";
import { Eyebrow } from "@/components/ui/primitives";
import { fetchPublicAnalysis } from "@/lib/api";
import type { AnalysisResult } from "@/types";

export default function PublicSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPublicAnalysis(token)
      .then((res) => setAnalysis(res.analysis))
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Not found"),
      );
  }, [token]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-paper">
        <div className="text-center space-y-3">
          <Eyebrow>Shared analysis</Eyebrow>
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 500,
              fontSize: 24,
            }}
          >
            Share link unavailable
          </h1>
          <p className="text-sm text-ink-3">{error}</p>
        </div>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="p-8 text-sm text-ink-3 bg-paper min-h-screen">
        Loading…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper">
      <div
        style={{
          background: "var(--paper-dim)",
          borderBottom: "1px solid var(--rule)",
        }}
      >
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="grid h-7 w-7 place-items-center rounded-lg text-white"
              style={{
                background: "var(--moss)",
                fontFamily: "var(--font-display)",
                fontWeight: 600,
                fontSize: 14,
              }}
              aria-hidden
            >
              ◐
            </div>
            <p
              className="text-sm font-medium text-ink"
              style={{ fontFamily: "var(--font-display)" }}
            >
              CropGuard · shared analysis
            </p>
          </div>
          <Eyebrow>Read-only view</Eyebrow>
        </div>
      </div>
      <div className="page max-w-5xl mx-auto p-6 md:p-8">
        <ResultsDashboard result={analysis} />
      </div>
    </div>
  );
}
