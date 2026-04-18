"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  MapPin,
  Leaf,
  CalendarBlank,
  SpinnerGap,
  Trash,
  MagnifyingGlass,
  Plus,
  ArrowUpRight,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CROPS, RISK_COLORS } from "@/lib/constants";
import {
  getField,
  deleteField,
  listFieldAnalyses,
  listCycles,
  createCycle,
  endCycle,
  type Field,
  type CropCycle,
} from "@/lib/api";
import type { HistorySummary } from "@/types";
import { FieldMap } from "@/components/fields/field-map-lazy";

export default function FieldDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [field, setField] = useState<Field | null>(null);
  const [analyses, setAnalyses] = useState<HistorySummary[]>([]);
  const [cycles, setCycles] = useState<CropCycle[]>([]);
  const [loading, setLoading] = useState(true);

  const [crop, setCrop] = useState("");
  const [variety, setVariety] = useState("");
  const [planted, setPlanted] = useState("");
  const [expected, setExpected] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([getField(id), listFieldAnalyses(id), listCycles(id)])
      .then(([f, a, c]) => {
        setField(f);
        setAnalyses(a.analyses);
        setCycles(c.cycles);
        if (!crop && f.crop_name) setCrop(f.crop_name);
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Failed to load"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const activeCycle = cycles.find((c) => c.status === "active");

  async function handleCreateCycle(e: React.FormEvent) {
    e.preventDefault();
    if (!crop || !planted) return;
    setSaving(true);
    try {
      const c = await createCycle(id, {
        crop_name: crop,
        variety: variety || null,
        planted_at: planted,
        expected_harvest_at: expected || null,
      });
      setCycles((prev) => [c, ...prev.map((x) => (x.status === "active" ? { ...x, status: "harvested" } : x))]);
      setVariety("");
      setPlanted("");
      setExpected("");
      toast.success("Cycle started");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Create failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleEndCycle(cycleId: string) {
    const today = new Date().toISOString().slice(0, 10);
    try {
      const c = await endCycle(cycleId, today);
      setCycles((prev) => prev.map((x) => (x.id === cycleId ? c : x)));
      toast.success("Cycle ended");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleDeleteField() {
    if (!confirm("Delete this field? Analyses tagged to it will remain.")) return;
    try {
      await deleteField(id);
      toast.success("Field deleted");
      window.location.href = field ? `/farms/${field.farm_id}` : "/farms";
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <SpinnerGap size={20} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!field) {
    return (
      <div className="text-center py-24">
        <h2 className="text-headline text-lg">Field not found</h2>
        <Link href="/farms">
          <Button variant="outline" className="mt-4 gap-2 rounded-xl">
            <ArrowLeft size={14} />
            Back
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href={`/farms/${field.farm_id}`}>
            <Button variant="outline" size="sm" className="gap-2 rounded-xl">
              <ArrowLeft size={14} />
              Farm
            </Button>
          </Link>
          <div>
            <h1 className="text-headline text-2xl">{field.name}</h1>
            <p className="text-xs text-muted-foreground/60 flex items-center gap-3 mt-0.5">
              {field.crop_name && (
                <span className="flex items-center gap-1 capitalize">
                  <Leaf size={11} /> {field.crop_name}
                </span>
              )}
              {field.area_hectares != null && <span>• {field.area_hectares} ha</span>}
              {field.centroid_lat != null && field.centroid_lon != null && (
                <span className="flex items-center gap-1 tabular-nums">
                  <MapPin size={11} /> {field.centroid_lat.toFixed(2)}, {field.centroid_lon.toFixed(2)}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href={`/analyze?field=${field.id}`}>
            <Button size="sm" className="gap-2 rounded-xl">
              <MagnifyingGlass size={14} weight="bold" />
              New analysis
            </Button>
          </Link>
          <Link href={`/fields/${field.id}/alerts`}>
            <Button size="sm" variant="outline" className="gap-2 rounded-xl">
              Alerts
            </Button>
          </Link>
          <Link href={`/fields/${field.id}/applications`}>
            <Button size="sm" variant="outline" className="gap-2 rounded-xl">
              Spray log
            </Button>
          </Link>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleDeleteField}
            className="rounded-xl"
          >
            <Trash size={14} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <Card>
            <CardContent className="pt-5">
              {field.boundary ? (
                <FieldMap boundary={field.boundary} height={320} />
              ) : (
                <div className="rounded-xl bg-surface-container-low p-10 text-center text-sm text-muted-foreground/70">
                  No boundary drawn for this field.
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <Tabs defaultValue="analyses">
                <TabsList className="bg-surface-container-lowest">
                  <TabsTrigger value="analyses">Analyses ({analyses.length})</TabsTrigger>
                  <TabsTrigger value="cycles">Crop cycles ({cycles.length})</TabsTrigger>
                </TabsList>
                <TabsContent value="analyses" className="mt-5">
                  {analyses.length === 0 ? (
                    <p className="text-sm text-muted-foreground/70 py-6 text-center">
                      No analyses for this field yet.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {analyses.map((a) => {
                        const riskColor =
                          RISK_COLORS[a.risk_band as keyof typeof RISK_COLORS] || RISK_COLORS.Moderate;
                        return (
                          <Link
                            key={a.id}
                            href={`/history/${a.id}`}
                            className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-container-low transition-colors group"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium capitalize truncate">{a.crop_name}</p>
                              <p className="text-[11px] text-muted-foreground/60">
                                {new Date(a.created_at).toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}
                              </p>
                            </div>
                            <span className="flex items-center gap-1.5">
                              <span className={`h-2 w-2 rounded-full ${riskColor.bg}`} />
                              <span className="text-xs font-medium text-muted-foreground">
                                {a.risk_band}
                              </span>
                            </span>
                            <span
                              className="text-display text-base w-8 text-right"
                              style={{ color: riskColor.hex }}
                            >
                              {a.risk_score.toFixed(0)}
                            </span>
                            <ArrowUpRight
                              size={13}
                              className="text-muted-foreground/30 group-hover:text-primary transition-colors"
                            />
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </TabsContent>
                <TabsContent value="cycles" className="mt-5">
                  {cycles.length === 0 ? (
                    <p className="text-sm text-muted-foreground/70 py-6 text-center">
                      No cycles yet. Start one from the panel on the right.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {cycles.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center gap-3 rounded-xl bg-surface-container-low px-3 py-2.5"
                        >
                          <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
                            <Leaf size={15} className="text-primary" weight="fill" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm capitalize truncate">
                              {c.crop_name}
                              {c.variety ? ` — ${c.variety}` : ""}
                            </p>
                            <p className="text-[11px] text-muted-foreground/60 flex items-center gap-2">
                              <CalendarBlank size={10} />
                              Planted {c.planted_at}
                              {c.expected_harvest_at ? ` → ${c.expected_harvest_at}` : ""}
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              c.status === "active"
                                ? "bg-primary/10 text-primary"
                                : "bg-surface-container text-muted-foreground"
                            }`}
                          >
                            {c.status}
                          </span>
                          {c.status === "active" && (
                            <button
                              type="button"
                              onClick={() => handleEndCycle(c.id)}
                              className="text-xs text-muted-foreground hover:text-destructive"
                            >
                              End
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </CardHeader>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader className="pb-2">
            <CardTitle className="text-headline text-base flex items-center gap-2">
              <Plus size={16} className="text-primary" weight="bold" />
              Start a cycle
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activeCycle && (
              <div className="mb-4 rounded-xl bg-amber-50/60 p-3 text-xs text-amber-800">
                An active cycle ({activeCycle.crop_name}) will be marked harvested when you start a new one.
              </div>
            )}
            <form onSubmit={handleCreateCycle} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="c_crop">Crop</Label>
                <select
                  id="c_crop"
                  value={crop}
                  onChange={(e) => setCrop(e.target.value)}
                  className="h-10 w-full rounded-xl bg-surface-container-low px-3 text-sm outline-none"
                  required
                >
                  <option value="">Select crop…</option>
                  {CROPS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c_var">Variety (optional)</Label>
                <Input
                  id="c_var"
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                  className="h-10 rounded-xl bg-surface-container-low"
                  placeholder="e.g. Roma"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c_plant">Planted at</Label>
                <Input
                  id="c_plant"
                  type="date"
                  value={planted}
                  onChange={(e) => setPlanted(e.target.value)}
                  className="h-10 rounded-xl bg-surface-container-low"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c_exp">Expected harvest (optional)</Label>
                <Input
                  id="c_exp"
                  type="date"
                  value={expected}
                  onChange={(e) => setExpected(e.target.value)}
                  className="h-10 rounded-xl bg-surface-container-low"
                />
              </div>
              <Button
                type="submit"
                size="lg"
                className="w-full rounded-xl"
                disabled={saving || !crop || !planted}
              >
                {saving ? "Saving…" : "Start cycle"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
