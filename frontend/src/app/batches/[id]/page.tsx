"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getBatch, getBatchSummary, type Batch, type BatchSummary } from "@/lib/api";

const PIE_COLORS = ["#ef4444", "#f59e0b", "#10b981", "#6366f1", "#ec4899", "#14b8a6", "#8b5cf6", "#f43f5e"];

export default function BatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [summary, setSummary] = useState<BatchSummary | null>(null);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const b = await getBatch(id);
        if (!alive) return;
        setBatch(b);
        if (b.status === "completed" || b.status === "failed") {
          const s = await getBatchSummary(id);
          if (alive) setSummary(s);
        }
      } catch {}
    };
    poll();
    const t = setInterval(poll, 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id]);

  if (!batch) {
    return <p className="text-sm text-muted-foreground">Loading batch…</p>;
  }

  const pct = batch.total_images > 0 ? Math.round((batch.processed_count / batch.total_images) * 100) : 0;
  const distData = summary
    ? Object.entries(summary.disease_distribution).map(([name, value]) => ({ name, value }))
    : [];
  const severityBins = summary?.worst_images
    ? summary.worst_images.map((r) => ({ name: r.id.slice(0, 8), severity: r.severity_pct ?? 0, risk: r.risk_score }))
    : [];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <Link href="/batches" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft size={14} /> Back to batches
      </Link>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-headline text-2xl">{batch.name}</h1>
          <p className="text-sm text-muted-foreground">
            Created {new Date(batch.created_at).toLocaleString()} — {batch.total_images} images
          </p>
        </div>
        <span className="text-xs uppercase px-3 py-1 rounded-full bg-muted">{batch.status}</span>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between text-sm mb-2">
            <span>{batch.processed_count}/{batch.total_images} processed</span>
            <span>{pct}%</span>
          </div>
          <div className="h-3 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          {batch.failed_count > 0 && (
            <p className="mt-3 text-sm text-amber-600">{batch.failed_count} images failed processing</p>
          )}
        </CardContent>
      </Card>

      {summary && (
        <>
          <div className="grid md:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle className="text-headline text-base">Disease Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={distData} dataKey="value" nameKey="name" outerRadius={90} label>
                        {distData.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-headline text-base">Worst Images</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={severityBins}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="name" fontSize={11} />
                      <YAxis fontSize={11} />
                      <Tooltip />
                      <Bar dataKey="risk" fill="#ef4444" name="Risk score" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-headline text-base">Summary</CardTitle>
            </CardHeader>
            <CardContent className="grid md:grid-cols-3 gap-4">
              <div>
                <p className="text-label-upper text-muted-foreground/50">Mean severity</p>
                <p className="text-2xl font-semibold tabular-nums">{summary.mean_severity.toFixed(1)}%</p>
              </div>
              <div>
                <p className="text-label-upper text-muted-foreground/50">Std severity</p>
                <p className="text-2xl font-semibold tabular-nums">±{summary.std_severity.toFixed(1)}%</p>
              </div>
              <div>
                <p className="text-label-upper text-muted-foreground/50">Total</p>
                <p className="text-2xl font-semibold tabular-nums">{summary.total}</p>
              </div>
            </CardContent>
          </Card>

          {summary.worst_images && summary.worst_images.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-headline text-base">Drill-down: Highest Risk</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {summary.worst_images.map((w) => (
                    <Link key={w.id} href={`/history/${w.id}`}>
                      <div className="rounded-lg overflow-hidden border hover:border-primary transition">
                        <img src={w.image_path} alt="" className="w-full h-28 object-cover" />
                        <div className="px-2 py-1.5 text-xs">
                          <p className="font-semibold">{w.risk_score.toFixed(0)} risk</p>
                          <p className="text-muted-foreground truncate">{w.top_prediction || "—"}</p>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
