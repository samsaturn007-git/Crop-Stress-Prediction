"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ClockCounterClockwise,
  ArrowRight,
  MagnifyingGlass,
  FunnelSimple,
  SortAscending,
  GridFour,
  Rows,
  Lightning,
} from "@phosphor-icons/react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getHistory, getImageUrl } from "@/lib/api";
import { RISK_COLORS } from "@/lib/constants";
import type { HistorySummary } from "@/types";

type ViewMode = "table" | "grid";
type SortBy = "date" | "risk" | "crop";

export default function HistoryPage() {
  const [analyses, setAnalyses] = useState<HistorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterBand, setFilterBand] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortBy>("date");
  const [viewMode, setViewMode] = useState<ViewMode>("table");

  useEffect(() => {
    getHistory()
      .then((data) => setAnalyses(data.analyses))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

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
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Analysis History</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review and manage your previous crop stress analyses.
          </p>
        </div>
        {analyses.length > 0 && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-medium">{filteredAnalyses.length}</span>
            <span>of {analyses.length} analyses</span>
          </div>
        )}
      </div>

      {/* Search, Filter, Sort Bar */}
      {analyses.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row gap-3"
        >
          {/* Search */}
          <div className="relative flex-1">
            <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by crop name or prediction..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-border bg-card pl-9 pr-4 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all"
            />
          </div>

          {/* Filter */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-border bg-card px-1 py-1">
              {["all", "Low", "Moderate", "High", "Severe"].map((band) => (
                <button
                  key={band}
                  onClick={() => setFilterBand(band)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    filterBand === band
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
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
              className="rounded-xl border border-border bg-card px-3 py-2.5 text-xs font-medium text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="date">Date</option>
              <option value="risk">Risk Score</option>
              <option value="crop">Crop Name</option>
            </select>

            {/* View toggle */}
            <div className="flex items-center rounded-xl border border-border bg-card p-1">
              <button
                onClick={() => setViewMode("table")}
                className={`p-1.5 rounded-lg transition-all ${viewMode === "table" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                <Rows size={16} />
              </button>
              <button
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-lg transition-all ${viewMode === "grid" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                <GridFour size={16} />
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-4 p-4 rounded-xl bg-card border border-border">
              <div className="h-12 w-12 animate-shimmer rounded-xl shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 animate-shimmer rounded w-1/3" />
                <div className="h-3 animate-shimmer rounded w-1/4" />
              </div>
              <div className="h-6 w-16 animate-shimmer rounded-full" />
            </div>
          ))}
        </div>
      ) : analyses.length === 0 ? (
        <div className="text-center py-20">
          <div className="h-20 w-20 rounded-3xl gradient-accent flex items-center justify-center mx-auto mb-5">
            <ClockCounterClockwise size={36} className="text-primary" weight="duotone" />
          </div>
          <h3 className="text-lg font-bold text-foreground">No Analyses Yet</h3>
          <p className="mt-2 text-sm text-muted-foreground max-w-xs mx-auto">
            Your analysis history will appear here after you run your first analysis.
          </p>
          <Link href="/analyze" className="mt-6 inline-block">
            <Button className="gap-2 rounded-xl">
              <Lightning size={14} weight="bold" />
              Start Your First Analysis
            </Button>
          </Link>
        </div>
      ) : filteredAnalyses.length === 0 ? (
        <div className="text-center py-16">
          <MagnifyingGlass size={32} className="mx-auto text-muted-foreground mb-3" />
          <p className="text-sm font-medium text-muted-foreground">No analyses match your filters</p>
          <button onClick={() => { setSearch(""); setFilterBand("all"); }} className="mt-2 text-xs text-primary font-medium hover:underline">
            Clear filters
          </button>
        </div>
      ) : viewMode === "grid" ? (
        /* Grid View */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAnalyses.map((a, i) => {
            const riskColor = RISK_COLORS[a.risk_band as keyof typeof RISK_COLORS] || RISK_COLORS.Moderate;
            return (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
              >
                <Link href={`/history/${a.id}`}>
                  <Card className="card-hover border-0 shadow-sm overflow-hidden group cursor-pointer">
                    <div className="relative h-40 bg-muted">
                      <img
                        src={getImageUrl(a.image_path)}
                        alt={a.crop_name}
                        className="w-full h-full object-cover"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
                        <div>
                          <p className="text-white font-semibold capitalize text-sm">{a.crop_name}</p>
                          <p className="text-white/60 text-[11px]">
                            {new Date(a.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </p>
                        </div>
                        <Badge className={`${riskColor.bg} text-white text-[10px]`}>{a.risk_band}</Badge>
                      </div>
                    </div>
                    <CardContent className="pt-3 pb-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground truncate max-w-[180px]">
                          {a.top_prediction ? a.top_prediction.replace(/___/g, " - ").replace(/_/g, " ") : "No prediction"}
                        </span>
                        <span className="text-xl font-bold tabular-nums" style={{ color: riskColor.hex }}>
                          {a.risk_score.toFixed(0)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </div>
      ) : (
        /* Table View */
        <Card className="border-0 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border text-[11px] text-muted-foreground uppercase tracking-wider">
                  <th className="text-left font-semibold px-4 py-3">Crop</th>
                  <th className="text-left font-semibold px-4 py-3 hidden sm:table-cell">Location</th>
                  <th className="text-left font-semibold px-4 py-3 hidden md:table-cell">Prediction</th>
                  <th className="text-left font-semibold px-4 py-3">Date</th>
                  <th className="text-left font-semibold px-4 py-3">Status</th>
                  <th className="text-right font-semibold px-4 py-3">Score</th>
                  <th className="px-4 py-3 w-10"></th>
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
                      className="border-b border-border last:border-0 hover:bg-muted/40 transition-colors group"
                    >
                      <td className="px-4 py-3">
                        <Link href={`/history/${a.id}`} className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-xl overflow-hidden bg-muted shrink-0 ring-1 ring-border">
                            <img
                              src={getImageUrl(a.image_path)}
                              alt={a.crop_name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = "none";
                              }}
                            />
                          </div>
                          <span className="font-semibold capitalize text-sm">{a.crop_name}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground hidden sm:table-cell">
                        {a.latitude.toFixed(2)}, {a.longitude.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground hidden md:table-cell truncate max-w-[200px]">
                        {a.top_prediction
                          ? a.top_prediction.replace(/___/g, " - ").replace(/_/g, " ")
                          : "--"}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {new Date(a.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={`${riskColor.bg} text-white text-[10px] font-semibold`}>
                          {a.risk_band}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="text-lg font-bold tabular-nums" style={{ color: riskColor.hex }}>
                          {a.risk_score.toFixed(0)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/history/${a.id}`}>
                          <ArrowRight size={14} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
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
