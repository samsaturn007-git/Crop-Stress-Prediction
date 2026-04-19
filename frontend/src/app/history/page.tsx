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
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Eyebrow,
  PageHead,
  Pill,
  Segment,
  pillToneForBand,
} from "@/components/ui/primitives";
import {
  getHistory,
  getImageUrl,
  listFarms,
  listFields,
  type Farm,
  type Field,
} from "@/lib/api";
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
      const data = await getHistory(
        fieldFilter ? { field_id: fieldFilter } : undefined,
      );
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
          (a.top_prediction && a.top_prediction.toLowerCase().includes(q)),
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
    <div className="page animate-in" style={{ padding: 0 }}>
      <PageHead
        eyebrow="Audit trail · history"
        title="Analysis history"
        sub="Complete repository of historical crop diagnostic reports, satellite stress assessments, and automated field inspections."
        actions={
          <>
            <Button variant="outline" size="sm">
              <Export size={14} />
              Export archive
            </Button>
            <Link href="/analyze">
              <Button size="sm">
                <Plus size={14} weight="bold" />
                New analysis
              </Button>
            </Link>
          </>
        }
      />

      {/* Field filter */}
      {(user && fields.length > 0) || activeField ? (
        <div
          className="row"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: "var(--gap)",
          }}
        >
          <select
            value={fieldFilter}
            onChange={(e) => setFieldFilter(e.target.value)}
            className="rounded-lg px-3 py-2 text-xs cursor-pointer"
            style={{
              fontFamily: "var(--font-mono)",
              background: "var(--card)",
              border: "1px solid var(--rule)",
              color: "var(--ink-2)",
            }}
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
              className="hairline-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <X size={11} />
              Clear filter
            </button>
          )}
        </div>
      ) : null}

      {/* Search + filter + sort */}
      {analyses.length > 0 && (
        <div
          className="row wrap"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: "var(--gap)",
          }}
        >
          <div className="relative flex-1 min-w-[240px]">
            <MagnifyingGlass
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4"
            />
            <input
              type="text"
              placeholder="Search by crop or prediction…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-lg text-sm focus:outline-none transition-colors"
              style={{
                background: "var(--card)",
                border: "1px solid var(--rule)",
                color: "var(--ink)",
              }}
            />
          </div>

          <div className="row wrap" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {["all", "Low", "Moderate", "High", "Severe"].map((band) => {
              const active = filterBand === band;
              const tone =
                band === "all"
                  ? "moss"
                  : pillToneForBand(band as "Low" | "Moderate" | "High" | "Severe");
              return (
                <button
                  key={band}
                  type="button"
                  onClick={() => setFilterBand(band)}
                  className={`pill ${active ? tone : ""}`}
                  style={{ cursor: "pointer" }}
                >
                  {band === "all" ? "All" : band}
                </button>
              );
            })}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className="rounded-lg px-3 py-2 text-xs cursor-pointer"
            style={{
              fontFamily: "var(--font-mono)",
              background: "var(--card)",
              border: "1px solid var(--rule)",
              color: "var(--ink-2)",
            }}
          >
            <option value="date">Latest</option>
            <option value="risk">Risk score</option>
            <option value="crop">Crop name</option>
          </select>

          <Segment<ViewMode>
            value={viewMode}
            onChange={setViewMode}
            options={[
              {
                value: "grid",
                label: (
                  <span className="inline-flex items-center gap-1">
                    <GridFour size={12} /> Grid
                  </span>
                ),
              },
              {
                value: "table",
                label: (
                  <span className="inline-flex items-center gap-1">
                    <Rows size={12} /> Table
                  </span>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* Results count */}
      {analyses.length > 0 && (
        <div
          className="row between"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <Eyebrow>
            Showing {filteredAnalyses.length} of {analyses.length} analyses
          </Eyebrow>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="rounded-2xl overflow-hidden"
              style={{ background: "var(--card)" }}
            >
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
          <div
            className="h-24 w-24 rounded-3xl flex items-center justify-center mx-auto mb-6"
            style={{
              background:
                "linear-gradient(135deg, var(--moss-soft), var(--moss-tint))",
              boxShadow: "var(--shadow-ambient)",
            }}
          >
            <ClockCounterClockwise
              size={40}
              className="text-moss"
              weight="duotone"
            />
          </div>
          <h3
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 500,
              fontSize: 24,
            }}
          >
            No analyses yet
          </h3>
          <p className="mt-2 text-sm text-ink-3 max-w-xs mx-auto">
            Your analysis history will appear here after you run your first
            analysis.
          </p>
          <Link href="/analyze" className="mt-6 inline-block">
            <Button size="lg">
              <Lightning size={16} weight="bold" />
              Start your first analysis
            </Button>
          </Link>
        </div>
      ) : filteredAnalyses.length === 0 ? (
        <div className="text-center py-20">
          <MagnifyingGlass size={32} className="mx-auto text-ink-4 mb-3" />
          <p className="text-sm font-medium text-ink-3">
            No analyses match your filters
          </p>
          <button
            onClick={() => {
              setSearch("");
              setFilterBand("all");
            }}
            className="mt-2 hairline-btn"
          >
            Clear filters
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAnalyses.map((a, i) => {
            const riskMeta =
              RISK_COLORS[a.risk_band as keyof typeof RISK_COLORS] ||
              RISK_COLORS.Moderate;
            return (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03, ease: [0.4, 0, 0.2, 1] }}
              >
                <Link href={`/history/${a.id}`}>
                  <div
                    className="card-hover rounded-2xl overflow-hidden cursor-pointer group"
                    style={{
                      background: "var(--card)",
                      border: "1px solid var(--rule-soft)",
                    }}
                  >
                    <div className="relative h-44">
                      <img
                        src={getImageUrl(a.image_path)}
                        alt={a.crop_name}
                        className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] group-hover:scale-105"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                      <div className="absolute top-3 left-3">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] font-semibold text-white"
                          style={{
                            background: "rgba(0,0,0,0.32)",
                            backdropFilter: "blur(8px)",
                          }}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ background: riskMeta.hex }}
                          />
                          {a.risk_band}
                        </span>
                      </div>
                      <div className="absolute bottom-3 left-4 right-4">
                        <p className="text-[10px] text-white/60 uppercase tracking-wider mb-0.5"
                           style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.08em" }}
                        >
                          {new Date(a.created_at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </p>
                        <p
                          className="text-white capitalize text-base"
                          style={{
                            fontFamily: "var(--font-display)",
                            fontWeight: 500,
                          }}
                        >
                          {a.crop_name}
                        </p>
                      </div>
                    </div>
                    <div className="p-4 flex items-end justify-between">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-ink-3 truncate">
                          {a.top_prediction
                            ? a.top_prediction
                                .replace(/___/g, " - ")
                                .replace(/_/g, " ")
                            : "No prediction"}
                        </p>
                        <p className="text-xs text-ink-4 mt-0.5 flex items-center gap-1">
                          View details
                          <ArrowUpRight
                            size={10}
                            className="opacity-0 group-hover:opacity-100 transition-opacity"
                          />
                        </p>
                      </div>
                      <span
                        className="tabular-nums"
                        style={{
                          color: riskMeta.hex,
                          fontFamily: "var(--font-display)",
                          fontWeight: 500,
                          fontSize: 26,
                          lineHeight: 1,
                        }}
                      >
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
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ background: "var(--paper-dim)" }}>
                  {[
                    "Crop",
                    "Location",
                    "Prediction",
                    "Date",
                    "Status",
                    "Score",
                    "",
                  ].map((h, i) => (
                    <th
                      key={i}
                      className={`text-left px-5 py-3 ${
                        i === 1 ? "hidden sm:table-cell" : ""
                      } ${i === 2 ? "hidden md:table-cell" : ""}`}
                    >
                      <Eyebrow>{h}</Eyebrow>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredAnalyses.map((a, i) => {
                  const riskMeta =
                    RISK_COLORS[a.risk_band as keyof typeof RISK_COLORS] ||
                    RISK_COLORS.Moderate;
                  return (
                    <tr
                      key={a.id}
                      className="group transition-colors"
                      style={{
                        borderBottom:
                          i < filteredAnalyses.length - 1
                            ? "1px solid var(--rule-soft)"
                            : undefined,
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.background = "var(--moss-tint)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.background = "transparent")
                      }
                    >
                      <td className="px-5 py-3">
                        <Link
                          href={`/history/${a.id}`}
                          className="flex items-center gap-3"
                        >
                          <div
                            className="h-10 w-10 rounded-lg overflow-hidden shrink-0"
                            style={{ background: "var(--paper-dim)" }}
                          >
                            <img
                              src={getImageUrl(a.image_path)}
                              alt={a.crop_name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display =
                                  "none";
                              }}
                            />
                          </div>
                          <span className="font-semibold capitalize text-sm tracking-tight text-ink">
                            {a.crop_name}
                          </span>
                        </Link>
                      </td>
                      <td className="px-5 py-3 text-sm text-ink-3 hidden sm:table-cell tabular-nums">
                        {a.latitude.toFixed(2)}, {a.longitude.toFixed(2)}
                      </td>
                      <td className="px-5 py-3 text-sm text-ink-3 hidden md:table-cell truncate max-w-[200px]">
                        {a.top_prediction
                          ? a.top_prediction
                              .replace(/___/g, " - ")
                              .replace(/_/g, " ")
                          : "—"}
                      </td>
                      <td
                        className="px-5 py-3 text-sm text-ink-3"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {new Date(a.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-5 py-3">
                        <Pill tone={pillToneForBand(a.risk_band as "Low" | "Moderate" | "High" | "Severe")} mono>
                          {a.risk_band}
                        </Pill>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span
                          className="tabular-nums"
                          style={{
                            color: riskMeta.hex,
                            fontFamily: "var(--font-display)",
                            fontSize: 18,
                            fontWeight: 500,
                          }}
                        >
                          {a.risk_score.toFixed(0)}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <Link href={`/history/${a.id}`}>
                          <ArrowRight
                            size={14}
                            className="text-ink-4 group-hover:text-moss transition-colors"
                          />
                        </Link>
                      </td>
                    </tr>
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
