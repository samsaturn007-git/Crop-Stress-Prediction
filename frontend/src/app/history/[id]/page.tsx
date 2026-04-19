"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { ArrowLeft, DownloadSimple, CalendarBlank, MapPin } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { ResultsDashboard } from "@/components/analyze/results-dashboard";
import { Pill, PageHead, pillToneForBand } from "@/components/ui/primitives";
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
          <div className="h-20 w-20 rounded-full bg-paper-dim" />
          <div className="absolute inset-0">
            <svg className="h-20 w-20 animate-spin" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="36" fill="none" stroke="oklch(0.40 0.12 155 / 0.15)" strokeWidth="4" />
              <circle cx="40" cy="40" r="36" fill="none" stroke="oklch(0.40 0.12 155)" strokeWidth="4" strokeLinecap="round" strokeDasharray="60 170" />
            </svg>
          </div>
        </div>
        <p className="mt-5 text-sm text-ink-3">Loading analysis...</p>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="text-center py-32">
        <div className="h-20 w-20 rounded-3xl bg-destructive/8 flex items-center justify-center mx-auto mb-5">
          <span className="text-2xl text-destructive">!</span>
        </div>
        <h2 className="text-headline text-xl text-ink">Analysis Not Found</h2>
        <p className="mt-2 text-sm text-ink-3 max-w-xs mx-auto">{error || "The analysis could not be loaded."}</p>
        <Link href="/history" className="mt-7 inline-block">
          <Button variant="outline" className="gap-2 rounded-xl">
            <ArrowLeft size={14} />
            Back to History
          </Button>
        </Link>
      </div>
    );
  }

  const riskColor =
    RISK_COLORS[result.risk_band as keyof typeof RISK_COLORS] ||
    RISK_COLORS.Moderate;
  const dateLabel = new Date(result.created_at).toLocaleDateString("en-US", {
    weekday: "short",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="page animate-in" style={{ padding: 0 }}>
      <PageHead
        eyebrow={
          <span
            className="inline-flex items-center gap-3"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            <span className="inline-flex items-center gap-1">
              <CalendarBlank size={11} />
              {dateLabel}
            </span>
            <span style={{ color: "var(--ink-4)" }}>·</span>
            <span className="inline-flex items-center gap-1">
              <MapPin size={11} />
              {result.latitude.toFixed(2)}, {result.longitude.toFixed(2)}
            </span>
          </span>
        }
        title={
          <span className="capitalize inline-flex items-center gap-3">
            {result.crop_name} analysis
            <Pill
              tone={pillToneForBand(
                result.risk_band as "Low" | "Moderate" | "High" | "Severe",
              )}
              mono
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: riskColor.hex }}
              />
              {result.risk_band}
            </Pill>
          </span>
        }
        actions={
          <>
            <Link href="/history">
              <Button variant="outline" size="sm">
                <ArrowLeft size={14} />
                History
              </Button>
            </Link>
            <a
              href={getReportUrl(id)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button variant="outline" size="sm">
                <DownloadSimple size={14} />
                Download PDF
              </Button>
            </a>
          </>
        }
      />

      <ResultsDashboard result={result} />
    </div>
  );
}
