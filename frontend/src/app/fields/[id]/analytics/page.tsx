"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download } from "@phosphor-icons/react";
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getField,
  getFieldTimeline,
  getYoY,
  downloadExport,
  type Field,
  type FieldTimeline,
  type YoYPayload,
} from "@/lib/api";
import { YoYChart } from "@/components/analytics/yoy-chart";
import { useI18n } from "@/i18n";

export default function FieldAnalyticsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useI18n();
  const [field, setField] = useState<Field | null>(null);
  const [timeline, setTimeline] = useState<FieldTimeline | null>(null);
  const [yoy, setYoy] = useState<YoYPayload | null>(null);
  const [metric, setMetric] = useState<"severity" | "risk">("severity");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [f, tl, yy] = await Promise.all([
        getField(id).catch(() => null),
        getFieldTimeline(id).catch(() => null),
        getYoY(id, metric, 12).catch(() => null),
      ]);
      setField(f);
      setTimeline(tl);
      setYoy(yy);
    } finally {
      setLoading(false);
    }
  }, [id, metric]);

  useEffect(() => {
    void load();
  }, [load]);

  const timelineData = (timeline?.analyses ?? [])
    .slice()
    .reverse()
    .map((a) => ({
      date: a.created_at.slice(0, 10),
      risk: a.risk_score ?? null,
      severity: a.severity_pct ?? null,
      label: a.top_prediction,
    }));

  const applicationDates = (timeline?.applications ?? []).map((a) => ({
    date: a.applied_at.slice(0, 10),
    name: a.treatment_name,
  }));

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center gap-3">
        <Link href={`/fields/${id}`}>
          <Button variant="ghost" size="sm" className="gap-1.5">
            <ArrowLeft size={14} /> Back
          </Button>
        </Link>
        <h1 className="text-display text-2xl">
          {field?.name || t("common.loading", "Loading…")} ·{" "}
          <span className="text-muted-foreground">{t("analytics.title", "Analytics")}</span>
        </h1>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <CardTitle className="text-headline text-base">Timeline</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Analyses with severity overlay · treatment applications shown as markers
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => downloadExport("analyses.csv", { field_id: id })}
              >
                <Download size={14} /> CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => downloadExport("analyses.geojson", { field_id: id })}
              >
                <Download size={14} /> GeoJSON
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading || !timeline ? (
            <div className="h-[320px] animate-shimmer rounded-xl" />
          ) : timelineData.length === 0 ? (
            <div className="text-center py-10 text-sm text-muted-foreground">
              No analyses recorded for this field yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <ComposedChart data={timelineData} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="sev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f97316" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.35} />
                <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="var(--muted-foreground)" fontSize={11} width={32} />
                <Tooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                <Area
                  name="Severity %"
                  type="monotone"
                  dataKey="severity"
                  stroke="#f97316"
                  fill="url(#sev)"
                  strokeWidth={2}
                  connectNulls
                />
                <Line
                  name="Risk score"
                  type="monotone"
                  dataKey="risk"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
                {applicationDates.map((a, i) => (
                  <ReferenceLine
                    key={i}
                    x={a.date}
                    stroke="#8b5cf6"
                    strokeDasharray="4 4"
                    label={{ value: "spray", fill: "#8b5cf6", fontSize: 10, position: "top" }}
                  />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <CardTitle className="text-headline text-base">{t("analytics.yoy", "Year over year")}</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Compare the last 12 weeks with the same window a year ago
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-surface-container-low p-1 gap-0.5">
              {(["severity", "risk"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetric(m)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150 ${
                    metric === m
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m === "severity" ? "Severity" : "Risk"}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading || !yoy ? (
            <div className="h-[260px] animate-shimmer rounded-xl" />
          ) : (
            <YoYChart data={yoy} />
          )}
        </CardContent>
      </Card>

      {timeline?.applications.length ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-headline text-base">Recent applications</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border">
              {timeline.applications.slice(0, 10).map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-semibold">{a.treatment_name}</p>
                    <p className="text-xs text-muted-foreground">{a.applied_at.slice(0, 10)}</p>
                  </div>
                  <span className="text-xs text-muted-foreground">{a.dosage_applied || "—"}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
