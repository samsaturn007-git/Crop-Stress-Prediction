"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Download, Plus } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  listFieldApplications,
  logFieldApplication,
  type TreatmentApplication,
} from "@/lib/api";

function toCsv(apps: TreatmentApplication[]): string {
  const headers = ["applied_at", "treatment_name", "active_ingredient", "dosage_applied", "area_hectares", "cost_usd", "operator", "notes"];
  const rows = apps.map(a => headers.map(h => {
    const v = (a as unknown as Record<string, unknown>)[h];
    if (v == null) return "";
    const s = String(v).replace(/"/g, '""');
    return /[",\n]/.test(s) ? `"${s}"` : s;
  }).join(","));
  return [headers.join(","), ...rows].join("\n");
}

export default function FieldApplicationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [apps, setApps] = useState<TreatmentApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    treatment_name: "",
    active_ingredient: "",
    dosage_applied: "",
    area_hectares: "",
    cost_usd: "",
    operator: "",
    notes: "",
    applied_at: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { applications } = await listFieldApplications(id);
      setApps(applications);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    if (!form.treatment_name) return;
    setSaving(true);
    try {
      const created = await logFieldApplication(id, {
        treatment_name: form.treatment_name,
        active_ingredient: form.active_ingredient || undefined,
        dosage_applied: form.dosage_applied || undefined,
        area_hectares: form.area_hectares ? parseFloat(form.area_hectares) : undefined,
        cost_usd: form.cost_usd ? parseFloat(form.cost_usd) : undefined,
        operator: form.operator || undefined,
        notes: form.notes || undefined,
        applied_at: form.applied_at || undefined,
      });
      setApps(a => [created, ...a]);
      setDialogOpen(false);
      setForm({ treatment_name: "", active_ingredient: "", dosage_applied: "", area_hectares: "", cost_usd: "", operator: "", notes: "", applied_at: "" });
      toast.success("Application logged");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const downloadCsv = () => {
    const csv = toCsv(apps);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `spray-records-${id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-auto p-6 md:p-8 space-y-6">
      <Link href={`/fields/${id}`} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft size={14} /> Back to field
      </Link>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Spray records</h1>
          <p className="text-sm text-muted-foreground">
            All treatments logged against this field. Export for regulatory compliance.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={downloadCsv} disabled={apps.length === 0}>
            <Download /> Export CSV
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger render={<Button size="sm"><Plus /> Log application</Button>} />
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Log new application</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Product</Label>
                  <Input value={form.treatment_name} onChange={e => setForm(f => ({ ...f, treatment_name: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label>Active ingredient</Label>
                  <Input value={form.active_ingredient} onChange={e => setForm(f => ({ ...f, active_ingredient: e.target.value }))} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Dosage</Label>
                    <Input value={form.dosage_applied} onChange={e => setForm(f => ({ ...f, dosage_applied: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Area (ha)</Label>
                    <Input value={form.area_hectares} onChange={e => setForm(f => ({ ...f, area_hectares: e.target.value }))} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Cost (USD)</Label>
                    <Input value={form.cost_usd} onChange={e => setForm(f => ({ ...f, cost_usd: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Applied at</Label>
                    <Input type="datetime-local" value={form.applied_at} onChange={e => setForm(f => ({ ...f, applied_at: e.target.value }))} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Operator</Label>
                  <Input value={form.operator} onChange={e => setForm(f => ({ ...f, operator: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label>Notes</Label>
                  <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
                </div>
                <Button onClick={submit} disabled={saving} className="w-full">
                  {saving ? "Saving…" : "Save"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!loading && apps.length === 0 && (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No applications logged yet.
        </Card>
      )}
      <div className="space-y-2">
        {apps.map(a => (
          <Card key={a.id} className="p-4">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-medium">{a.treatment_name}</p>
              <p className="text-xs text-muted-foreground tabular-nums">{new Date(a.applied_at).toLocaleDateString()}</p>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {[
                a.active_ingredient,
                a.dosage_applied && `${a.dosage_applied}`,
                a.area_hectares != null && `${a.area_hectares} ha`,
                a.cost_usd != null && `$${a.cost_usd}`,
                a.operator,
              ].filter(Boolean).join(" · ")}
            </p>
            {a.notes && <p className="text-xs text-muted-foreground mt-1 italic">{a.notes}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}
