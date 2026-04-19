"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  getProgressionForecast,
  refreshProgressionForecast,
  type ProgressionForecastPayload,
} from "@/lib/api";

interface Props {
  analysisId: string;
}

export function ProgressionForecast({ analysisId }: Props) {
  const [payload, setPayload] = useState<ProgressionForecastPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!analysisId) {
      setMissing(true);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setMissing(false);
    setError(null);
    getProgressionForecast(analysisId)
      .then((p) => {
        if (active) setPayload(p);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 404) {
          setMissing(true);
        } else {
          setError(e?.message || "Forecast unavailable");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [analysisId]);

  const onRefresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const p = await refreshProgressionForecast(analysisId);
      setPayload(p);
      setMissing(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setMissing(true);
      } else {
        setError((e as Error)?.message || "Refresh failed");
      }
    } finally {
      setLoading(false);
    }
  };

  // Silently hide when the analysis isn't persisted yet (e.g. anonymous
  // analysis, stale id, or background save still pending). Nothing useful
  // to show the user until the row exists.
  if (missing) return null;

  if (loading && !payload) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-headline text-base">Disease Progression Forecast</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-ink-3">Computing 7-day projection…</p>
        </CardContent>
      </Card>
    );
  }

  if (error || !payload) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-headline text-base">Disease Progression Forecast</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-ink-3">{error || "No forecast available."}</p>
        </CardContent>
      </Card>
    );
  }

  const { baseline, spray_recommendation } = payload;
  const data = baseline.dates.map((date, i) => ({
    date: new Date(date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
    projected: baseline.severity_pct[i],
    ciLow: baseline.ci_lower[i],
    ciHigh: baseline.ci_upper[i],
    treated: spray_recommendation.recommendation?.projected_series?.[i] ?? null,
  }));

  const sprayIdx = spray_recommendation.recommendation?.spray_day_index;
  const sprayLabel = sprayIdx !== undefined ? data[sprayIdx]?.date : null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle className="text-headline text-base">Disease Progression Forecast</CardTitle>
          <p className="text-sm text-ink-3 mt-1">
            {baseline.disease} — peak {baseline.peak_severity.toFixed(0)}% on{" "}
            {baseline.peak_day
              ? new Date(baseline.peak_day).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
              : "–"}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
          Refresh
        </Button>
      </CardHeader>
      <CardContent>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="ciBand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--heat)" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="var(--heat)" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--rule-soft)" />
              <XAxis
                dataKey="date"
                fontSize={11}
                stroke="var(--ink-3)"
                style={{ fontFamily: "var(--font-mono)" }}
              />
              <YAxis
                domain={[0, 100]}
                fontSize={11}
                stroke="var(--ink-3)"
                style={{ fontFamily: "var(--font-mono)" }}
                label={{
                  value: "Severity %",
                  angle: -90,
                  position: "insideLeft",
                  fontSize: 11,
                  fill: "var(--ink-3)",
                }}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--card)",
                  border: "1px solid var(--rule)",
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11, fontFamily: "var(--font-mono)" }} />
              <Area
                type="monotone"
                dataKey="ciHigh"
                stroke="none"
                fill="url(#ciBand)"
                name="95% CI upper"
              />
              <Area
                type="monotone"
                dataKey="ciLow"
                stroke="none"
                fill="var(--card)"
                name="95% CI lower"
              />
              <Line
                type="monotone"
                dataKey="projected"
                stroke="var(--heat)"
                strokeWidth={2}
                dot={false}
                name="Projected"
              />
              {spray_recommendation.action === "spray" && (
                <Line
                  type="monotone"
                  dataKey="treated"
                  stroke="var(--moss)"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                  name="With treatment"
                />
              )}
              {sprayLabel && (
                <ReferenceLine
                  x={sprayLabel}
                  stroke="var(--moss)"
                  strokeDasharray="3 3"
                  label={{
                    value: "Spray",
                    fill: "var(--moss)",
                    fontSize: 10,
                    fontFamily: "var(--font-mono)",
                  }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
        {spray_recommendation.narrative && (
          <p className="mt-4 text-sm text-ink-3">{spray_recommendation.narrative}</p>
        )}
        {spray_recommendation.action === "none" && spray_recommendation.reason && (
          <p className="mt-4 text-sm text-ink-3">{spray_recommendation.reason}</p>
        )}
      </CardContent>
    </Card>
  );
}
