"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Warning,
  CheckCircle,
  ArrowRight,
  MagnifyingGlass,
  Play,
  TrendUp,
  TrendDown,
  Sparkle,
} from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  getAnalyticsSummary,
  getDiseaseTrends,
  getRiskDistribution,
  getFieldHeatmap,
  getNeedsAttention,
  checkHealth,
  type AnalyticsSummary,
  type DiseaseTrends,
  type RiskDistribution,
  type FieldHeatmap as FieldHeatmapPayload,
  type NeedsAttentionEntry,
} from "@/lib/api";
import { RiskTrendChart } from "@/components/analytics/risk-trend-chart";
import { DiseaseFrequencyChart } from "@/components/analytics/disease-frequency-chart";
import { FieldHeatmap } from "@/components/analytics/field-heatmap";
import { NeedsAttention } from "@/components/analytics/needs-attention";
import { KpiSparkline } from "@/components/analytics/kpi-sparkline";
import { RiskBandDonut } from "@/components/analytics/risk-band-donut";
import { DiseaseStackChart } from "@/components/analytics/disease-stack-chart";
import { SeverityGauge } from "@/components/analytics/severity-gauge";
import { CadenceHeatstrip } from "@/components/analytics/cadence-heatstrip";
import { CoverageRing } from "@/components/analytics/coverage-ring";
import {
  DateRangePicker,
  presetToDateRange,
  type DatePreset,
} from "@/components/analytics/date-range-picker";
import { Eyebrow, LiveDot, Pill, PageHead } from "@/components/ui/primitives";
import { useI18n } from "@/i18n";

export default function DashboardPage() {
  const { t } = useI18n();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [trends, setTrends] = useState<DiseaseTrends | null>(null);
  const [distribution, setDistribution] = useState<RiskDistribution | null>(null);
  const [heatmap, setHeatmap] = useState<FieldHeatmapPayload | null>(null);
  const [attention, setAttention] = useState<NeedsAttentionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [systemOnline, setSystemOnline] = useState<boolean | null>(null);
  const [preset, setPreset] = useState<DatePreset>("90d");

  const loadDashboard = useCallback(async () => {
    const { from, to } = presetToDateRange(preset);
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        getAnalyticsSummary(),
        getDiseaseTrends({ from, to }),
        getRiskDistribution({ period_days: parseInt(preset, 10) }),
        getFieldHeatmap(),
        getNeedsAttention(5),
        checkHealth(),
      ]);
      const [s, tr, dist, hm, att, health] = results;
      if (s.status === "fulfilled") setSummary(s.value);
      if (tr.status === "fulfilled") setTrends(tr.value);
      if (dist.status === "fulfilled") setDistribution(dist.value);
      if (hm.status === "fulfilled") setHeatmap(hm.value);
      if (att.status === "fulfilled") setAttention(att.value.fields);
      setSystemOnline(health.status === "fulfilled");
    } finally {
      setLoading(false);
    }
  }, [preset]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const totalAnalyses = summary?.total_90d ?? 0;
  const avgRiskScore = summary?.avg_risk_7d ?? summary?.avg_risk_90d ?? 0;
  const highRiskCount = summary?.high_risk_7d ?? 0;

  // Last 14 days sparkline slices
  const sparkSeries = (trends?.series ?? []).slice(-14);
  const sparkTotals = sparkSeries.map((s) => s.total);
  const sparkRisk = sparkSeries.map((s) => s.avg_risk);
  const sparkHigh = sparkSeries.map((s) =>
    s.avg_risk >= 60 ? s.total : Math.round(s.total * 0.1),
  );

  // Field coverage: fields that appear in the heatmap with analyses
  const fieldsCovered = (heatmap?.fields ?? []).filter((f) => f.analysis_count > 0).length;
  const fieldsTotal = heatmap?.fields.length ?? 0;

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="page animate-in" style={{ padding: 0 }}>
      <PageHead
        eyebrow={
          <span className="inline-flex items-center gap-2">
            <LiveDot />
            <span>Field Instrument · {today}</span>
          </span>
        }
        title={t("nav.dashboard", "Dashboard")}
        sub="Risk, disease pressure, and field health across your operation — recalibrated every hour."
        actions={
          <>
            <Link href="/demo">
              <Button variant="ghost" size="sm">
                <Play size={14} />
                {t("nav.demo", "Demo")}
              </Button>
            </Link>
            <Link href="/analyze">
              <Button variant="default" size="sm">
                <MagnifyingGlass size={14} weight="bold" />
                {t("nav.analyze", "New Analysis")}
              </Button>
            </Link>
          </>
        }
      />

      {/* KPI strip — editorial, borderless, separated by rules */}
      <section
        className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-rule bg-rule md:grid-cols-4 animate-in"
        style={{ marginBottom: "var(--gap)" }}
      >
        <KpiCell
          eyebrow="Analyses · 90d"
          value={totalAnalyses.toLocaleString()}
          loading={loading}
          spark={sparkTotals}
          sparkTone="ink"
        />
        <KpiCell
          eyebrow="Avg risk · 7d"
          value={avgRiskScore.toFixed(1)}
          loading={loading}
          spark={sparkRisk}
          sparkTone={avgRiskScore >= 60 ? "heat" : "moss"}
          trend={
            avgRiskScore < 40 ? (
              <Trend tone="low" icon={<TrendDown size={11} weight="bold" />}>Low</Trend>
            ) : avgRiskScore < 60 ? (
              <Trend tone="mod" icon={<TrendUp size={11} weight="bold" />}>Mid</Trend>
            ) : (
              <Trend tone="high" icon={<TrendUp size={11} weight="bold" />}>High</Trend>
            )
          }
        />
        <KpiCell
          eyebrow="High risk · 7d"
          value={String(highRiskCount)}
          loading={loading}
          spark={sparkHigh}
          sparkTone="heat"
          trend={
            highRiskCount === 0 && totalAnalyses > 0 ? (
              <Trend tone="low" icon={<CheckCircle size={11} weight="bold" />}>Clear</Trend>
            ) : highRiskCount > 0 ? (
              <Trend tone="high" icon={<Warning size={11} weight="bold" />}>Attention</Trend>
            ) : null
          }
        />
        <KpiCell
          eyebrow="System"
          value={systemOnline === null ? "—" : systemOnline ? "Online" : "Offline"}
          loading={false}
          trend={
            systemOnline ? (
              <Pill tone="low" mono>
                <LiveDot />
                Synced
              </Pill>
            ) : systemOnline === false ? (
              <Pill tone="high" mono>
                <span className="status-dot open" style={{ marginRight: 0 }} />
                Down
              </Pill>
            ) : null
          }
        />
      </section>

      {/* Composition row — risk band donut + severity percentile gauge + coverage ring */}
      <div
        className="grid grid-cols-1 gap-5 lg:grid-cols-3"
        style={{ marginBottom: "var(--gap)" }}
      >
        <Card>
          <CardHeader className="pb-2">
            <Eyebrow className="mb-1">A · Risk bands</Eyebrow>
            <CardTitle>Distribution</CardTitle>
            <p className="mt-1 text-[12.5px] text-ink-3">
              Analyses by severity band ({preset})
            </p>
          </CardHeader>
          <CardContent>
            {loading || !distribution ? (
              <div className="h-[200px] animate-shimmer rounded-xl" />
            ) : (
              <RiskBandDonut bands={distribution.bands} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <Eyebrow className="mb-1">B · Severity</Eyebrow>
            <CardTitle>Lesion percentiles</CardTitle>
            <p className="mt-1 text-[12.5px] text-ink-3">
              Distribution of affected leaf area
            </p>
          </CardHeader>
          <CardContent>
            {loading || !distribution ? (
              <div className="h-[180px] animate-shimmer rounded-xl" />
            ) : (
              <SeverityGauge
                p50={distribution.severity_percentiles.p50}
                p90={distribution.severity_percentiles.p90}
                p99={distribution.severity_percentiles.p99}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <Eyebrow className="mb-1">C · Coverage</Eyebrow>
            <CardTitle>Operation reach</CardTitle>
            <p className="mt-1 text-[12.5px] text-ink-3">
              Fields & farms under monitoring
            </p>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-[160px] animate-shimmer rounded-xl" />
            ) : (
              <CoverageRing
                fieldsCovered={fieldsCovered}
                fieldsTotal={Math.max(fieldsTotal, summary?.field_count ?? 0)}
                farmsTotal={summary?.farm_count ?? 0}
                analyses7d={summary?.total_7d ?? 0}
                analyses90d={summary?.total_90d ?? 0}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Trend + distribution */}
      <div
        className="grid grid-cols-1 gap-5 lg:grid-cols-3"
        style={{ marginBottom: "var(--gap)" }}
      >
        <div className="lg:col-span-2">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Eyebrow className="mb-1">01 · Risk trajectory</Eyebrow>
                  <CardTitle>{t("analytics.trend_title", "Risk trend")}</CardTitle>
                  <p className="mt-1 text-[12.5px] text-ink-3">
                    Average risk score and analysis volume by day
                  </p>
                </div>
                <DateRangePicker value={preset} onChange={setPreset} />
              </div>
            </CardHeader>
            <CardContent>
              {loading || !trends ? (
                <div className="h-[280px] animate-shimmer rounded-xl" />
              ) : (
                <RiskTrendChart series={trends.series} />
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="pb-2">
            <Eyebrow className="mb-1">02 · Composition</Eyebrow>
            <CardTitle>
              {t("analytics.disease_frequency", "Disease frequency")}
            </CardTitle>
            <p className="mt-1 text-[12.5px] text-ink-3">Top detected diseases</p>
          </CardHeader>
          <CardContent>
            {loading || !distribution ? (
              <div className="h-[260px] animate-shimmer rounded-xl" />
            ) : (
              <DiseaseFrequencyChart diseases={distribution.diseases.slice(0, 8)} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Stacked disease area */}
      <div style={{ marginBottom: "var(--gap)" }}>
        <Card>
          <CardHeader className="pb-2">
            <Eyebrow className="mb-1">03 · Disease pressure</Eyebrow>
            <CardTitle>Stacked daily detections</CardTitle>
            <p className="mt-1 text-[12.5px] text-ink-3">
              Top 4 diseases over time — the shape shows what&apos;s driving risk
            </p>
          </CardHeader>
          <CardContent>
            {loading || !trends ? (
              <div className="h-[260px] animate-shimmer rounded-xl" />
            ) : (
              <DiseaseStackChart series={trends.series} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Heatmap + Needs attention */}
      <div
        className="grid grid-cols-1 gap-5 lg:grid-cols-3"
        style={{ marginBottom: "var(--gap)" }}
      >
        <div className="lg:col-span-2">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Eyebrow className="mb-1">04 · Field map</Eyebrow>
                  <CardTitle>{t("analytics.heatmap", "Field heatmap")}</CardTitle>
                  <p className="mt-1 text-[12.5px] text-ink-3">
                    Current risk per field (30-day rolling)
                  </p>
                </div>
                <Link href="/farms">
                  <Button variant="ghost" size="sm" className="gap-1.5 text-xs">
                    Manage <ArrowRight size={12} />
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {loading || !heatmap ? (
                <div className="h-40 animate-shimmer rounded-xl" />
              ) : (
                <FieldHeatmap fields={heatmap.fields} />
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Sparkle size={14} weight="fill" className="text-moss" />
              <Eyebrow>05 · Priority</Eyebrow>
            </div>
            <CardTitle className="mt-1">
              {t("analytics.needs_attention", "Needs attention")}
            </CardTitle>
            <p className="mt-1 text-[12.5px] text-ink-3">Rising-risk fields</p>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 animate-shimmer rounded-xl" />
                ))}
              </div>
            ) : (
              <NeedsAttention entries={attention} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Cadence heatstrip */}
      <div>
        <Card>
          <CardHeader className="pb-2">
            <Eyebrow className="mb-1">06 · Cadence</Eyebrow>
            <CardTitle>Activity calendar</CardTitle>
            <p className="mt-1 text-[12.5px] text-ink-3">
              Daily analysis volume over the last 12 weeks — hue reflects avg risk
            </p>
          </CardHeader>
          <CardContent>
            {loading || !trends ? (
              <div className="h-[160px] animate-shimmer rounded-xl" />
            ) : (
              <CadenceHeatstrip series={trends.series} weeks={12} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Empty state */}
      {!loading && totalAnalyses === 0 && (
        <Card style={{ marginTop: "var(--gap)" }}>
          <CardContent className="py-10 text-center">
            <Eyebrow className="mb-3">Start here</Eyebrow>
            <h3 className="text-display text-[28px] text-ink">No analyses yet</h3>
            <p className="mx-auto mt-3 max-w-md text-[13.5px] text-ink-3">
              Run your first analysis to populate the dashboard with live trends,
              heatmaps, and alerts.
            </p>
            <Link href="/analyze" className="mt-6 inline-block">
              <Button size="lg" className="gap-1.5">
                <MagnifyingGlass size={14} weight="bold" />
                Start first analysis
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/* ———————————————— KPI cell (cropguard editorial) ———————————————— */

function KpiCell({
  eyebrow,
  value,
  loading,
  trend,
  spark,
  sparkTone = "moss",
}: {
  eyebrow: string;
  value: string;
  loading: boolean;
  trend?: React.ReactNode;
  spark?: number[];
  sparkTone?: "moss" | "heat" | "ink";
}) {
  return (
    <div className="flex flex-col gap-3 bg-card p-5">
      <Eyebrow>{eyebrow}</Eyebrow>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-[38px] font-medium leading-none tracking-[-0.03em] text-ink tnum">
          {loading ? (
            <span className="inline-block h-9 w-16 animate-shimmer rounded-md" />
          ) : (
            value
          )}
        </span>
        {!loading && trend}
      </div>
      {!loading && spark && spark.length >= 2 ? (
        <div className="-mx-1 mt-auto">
          <KpiSparkline data={spark} tone={sparkTone} height={32} />
        </div>
      ) : (
        <div className="h-[32px]" />
      )}
    </div>
  );
}

/* ———————————————— Trend pill (uses cropguard pill tones) ———————————————— */

function Trend({
  tone,
  children,
  icon,
}: {
  tone: "low" | "mod" | "high";
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <Pill tone={tone} mono>
      {icon}
      {children}
    </Pill>
  );
}
