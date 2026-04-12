"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ChartBar,
  Warning,
  Heartbeat,
  CheckCircle,
  ArrowRight,
  ArrowUpRight,
  Plant,
  MagnifyingGlass,
  Play,
  Lightning,
  TrendUp,
  TrendDown,
  Leaf,
  ShieldCheck,
  CloudSun,
  Drop,
} from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getHistory, checkHealth, getImageUrl } from "@/lib/api";
import { RISK_COLORS } from "@/lib/constants";
import type { HistorySummary } from "@/types";

const fadeIn = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

export default function DashboardPage() {
  const [analyses, setAnalyses] = useState<HistorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [systemOnline, setSystemOnline] = useState<boolean | null>(null);

  useEffect(() => {
    Promise.allSettled([
      getHistory().then((data) => setAnalyses(data.analyses)),
      checkHealth().then(() => setSystemOnline(true)).catch(() => setSystemOnline(false)),
    ]).finally(() => setLoading(false));
  }, []);

  const totalAnalyses = analyses.length;
  const avgRiskScore =
    totalAnalyses > 0
      ? analyses.reduce((sum, a) => sum + a.risk_score, 0) / totalAnalyses
      : 0;
  const highRiskCount = analyses.filter(
    (a) => a.risk_band === "High" || a.risk_band === "Severe",
  ).length;
  const lowRiskCount = analyses.filter((a) => a.risk_band === "Low").length;

  // Risk distribution
  const riskDistribution = {
    Low: analyses.filter((a) => a.risk_band === "Low").length,
    Moderate: analyses.filter((a) => a.risk_band === "Moderate").length,
    High: analyses.filter((a) => a.risk_band === "High").length,
    Severe: analyses.filter((a) => a.risk_band === "Severe").length,
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Welcome Banner */}
      <motion.div
        {...fadeIn}
        transition={{ duration: 0.4 }}
        className="relative overflow-hidden rounded-2xl gradient-primary p-6 md:p-8 text-white"
      >
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-2">
            <Leaf size={20} weight="fill" className="text-green-300" />
            <span className="text-xs font-semibold uppercase tracking-wider text-green-200">CropGuard Platform</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
            Crop Stress Analysis Dashboard
          </h1>
          <p className="text-sm text-white/70 mt-2 max-w-lg">
            Monitor your crop health, analyze stress patterns, and get actionable recommendations powered by AI, weather, and soil intelligence.
          </p>
          <div className="flex flex-wrap gap-3 mt-5">
            <Link href="/analyze">
              <Button size="sm" className="bg-white text-primary hover:bg-white/90 font-semibold gap-2 rounded-xl">
                <MagnifyingGlass size={16} weight="bold" />
                New Analysis
              </Button>
            </Link>
            <Link href="/demo">
              <Button size="sm" variant="outline" className="border-white/30 text-white hover:bg-white/10 gap-2 rounded-xl">
                <Play size={16} />
                View Demos
              </Button>
            </Link>
          </div>
        </div>
        {/* Decorative elements */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/3" />
        <div className="absolute bottom-0 right-24 w-40 h-40 bg-white/5 rounded-full translate-y-1/2" />
      </motion.div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div {...fadeIn} transition={{ delay: 0.1 }}>
          <Card className="card-hover border-0 shadow-sm">
            <CardContent className="pt-5 pb-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Analyses</p>
                  <div className="flex items-baseline gap-2 mt-2">
                    <p className="text-3xl font-bold">
                      {loading ? (
                        <span className="inline-block w-12 h-8 animate-shimmer rounded" />
                      ) : totalAnalyses}
                    </p>
                    {!loading && totalAnalyses > 0 && (
                      <span className="flex items-center gap-0.5 text-xs font-medium text-primary">
                        <TrendUp size={12} weight="bold" />
                        Active
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                  <ChartBar size={22} className="text-primary" weight="bold" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...fadeIn} transition={{ delay: 0.15 }}>
          <Card className="card-hover border-0 shadow-sm">
            <CardContent className="pt-5 pb-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Avg Risk Score</p>
                  <div className="flex items-baseline gap-2 mt-2">
                    <p className="text-3xl font-bold">
                      {loading ? (
                        <span className="inline-block w-12 h-8 animate-shimmer rounded" />
                      ) : avgRiskScore.toFixed(1)}
                    </p>
                    {!loading && avgRiskScore > 0 && (
                      <span className={`flex items-center gap-0.5 text-xs font-medium ${avgRiskScore < 40 ? "text-green-600" : avgRiskScore < 60 ? "text-yellow-600" : "text-red-500"}`}>
                        {avgRiskScore < 40 ? <TrendDown size={12} weight="bold" /> : <TrendUp size={12} weight="bold" />}
                        {avgRiskScore < 40 ? "Low" : avgRiskScore < 60 ? "Mid" : "High"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent">
                  <Heartbeat size={22} className="text-primary" weight="bold" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...fadeIn} transition={{ delay: 0.2 }}>
          <Card className="card-hover border-0 shadow-sm">
            <CardContent className="pt-5 pb-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">High Risk Alerts</p>
                  <div className="flex items-baseline gap-2 mt-2">
                    <p className="text-3xl font-bold">
                      {loading ? (
                        <span className="inline-block w-12 h-8 animate-shimmer rounded" />
                      ) : highRiskCount}
                    </p>
                    {!loading && highRiskCount > 0 && (
                      <span className="flex items-center gap-0.5 text-xs font-medium text-red-500">
                        <Warning size={12} weight="bold" />
                        Needs attention
                      </span>
                    )}
                    {!loading && highRiskCount === 0 && totalAnalyses > 0 && (
                      <span className="flex items-center gap-0.5 text-xs font-medium text-green-600">
                        <ShieldCheck size={12} weight="bold" />
                        All clear
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-destructive/10">
                  <Warning size={22} className="text-destructive" weight="bold" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...fadeIn} transition={{ delay: 0.25 }}>
          <Card className="card-hover border-0 shadow-sm">
            <CardContent className="pt-5 pb-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">System Status</p>
                  <div className="flex items-baseline gap-2 mt-2">
                    <p className="text-xl font-bold">
                      {systemOnline === null
                        ? "Checking..."
                        : systemOnline
                          ? "Online"
                          : "Offline"}
                    </p>
                    {systemOnline && (
                      <span className="flex items-center gap-1 text-xs font-medium text-green-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse-dot" />
                        Live
                      </span>
                    )}
                    {systemOnline === false && (
                      <span className="flex items-center gap-1 text-xs font-medium text-red-500">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                        Down
                      </span>
                    )}
                  </div>
                </div>
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                    systemOnline
                      ? "bg-primary/10"
                      : systemOnline === false
                        ? "bg-destructive/10"
                        : "bg-muted"
                  }`}
                >
                  <CheckCircle
                    size={22}
                    weight="bold"
                    className={
                      systemOnline
                        ? "text-primary"
                        : systemOnline === false
                          ? "text-destructive"
                          : "text-muted-foreground"
                    }
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Analyses */}
        <motion.div {...fadeIn} transition={{ delay: 0.3 }} className="lg:col-span-2">
          <Card className="border-0 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base font-semibold">Recent Analyses</CardTitle>
                  {totalAnalyses > 0 && (
                    <Badge variant="secondary" className="text-[10px] font-semibold">
                      {totalAnalyses}
                    </Badge>
                  )}
                </div>
                {totalAnalyses > 0 && (
                  <Link href="/history">
                    <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-primary hover:text-primary">
                      View All
                      <ArrowRight size={12} />
                    </Button>
                  </Link>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="h-11 w-11 animate-shimmer rounded-xl shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 animate-shimmer rounded w-1/3" />
                        <div className="h-3 animate-shimmer rounded w-1/4" />
                      </div>
                      <div className="h-6 w-16 animate-shimmer rounded-full" />
                    </div>
                  ))}
                </div>
              ) : analyses.length === 0 ? (
                <div className="text-center py-12">
                  <div className="h-16 w-16 rounded-2xl gradient-accent flex items-center justify-center mx-auto mb-4">
                    <Plant size={28} className="text-primary" weight="duotone" />
                  </div>
                  <h3 className="text-base font-semibold text-foreground">
                    No analyses yet
                  </h3>
                  <p className="text-sm text-muted-foreground mt-1 max-w-xs mx-auto">
                    Start your first crop stress analysis to see insights and results here.
                  </p>
                  <Link href="/analyze" className="mt-5 inline-block">
                    <Button size="sm" className="gap-2 rounded-xl">
                      <Lightning size={14} weight="bold" />
                      Start First Analysis
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {analyses.slice(0, 5).map((a, i) => {
                    const riskColor =
                      RISK_COLORS[a.risk_band as keyof typeof RISK_COLORS] ||
                      RISK_COLORS.Moderate;
                    return (
                      <motion.div
                        key={a.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.3 + i * 0.05 }}
                      >
                        <Link href={`/history/${a.id}`}>
                          <div className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-muted/60 transition-all cursor-pointer group">
                            <div className="h-11 w-11 rounded-xl overflow-hidden bg-muted shrink-0 ring-1 ring-border">
                              <img
                                src={getImageUrl(a.image_path)}
                                alt={a.crop_name}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display = "none";
                                }}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold capitalize">
                                {a.crop_name}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {new Date(a.created_at).toLocaleDateString("en-US", {
                                  month: "short", day: "numeric", year: "numeric"
                                })}
                              </p>
                            </div>
                            <Badge
                              className={`${riskColor.bg} text-white text-[10px] font-semibold px-2.5`}
                            >
                              {a.risk_band}
                            </Badge>
                            <span
                              className="text-lg font-bold tabular-nums w-8 text-right"
                              style={{ color: riskColor.hex }}
                            >
                              {a.risk_score.toFixed(0)}
                            </span>
                            <ArrowUpRight size={14} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                          </div>
                        </Link>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Risk Distribution */}
          {totalAnalyses > 0 && !loading && (
            <motion.div {...fadeIn} transition={{ delay: 0.35 }}>
              <Card className="border-0 shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold">Risk Distribution</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(["Low", "Moderate", "High", "Severe"] as const).map((band) => {
                    const count = riskDistribution[band];
                    const percentage = totalAnalyses > 0 ? (count / totalAnalyses) * 100 : 0;
                    const color = RISK_COLORS[band];
                    return (
                      <div key={band}>
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <div className={`h-2.5 w-2.5 rounded-full ${color.bg}`} />
                            <span className="text-xs font-medium">{band}</span>
                          </div>
                          <span className="text-xs text-muted-foreground font-medium">{count} ({percentage.toFixed(0)}%)</span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${percentage}%` }}
                            transition={{ duration: 0.8, delay: 0.5 }}
                            className={`h-full rounded-full ${color.bg}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* Quick Actions */}
          <motion.div {...fadeIn} transition={{ delay: 0.4 }}>
            <Card className="border-0 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                <Link href="/analyze" className="block">
                  <Button className="w-full justify-start gap-3 rounded-xl" size="lg">
                    <MagnifyingGlass size={18} weight="bold" />
                    New Analysis
                    <ArrowRight size={14} className="ml-auto opacity-60" />
                  </Button>
                </Link>
                <Link href="/demo" className="block">
                  <Button
                    variant="outline"
                    className="w-full justify-start gap-3 rounded-xl"
                    size="lg"
                  >
                    <Play size={18} />
                    View Demo Scenarios
                    <ArrowRight size={14} className="ml-auto opacity-40" />
                  </Button>
                </Link>
                <Link href="/history" className="block">
                  <Button
                    variant="outline"
                    className="w-full justify-start gap-3 rounded-xl"
                    size="lg"
                  >
                    <ChartBar size={18} />
                    Analysis History
                    <ArrowRight size={14} className="ml-auto opacity-40" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </motion.div>

          {/* Platform Capabilities */}
          <motion.div {...fadeIn} transition={{ delay: 0.45 }}>
            <Card className="border-0 shadow-sm overflow-hidden">
              <div className="gradient-accent p-4">
                <p className="text-xs font-semibold text-primary uppercase tracking-wider mb-3">
                  Platform Capabilities
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
                      <Plant size={14} className="text-primary" weight="fill" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">38+</p>
                      <p className="text-[10px] text-muted-foreground">Disease Classes</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
                      <Leaf size={14} className="text-primary" weight="fill" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">14+</p>
                      <p className="text-[10px] text-muted-foreground">Crop Species</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
                      <CloudSun size={14} className="text-primary" weight="fill" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">7 Day</p>
                      <p className="text-[10px] text-muted-foreground">Forecast</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
                      <Drop size={14} className="text-primary" weight="fill" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">8</p>
                      <p className="text-[10px] text-muted-foreground">Soil Properties</p>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
