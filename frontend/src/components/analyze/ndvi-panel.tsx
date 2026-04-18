"use client";

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Dot,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowClockwise, GlobeHemisphereWest } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getLatestNdvi, getNdviHistory, refreshNdvi, type NdviEntry } from "@/lib/api";

interface Props {
  fieldId: string;
}

export function NdviPanel({ fieldId }: Props) {
  const [history, setHistory] = useState<NdviEntry[]>([]);
  const [latest, setLatest] = useState<NdviEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([getNdviHistory(fieldId, 12), getLatestNdvi(fieldId)])
      .then(([h, l]) => {
        if (!alive) return;
        setHistory(h.history);
        setLatest(l);
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [fieldId]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshNdvi(fieldId);
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-headline text-base flex items-center gap-2">
            <GlobeHemisphereWest size={16} className="text-primary" />
            Satellite NDVI
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Loading NDVI time series…</p>
        </CardContent>
      </Card>
    );
  }

  if (history.length === 0) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-headline text-base flex items-center gap-2">
            <GlobeHemisphereWest size={16} className="text-primary" />
            Satellite NDVI
          </CardTitle>
          <Button variant="outline" size="sm" className="gap-2" disabled={refreshing} onClick={onRefresh}>
            <ArrowClockwise size={14} />
            {refreshing ? "Requesting…" : "Fetch"}
          </Button>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            No Sentinel-2 NDVI data yet for this field. Click fetch to request a satellite capture.
          </p>
        </CardContent>
      </Card>
    );
  }

  const chartData = [...history]
    .reverse()
    .map((h) => ({
      date: new Date(h.captured_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      ndvi: h.mean_ndvi,
      baseline: h.baseline_ndvi,
    }));

  const currentStr = latest?.mean_ndvi?.toFixed(2) ?? "—";
  const baseline = latest?.baseline_ndvi;
  const deltaPct =
    baseline && latest?.mean_ndvi !== null && latest?.mean_ndvi !== undefined
      ? (((baseline - latest.mean_ndvi) / baseline) * 100).toFixed(0)
      : null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-headline text-base flex items-center gap-2">
            <GlobeHemisphereWest size={16} className="text-primary" />
            Satellite NDVI
          </CardTitle>
          <p className="text-sm text-muted-foreground mt-1">
            Latest: {currentStr}
            {deltaPct && Number(deltaPct) > 0 && (
              <span className="text-amber-600"> — {deltaPct}% below baseline</span>
            )}
            {latest?.cloud_cover != null && (
              <span className="ml-2 text-xs text-muted-foreground/60">
                cloud {latest.cloud_cover.toFixed(0)}%
              </span>
            )}
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-2" disabled={refreshing} onClick={onRefresh}>
          <ArrowClockwise size={14} />
          {refreshing ? "Requesting…" : "Refresh"}
        </Button>
      </CardHeader>
      <CardContent>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="date" fontSize={11} />
              <YAxis domain={[0, 1]} fontSize={11} />
              <Tooltip />
              <Line type="monotone" dataKey="ndvi" stroke="#10b981" strokeWidth={2} dot name="NDVI" />
              {baseline && <ReferenceLine y={baseline} stroke="#94a3b8" strokeDasharray="3 3" label={{ value: "Baseline", fontSize: 11 }} />}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {latest?.raster_url && (
          <div className="mt-4">
            <p className="text-label-upper text-muted-foreground/50 mb-2">Latest raster</p>
            <img src={latest.raster_url} alt="NDVI raster" className="max-w-full rounded-lg border" />
            <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-block h-2 w-8 rounded bg-red-500" /> stressed
              <span className="inline-block h-2 w-8 rounded bg-yellow-500" /> marginal
              <span className="inline-block h-2 w-8 rounded bg-green-600" /> healthy
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
