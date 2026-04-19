"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Warning, Drop, Leaf, ClockCounterClockwise, CurrencyDollar, ShieldWarning } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Pill } from "@/components/ui/primitives";
import {
  ApiError,
  getTreatmentPlan,
  logTreatmentForAnalysis,
  type Treatment,
  type TreatmentPlan,
} from "@/lib/api";

function TreatmentCard({
  treatment,
  onLog,
}: {
  treatment: Treatment;
  onLog: (t: Treatment) => void;
}) {
  return (
    <Card className={`p-4 space-y-2 ${treatment.stage_excluded ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-medium">{treatment.name}</h4>
          {treatment.active_ingredient && (
            <p className="text-xs text-ink-3">{treatment.active_ingredient}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          {treatment.organic && (
            <Pill tone="low" mono>
              <Leaf size={10} weight="fill" /> Organic
            </Pill>
          )}
          {treatment.stage_excluded && (
            <Pill tone="sev" mono>
              Stage excluded
            </Pill>
          )}
        </div>
      </div>

      {treatment.phi_warning && (
        <div
          className="flex items-start gap-2 rounded-lg p-2 text-xs"
          style={{
            background:
              "color-mix(in oklab, var(--heat-soft) 70%, var(--card))",
            color: "oklch(0.40 0.13 50)",
            borderLeft: "3px solid var(--heat)",
          }}
        >
          <Warning size={14} className="mt-0.5 shrink-0" />
          <span>{treatment.phi_warning}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <Drop size={12} className="text-ink-3" />
          <span className="text-ink-3">Dosage:</span>
          <span className="font-medium">{treatment.dosage_per_ha ?? "—"}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <ClockCounterClockwise size={12} className="text-ink-3" />
          <span className="text-ink-3">PHI:</span>
          <span className="font-medium">{treatment.phi_days ?? 0}d</span>
        </div>
        <div className="flex items-center gap-1.5">
          <ShieldWarning size={12} className="text-ink-3" />
          <span className="text-ink-3">REI:</span>
          <span className="font-medium">{treatment.rei_hours ?? 0}h</span>
        </div>
        <div className="flex items-center gap-1.5">
          <CurrencyDollar size={12} className="text-ink-3" />
          <span className="text-ink-3">Cost:</span>
          <span className="font-medium">
            {treatment.total_cost_usd != null ? `$${treatment.total_cost_usd}` : "—"}
          </span>
        </div>
      </div>

      {treatment.notes && (
        <p className="text-xs text-ink-3 italic">{treatment.notes}</p>
      )}

      <Button size="sm" variant="outline" className="w-full" onClick={() => onLog(treatment)}>
        Log application
      </Button>
    </Card>
  );
}

export function TreatmentPlanPanel({ analysisId }: { analysisId: string }) {
  const [plan, setPlan] = useState<TreatmentPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [logging, setLogging] = useState(false);
  const [active, setActive] = useState<Treatment | null>(null);
  const [form, setForm] = useState({ dosage_applied: "", area_hectares: "", operator: "", notes: "" });

  const load = useCallback(async () => {
    if (!analysisId) {
      setMissing(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setMissing(false);
    try {
      const p = await getTreatmentPlan(analysisId);
      setPlan(p);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setMissing(true);
      } else {
        setError(e instanceof Error ? e.message : "Failed to load treatments");
      }
    } finally {
      setLoading(false);
    }
  }, [analysisId]);

  useEffect(() => { load(); }, [load]);

  const openLog = (t: Treatment) => {
    setActive(t);
    setForm({
      dosage_applied: t.dosage_total ?? t.dosage_per_ha ?? "",
      area_hectares: plan?.area_hectares ? String(plan.area_hectares) : "",
      operator: "",
      notes: "",
    });
    setLogOpen(true);
  };

  const submit = async () => {
    if (!active) return;
    setLogging(true);
    try {
      await logTreatmentForAnalysis(analysisId, {
        treatment_name: active.name,
        active_ingredient: active.active_ingredient ?? undefined,
        dosage_applied: form.dosage_applied,
        area_hectares: form.area_hectares ? parseFloat(form.area_hectares) : undefined,
        cost_usd: active.total_cost_usd ?? undefined,
        operator: form.operator,
        notes: form.notes,
      });
      toast.success("Application logged");
      setLogOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to log");
    } finally {
      setLogging(false);
    }
  };

  // Silently hide when the analysis isn't persisted yet — nothing useful
  // to render until the row exists.
  if (missing) return null;
  if (loading) return <p className="text-sm text-ink-3">Loading treatment plan…</p>;
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!plan) return null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="text-base">Treatment Plan</CardTitle>
            <p className="text-xs text-ink-3 mt-1">{plan.disease_label}</p>
          </div>
          <div className="text-xs text-ink-3 text-right">
            <p>Area: {plan.area_hectares} ha</p>
            {plan.days_to_harvest != null && (
              <p>{plan.days_to_harvest} days to harvest</p>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="conventional">
          <TabsList>
            <TabsTrigger value="conventional">Conventional ({plan.conventional.length})</TabsTrigger>
            <TabsTrigger value="organic">Organic ({plan.organic.length})</TabsTrigger>
            <TabsTrigger value="biological">Biological ({plan.biological.length})</TabsTrigger>
            <TabsTrigger value="cultural">Cultural</TabsTrigger>
          </TabsList>
          <TabsContent value="conventional" className="mt-4 space-y-3">
            {plan.conventional.map((t, i) => (
              <TreatmentCard key={`conv-${i}`} treatment={t} onLog={openLog} />
            ))}
            {plan.conventional.length === 0 && (
              <p className="text-xs text-ink-3">No conventional treatments catalogued.</p>
            )}
          </TabsContent>
          <TabsContent value="organic" className="mt-4 space-y-3">
            {plan.organic.map((t, i) => (
              <TreatmentCard key={`org-${i}`} treatment={t} onLog={openLog} />
            ))}
            {plan.organic.length === 0 && (
              <p className="text-xs text-ink-3">No organic treatments catalogued.</p>
            )}
          </TabsContent>
          <TabsContent value="biological" className="mt-4 space-y-2">
            {plan.biological.map((b, i) => (
              <div key={`bio-${i}`} className="flex justify-between p-3 rounded-lg bg-paper-dim">
                <span className="text-sm">{b.name}</span>
                <span className="text-xs text-ink-3">{b.rate}</span>
              </div>
            ))}
            {plan.biological.length === 0 && (
              <p className="text-xs text-ink-3">No biological controls catalogued.</p>
            )}
          </TabsContent>
          <TabsContent value="cultural" className="mt-4 space-y-2">
            <ul className="list-disc list-inside text-sm space-y-1">
              {plan.cultural_practices.map((p, i) => (
                <li key={`cult-${i}`}>{p}</li>
              ))}
            </ul>
          </TabsContent>
        </Tabs>

        <p className="text-[10px] text-ink-3 mt-4 italic">{plan.disclaimer}</p>
      </CardContent>

      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log application · {active?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Dosage applied</Label>
              <Input value={form.dosage_applied} onChange={e => setForm(f => ({ ...f, dosage_applied: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Area (ha)</Label>
              <Input value={form.area_hectares} onChange={e => setForm(f => ({ ...f, area_hectares: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Operator</Label>
              <Input value={form.operator} onChange={e => setForm(f => ({ ...f, operator: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
            <Button onClick={submit} disabled={logging} className="w-full">
              {logging ? "Saving…" : "Save application"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
