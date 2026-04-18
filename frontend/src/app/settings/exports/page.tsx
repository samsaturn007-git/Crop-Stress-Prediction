"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Download, Table, MapTrifold, SpinnerGap } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  downloadExport,
  listFarms,
  listFields,
  type Field,
} from "@/lib/api";
import { useI18n } from "@/i18n";

type ExportKind =
  | "analyses.csv"
  | "applications.csv"
  | "fields.geojson"
  | "analyses.geojson";

const EXPORTS: Array<{ kind: ExportKind; label: string; desc: string; icon: typeof Table }> = [
  { kind: "analyses.csv", label: "Analyses (CSV)", desc: "Flat CSV suitable for Excel or BI tools", icon: Table },
  { kind: "applications.csv", label: "Spray log (CSV)", desc: "Treatment applications — regulatory-ready format", icon: Table },
  { kind: "fields.geojson", label: "Fields (GeoJSON)", desc: "Field boundaries for QGIS / Mapbox", icon: MapTrifold },
  { kind: "analyses.geojson", label: "Analyses (GeoJSON)", desc: "Geotagged analysis points for mapping", icon: MapTrifold },
];

export default function ExportsPage() {
  const { t } = useI18n();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [fieldId, setFieldId] = useState("");
  const [fields, setFields] = useState<Field[]>([]);
  const [busy, setBusy] = useState<ExportKind | null>(null);

  useEffect(() => {
    listFarms()
      .then(async (res) => {
        const allFields: Field[] = [];
        for (const farm of res.farms) {
          const fs = await listFields(farm.id).catch(() => ({ fields: [] as Field[] }));
          allFields.push(...fs.fields);
        }
        setFields(allFields);
      })
      .catch(() => {});
  }, []);

  const run = async (kind: ExportKind) => {
    setBusy(kind);
    try {
      await downloadExport(kind, {
        field_id: fieldId || undefined,
        from: from || undefined,
        to: to || undefined,
      });
      toast.success(`Downloaded ${kind}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/settings">
          <Button variant="ghost" size="sm" className="gap-1.5">
            <ArrowLeft size={14} /> Back
          </Button>
        </Link>
        <h1 className="text-display text-2xl">{t("exports.title", "Exports & Integrations")}</h1>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-headline text-base">Filters</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="from">{t("analytics.date_from", "From")}</Label>
            <Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="to">{t("analytics.date_to", "To")}</Label>
            <Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="field">Field</Label>
            <select
              id="field"
              value={fieldId}
              onChange={(e) => setFieldId(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">All fields</option>
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {EXPORTS.map((e) => {
          const Icon = e.icon;
          return (
            <Card key={e.kind} className="card-hover">
              <CardContent className="pt-5 pb-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                    <Icon size={20} className="text-primary" weight="duotone" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">{e.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{e.desc}</p>
                  </div>
                </div>
                <Button
                  onClick={() => run(e.kind)}
                  disabled={busy !== null}
                  size="sm"
                  className="w-full mt-4 gap-1.5"
                >
                  {busy === e.kind ? (
                    <SpinnerGap size={14} className="animate-spin" />
                  ) : (
                    <Download size={14} />
                  )}
                  {t("exports.download", "Download")}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        CSVs are UTF-8 encoded with RFC 4180 escaping. GeoJSON follows the OGC spec and opens
        directly in QGIS, Mapbox Studio, and kepler.gl.
      </p>
    </div>
  );
}
