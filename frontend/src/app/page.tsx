"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ChartBar,
  Warning,
  Heartbeat,
  CheckCircle,
  ArrowRight,
  Plant,
  MagnifyingGlass,
  Play,
  TrendUp,
  TrendDown,
  Leaf,
  ShieldCheck,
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
import {
  DateRangePicker,
  presetToDateRange,
  type DatePreset,
} from "@/components/analytics/date-range-picker";
import { useI18n } from "@/i18n";

const fadeIn = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
};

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

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Hero */}
      <motion.div
        {...fadeIn}
        transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
        className="relative overflow-hidden rounded-3xl gradient-primary p-8 md:p-10 text-white"
      >
        <div className="relative z-10 max-w-xl">
          <div className="flex items-center gap-2 mb-3">
            <Leaf size={18} weight="fill" className="text-green-300" />
            <span className="text-label-upper text-green-200/80">CropGuard Platform</span>
          </div>
          <h1 className="text-display text-3xl md:text-4xl">{t("nav.dashboard", "Dashboard")}</h1>
          <p className="text-sm text-white/60 mt-3 max-w-md leading-relaxed">
            Monitor risk, disease patterns, and field health across your operation in real time.
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            <Link href="/analyze">
              <Button size="lg" className="bg-white text-primary hover:bg-white/90 font-semibold gap-2 rounded-xl">
                <MagnifyingGlass size={16} weight="bold" />
                {t("nav.analyze", "New Analysis")}
              </Button>
            </Link>
            <Link href="/demo">
              <Button size="lg" variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 gap-2 rounded-xl">
                <Play size={16} />
                {t("nav.demo", "Demo Scenarios")}
              </Button>
            </Link>
          </div>
        </div>
        <div className="absolute top-0 right-0 w-72 h-72 bg-white/[0.04] rounded-full -translate-y-1/3 translate-x-1/4 blur-sm" />
        <div className="absolute bottom-0 right-32 w-48 h-48 bg-white/[0.04] rounded-full translate-y-1/3" />
      </motion.div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <KpiCard
          label="Total Analyses · 90d"
          value={totalAnalyses.toLocaleString()}
          icon={<ChartBar size={22} weight="duotone" className="text-primary" />}
          loading={loading}
        />
        <KpiCard
          label="Avg Risk · 7d"
          value={avgRiskScore.toFixed(1)}
          icon={<Heartbeat size={22} weight="duotone" className="text-primary" />}
          loading={loading}
          trend={
            avgRiskScore < 40 ? (
              <Tag tone="green" icon={<TrendDown size={12} weight="bold" />}>Low</Tag>
            ) : avgRiskScore < 60 ? (
              <Tag tone="yellow" icon={<TrendUp size={12} weight="bold" />}>Mid</Tag>
            ) : (
              <Tag tone="red" icon={<TrendUp size={12} weight="bold" />}>High</Tag>
            )
          }
        />
        <KpiCard
          label="High Risk · 7d"
          value={String(highRiskCount)}
          icon={<Warning size={22} weight="duotone" className="text-destructive" />}
          loading={loading}
          trend={
            highRiskCount === 0 && totalAnalyses > 0 ? (
              <Tag tone="green" icon={<ShieldCheck size={12} weight="bold" />}>Clear</Tag>
            ) : highRiskCount > 0 ? (
              <Tag tone="red" icon={<Warning size={12} weight="bold" />}>Attention</Tag>
            ) : null
          }
        />
        <KpiCard
          label="System"
          value={systemOnline === null ? "Checking…" : systemOnline ? "Online" : "Offline"}
          icon={
            <CheckCircle
              size={22}
              weight="duotone"
              className={systemOnline ? "text-primary" : systemOnline === false ? "text-destructive" : "text-muted-foreground"}
            />
          }
          loading={false}
          trend={
            systemOnline ? (
              <Tag tone="green">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse-dot" />
                Synced
              </Tag>
            ) : systemOnline === false ? (
              <Tag tone="red">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                Down
              </Tag>
            ) : null
          }
        />
      </div>

      {/* Trend + distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div {...fadeIn} transition={{ delay: 0.1, duration: 0.4 }} className="lg:col-span-2">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-headline text-base">
                    {t("analytics.trend_title", "Risk trend")}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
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
        </motion.div>

        <motion.div {...fadeIn} transition={{ delay: 0.15, duration: 0.4 }}>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-headline text-base">
                {t("analytics.disease_frequency", "Disease frequency")}
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">Top detected diseases</p>
            </CardHeader>
            <CardContent>
              {loading || !distribution ? (
                <div className="h-[260px] animate-shimmer rounded-xl" />
              ) : (
                <DiseaseFrequencyChart diseases={distribution.diseases.slice(0, 8)} />
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Heatmap + Needs attention */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div {...fadeIn} transition={{ delay: 0.2, duration: 0.4 }} className="lg:col-span-2">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-headline text-base">
                    {t("analytics.heatmap", "Field heatmap")}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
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
        </motion.div>

        <motion.div {...fadeIn} transition={{ delay: 0.25, duration: 0.4 }}>
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2.5">
                <Sparkle size={16} weight="fill" className="text-primary" />
                <CardTitle className="text-headline text-base">
                  {t("analytics.needs_attention", "Needs attention")}
                </CardTitle>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">Rising-risk fields</p>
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
        </motion.div>
      </div>

      {/* Empty state hint */}
      {!loading && totalAnalyses === 0 && (
        <motion.div {...fadeIn} transition={{ delay: 0.3, duration: 0.4 }}>
          <Card>
            <CardContent className="pt-6 pb-6 text-center">
              <div className="h-20 w-20 rounded-3xl gradient-accent flex items-center justify-center mx-auto mb-5">
                <Plant size={32} className="text-primary" weight="duotone" />
              </div>
              <h3 className="text-headline text-lg">No analyses yet</h3>
              <p className="text-sm text-muted-foreground mt-1.5 max-w-md mx-auto">
                Run your first analysis to populate the dashboard with live trends, heatmaps, and alerts.
              </p>
              <Link href="/analyze" className="mt-6 inline-block">
                <Button size="lg" className="gap-2 rounded-xl">
                  <MagnifyingGlass size={16} weight="bold" />
                  Start first analysis
                </Button>
              </Link>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon,
  loading,
  trend,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  loading: boolean;
  trend?: React.ReactNode;
}) {
  return (
    <motion.div {...fadeIn} transition={{ duration: 0.4 }}>
      <Card className="card-hover">
        <CardContent className="pt-5 pb-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-label-upper text-muted-foreground/70">{label}</p>
              <div className="flex items-baseline gap-2 mt-2.5">
                <p className="text-display text-3xl text-foreground">
                  {loading ? (
                    <span className="inline-block w-14 h-9 animate-shimmer rounded-lg" />
                  ) : (
                    value
                  )}
                </p>
                {!loading && trend}
              </div>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/8">
              {icon}
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function Tag({
  tone,
  children,
  icon,
}: {
  tone: "green" | "yellow" | "red";
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  const color =
    tone === "green" ? "text-green-600" : tone === "yellow" ? "text-yellow-600" : "text-red-500";
  return (
    <span className={`flex items-center gap-1 text-xs font-semibold ${color}`}>
      {icon}
      {children}
    </span>
  );
}
