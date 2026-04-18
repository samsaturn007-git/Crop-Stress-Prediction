"use client";

import { Suspense, useCallback, useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  ClockCounterClockwise,
  ArrowRight,
  MagnifyingGlass,
  GridFour,
  Rows,
  Lightning,
  Export,
  Plus,
  ArrowUpRight,
  X,
} from "@phosphor-icons/react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getHistory, getImageUrl, listFarms, listFields, type Farm, type Field } from "@/lib/api";
import { RISK_COLORS } from "@/lib/constants";
import { useAuth } from "@/providers/auth-provider";
import type { HistorySummary } from "@/types";

type ViewMode = "table" | "grid";
type SortBy = "date" | "risk" | "crop";

function HistoryInner() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const fieldFilter = params.get("field") || "";

  const [analyses, setAnalyses] = useState<HistorySummary[]>([]);
  const [fields, setFields] = useState<Array<Field & { farm_name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterBand, setFilterBand] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortBy>("date");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getHistory(fieldFilter ? { field_id: fieldFilter } : undefined);
      setAnalyses(data.analyses);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [fieldFilter]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!user) {
      setFields([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { farms } = await listFarms();
        const lists = await Promise.all(
          farms.map(async (f: Farm) => {
            const { fields: fs } = await listFields(f.id);
            return fs.map((x) => ({ ...x, farm_name: f.name }));
          }),
        );
        if (!cancelled) setFields(lists.flat());
      } catch {
        /* empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  function setFieldFilter(id: string) {
    const q = new URLSearchParams(params.toString());
    if (id) q.set("field", id);
    else q.delete("field");
    router.replace(`/history${q.toString() ? `?${q}` : ""}`);
  }

  const activeField = fields.find((f) => f.id === fieldFilter);

  const filteredAnalyses = useMemo(() => {
    let result = analyses;

    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (a) =>
          a.crop_name.toLowerCase().includes(q) ||
          (a.top_prediction && a.top_prediction.toLowerCase().includes(q))
      );
    }

    if (filterBand !== "all") {
      result = result.filter((a) => a.risk_band === filterBand);
    }

    if (sortBy === "risk") {
      result = [...result].sort((a, b) => b.risk_score - a.risk_score);
    } else if (sortBy === "crop") {
      result = [...result].sort((a, b) => a.crop_name.localeCompare(b.crop_name));
    }

    return result;
  }, [analyses, search, filterBand, sortBy]);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-headline text-2xl text-foreground">Analysis History</h1>
          <p className="mt-1.5 text-sm text-muted-foreground/70">
            Complete repository of historical crop diagnostic reports, satellite stress assessments, and automated field inspections.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="gap-2">
            <Export size={14} />
            Export Archive
          </Button>
          <Link href="/analyze">
            <Button size="sm" className="gap-2">
              <Plus size={14} weight="bold" />
              New Analysis
            </Button>
          </Link>
        </div>
      </div>

      {/* Field filter */}
      {(user && fields.length > 0) || activeField ? (
        <div className="flex items-center gap-2">
          <select
            value={fieldFilter}
            onChange={(e) => setFieldFilter(e.target.value)}
            className="rounded-xl bg-surface-container-lowest px-3 py-2.5 text-xs font-medium text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-[var(--shadow-ambient)] cursor-pointer"
          >
            <option value="">All fields</option>
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.farm_name} — {f.name}
              </option>
            ))}
          </select>
          {activeField && (
            <button
              type="button"
              onClick={() => setFieldFilter("")}
              className="flex items-center gap-1 text-xs text-primary font-semibold hover:underline"
            >
              <X size={11} />
              Clear field filter
            </button>
          )}
        </div>
      ) : null}

      {/* Search, Filter, Sort Bar */}
      {analyses.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ease: [0.4, 0, 0.2, 1] }}
          className="flex flex-col sm:flex-row gap-3"
        >
          {/* Search */}
          <div className="relative flex-1">
            <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/50" />
            <input
              type="text"
              placeholder="Search by crop name or prediction..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl bg-surface-container-lowest pl-10 pr-4 py-2.5 text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-[var(--shadow-ambient)] transition-all duration-200"
            />
          </div>

          {/* Filter */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-xl bg-surface-container-lowest p-1 shadow-[var(--shadow-ambient)]">
              {["all", "Low", "Moderate", "High", "Severe"].map((band) => (
                <button
                  key={band}
                  onClick={() => setFilterBand(band)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 ${
                    filterBand === band
                      ? "gradient-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground/60 hover:text-foreground hover:bg-surface-container-low"
                  }`}
                >
                  {band === "all" ? "All" : band}
                </button>
              ))}
            </div>

            {/* Sort */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="rounded-xl bg-surface-container-lowest px-3 py-2.5 text-xs font-medium text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-[var(--shadow-ambient)] cursor-pointer"
            >
              <option value="date">Latest Inspection</option>
              <option value="risk">Risk Score</option>
              <option value="crop">Crop Name</option>
            </select>

            {/* View toggle */}
            <div className="flex items-center rounded-xl bg-surface-container-lowest p-1 shadow-[var(--shadow-ambient)]">
              <button
                onClick={() => setViewMode("table")}
                className={`p-1.5 rounded-lg transition-all duration-200 ${viewMode === "table" ? "gradient-primary text-primary-foreground" : "text-muted-foreground/50 hover:text-foreground"}`}
              >
                <Rows size={16} />
              </button>
              <button
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-lg transition-all duration-200 ${viewMode === "grid" ? "gradient-primary text-primary-foreground" : "text-muted-foreground/50 hover:text-foreground"}`}
              >
                <GridFour size={16} />
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* Results count */}
      {analyses.length > 0 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground/50">
            Showing {filteredAnalyses.length} of {analyses.length} analyses
          </p>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="rounded-2xl bg-surface-container-lowest overflow-hidden shadow-[var(--shadow-ambient)]">
              <div className="h-44 animate-shimmer" />
              <div className="p-5 space-y-3">
                <div className="h-4 animate-shimmer rounded-lg w-2/3" />
                <div className="h-3 animate-shimmer rounded-lg w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : analyses.length === 0 ? (
        <div className="text-center py-24">
          <div className="h-24 w-24 rounded-3xl gradient-accent flex items-center justify-center mx-auto mb-6 shadow-[var(--shadow-ambient)]">
            <ClockCounterClockwise size={40} className="text-primary" weight="duotone" />
          </div>
          <h3 className="text-headline text-xl text-foreground">No Analyses Yet</h3>
          <p className="mt-2 text-sm text-muted-foreground/60 max-w-xs mx-auto">
            Your analysis history will appear here after you run your first analysis.
          </p>
          <Link href="/analyze" className="mt-7 inline-block">
            <Button size="lg" className="gap-2 rounded-xl">
              <Lightning size={16} weight="bold" />
              Start Your First Analysis
            </Button>
          </Link>
        </div>
      ) : filteredAnalyses.length === 0 ? (
        <div className="text-center py-20">
          <MagnifyingGlass size={32} className="mx-auto text-muted-foreground/30 mb-3" />
          <p className="text-sm font-medium text-muted-foreground/60">No analyses match your filters</p>
          <button onClick={() => { setSearch(""); setFilterBand("all"); }} className="mt-2 text-xs text-primary font-semibold hover:underline">
            Clear filters
          </button>
        </div>
      ) : viewMode === "grid" ? (
        /* Grid View - "Stress Feed" Cards */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAnalyses.map((a, i) => {
            const riskColor = RISK_COLORS[a.risk_band as keyof typeof RISK_COLORS] || RISK_COLORS.Moderate;
            const isHighRisk = a.risk_band === "High" || a.risk_band === "Severe";
            return (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03, ease: [0.4, 0, 0.2, 1] }}
              >
                <Link href={`/history/${a.id}`}>
                  <div className={`card-hover rounded-2xl bg-surface-container-lowest overflow-hidden shadow-[var(--shadow-ambient)] cursor-pointer group relative ${isHighRisk ? "heatmap-warm" : "heatmap-cool"}`}>
                    <div className="relative h-44">
                      <img
                        src={getImageUrl(a.image_path)}
                        alt={a.crop_name}
                        className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] group-hover:scale-105"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                      {/* Status chip - no high-contrast pills */}
                      <div className="absolute top-3 left-3">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/30 backdrop-blur-md px-2.5 py-1 text-[10px] font-semibold text-white">
                          <span className={`h-2 w-2 rounded-full ${riskColor.bg}`} />
                          {a.risk_band}
                        </span>
                      </div>
                      <div className="absolute bottom-3 left-4 right-4">
                        <p className="text-label-upper text-white/50 mb-0.5">
                          {new Date(a.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </p>
                        <p className="text-white font-semibold capitalize text-base tracking-tight">{a.crop_name}</p>
                      </div>
                    </div>
                    <div className="p-4 flex items-end justify-between">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-muted-foreground/50 truncate">
                          {a.top_prediction ? a.top_prediction.replace(/___/g, " - ").replace(/_/g, " ") : "No prediction"}
                        </p>
                        <p className="text-xs text-muted-foreground/40 mt-0.5 flex items-center gap-1">
                          View Details
                          <ArrowUpRight size={10} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                        </p>
                      </div>
                      <span className="text-display text-2xl tabular-nums" style={{ color: riskColor.hex }}>
                        {a.risk_score.toFixed(0)}
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      ) : (
        /* Table View */
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-label-upper text-muted-foreground/50">
                  <th className="text-left font-semibold px-5 py-3.5">Crop</th>
                  <th className="text-left font-semibold px-5 py-3.5 hidden sm:table-cell">Location</th>
                  <th className="text-left font-semibold px-5 py-3.5 hidden md:table-cell">Prediction</th>
                  <th className="text-left font-semibold px-5 py-3.5">Date</th>
                  <th className="text-left font-semibold px-5 py-3.5">Status</th>
                  <th className="text-right font-semibold px-5 py-3.5">Score</th>
                  <th className="px-5 py-3.5 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {filteredAnalyses.map((a, i) => {
                  const riskColor =
                    RISK_COLORS[a.risk_band as keyof typeof RISK_COLORS] || RISK_COLORS.Moderate;
                  return (
                    <motion.tr
                      key={a.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.03 }}
                      className="hover:bg-surface-container-low/50 transition-colors duration-200 group"
                    >
                      <td className="px-5 py-3.5">
                        <Link href={`/history/${a.id}`} className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-xl overflow-hidden bg-surface-container shrink-0">
                            <img
                              src={getImageUrl(a.image_path)}
                              alt={a.crop_name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = "none";
                              }}
                            />
                          </div>
                          <span className="font-semibold capitalize text-sm tracking-tight">{a.crop_name}</span>
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-muted-foreground/60 hidden sm:table-cell">
                        {a.latitude.toFixed(2)}, {a.longitude.toFixed(2)}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-muted-foreground/60 hidden md:table-cell truncate max-w-[200px]">
                        {a.top_prediction
                          ? a.top_prediction.replace(/___/g, " - ").replace(/_/g, " ")
                          : "--"}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-muted-foreground/60">
                        {new Date(a.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <span className={`h-2 w-2 rounded-full ${riskColor.bg}`} />
                          {a.risk_band}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="text-display text-lg tabular-nums" style={{ color: riskColor.hex }}>
                          {a.risk_score.toFixed(0)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <Link href={`/history/${a.id}`}>
                          <ArrowRight size={14} className="text-muted-foreground/20 group-hover:text-primary transition-all duration-200" />
                        </Link>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<div className="min-h-[50vh]" />}>
      <HistoryInner />
    </Suspense>
  );
}
