"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Plus, Leaf, MapTrifold, SpinnerGap } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CROPS } from "@/lib/constants";
import {
  getFarm,
  listFields,
  createField,
  type Farm,
  type Field,
} from "@/lib/api";
import { FieldMap } from "@/components/fields/field-map-lazy";

export default function FarmDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [farm, setFarm] = useState<Farm | null>(null);
  const [fields, setFields] = useState<Field[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [crop, setCrop] = useState<string>("");
  const [planted, setPlanted] = useState("");
  const [boundary, setBoundary] = useState<unknown | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([getFarm(id), listFields(id)])
      .then(([f, fieldsResp]) => {
        setFarm(f);
        setFields(fieldsResp.fields);
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, [id]);

  const mapBoundaries = useMemo(
    () => fields.filter((f) => f.boundary).map((f) => ({ id: f.id, name: f.name, boundary: f.boundary })),
    [fields],
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const f = await createField(id, {
        name: name.trim(),
        crop_name: crop || null,
        planted_at: planted || null,
        boundary: boundary ?? undefined,
      });
      setFields((prev) => [f, ...prev]);
      setName("");
      setCrop("");
      setPlanted("");
      setBoundary(null);
      toast.success("Field created");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Create failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <SpinnerGap size={20} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!farm) {
    return (
      <div className="text-center py-24">
        <h2 className="text-headline text-lg">Farm not found</h2>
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
      <div className="flex items-center gap-3">
        <Link href="/farms">
          <Button variant="outline" size="sm" className="gap-2 rounded-xl">
            <ArrowLeft size={14} />
            Farms
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-headline text-2xl">{farm.name}</h1>
          <p className="text-xs text-muted-foreground/60">
            {fields.length} field{fields.length === 1 ? "" : "s"}
          </p>
        </div>
        <Link href={`/farms/${farm.id}/team`}>
          <Button variant="outline" size="sm" className="gap-2 rounded-xl">
            Team
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-headline text-base flex items-center gap-2">
                <MapTrifold size={16} className="text-primary" weight="duotone" />
                Farm map
              </CardTitle>
            </CardHeader>
            <CardContent>
              {mapBoundaries.length === 0 ? (
                <div className="rounded-xl bg-surface-container-low p-10 text-center text-sm text-muted-foreground/70">
                  No fields have boundaries yet. Add a field and draw its boundary to see it here.
                </div>
              ) : (
                <FieldMap boundaries={mapBoundaries} height={420} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-headline text-base">Fields</CardTitle>
            </CardHeader>
            <CardContent>
              {fields.length === 0 ? (
                <p className="text-sm text-muted-foreground/70 py-6 text-center">
                  No fields yet. Create your first one with the form on the right.
                </p>
              ) : (
                <div className="space-y-2">
                  {fields.map((f) => (
                    <Link
                      key={f.id}
                      href={`/fields/${f.id}`}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-container-low transition-colors"
                    >
                      <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <Leaf size={15} className="text-primary" weight="fill" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">{f.name}</p>
                        <p className="text-xs text-muted-foreground/60">
                          {f.crop_name || "No crop set"}
                          {f.area_hectares ? ` • ${f.area_hectares} ha` : ""}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader className="pb-2">
            <CardTitle className="text-headline text-base flex items-center gap-2">
              <Plus size={16} className="text-primary" weight="bold" />
              Add field
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="fname">Field name</Label>
                <Input
                  id="fname"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. North Plot"
                  className="h-10 rounded-xl bg-surface-container-low"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fcrop">Crop (optional)</Label>
                <select
                  id="fcrop"
                  value={crop}
                  onChange={(e) => setCrop(e.target.value)}
                  className="h-10 w-full rounded-xl bg-surface-container-low px-3 text-sm outline-none"
                >
                  <option value="">—</option>
                  {CROPS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fplanted">Planted at (optional)</Label>
                <Input
                  id="fplanted"
                  type="date"
                  value={planted}
                  onChange={(e) => setPlanted(e.target.value)}
                  className="h-10 rounded-xl bg-surface-container-low"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Boundary (optional)</Label>
                <FieldMap
                  editable
                  boundary={boundary ?? undefined}
                  onBoundaryChange={setBoundary}
                  height={260}
                />
                <p className="text-[11px] text-muted-foreground/60">
                  Click to add vertices, double-click to finish. Leave blank to create a point-only field.
                </p>
              </div>
              <Button type="submit" size="lg" className="w-full rounded-xl" disabled={saving || !name.trim()}>
                {saving ? "Saving…" : "Create field"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
