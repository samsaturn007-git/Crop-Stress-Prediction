"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  SpinnerGap,
  MapPin,
  MagnifyingGlass,
  Lightning,
  X,
  Leaf,
} from "@phosphor-icons/react";
import { reverseGeocode } from "@/lib/geocode";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImageUpload, type ExifMetadata } from "./image-upload";
import { CropSelector } from "./crop-selector";
import {
  analyzeImage,
  listFarms,
  listFields,
  type Farm,
  type Field,
} from "@/lib/api";
import type { AnalysisResult } from "@/types";
import { useAuth } from "@/providers/auth-provider";

interface AnalysisFormProps {
  onResult: (result: AnalysisResult) => void;
  isAnalyzing: boolean;
  setIsAnalyzing: (v: boolean) => void;
  initialFieldId?: string | null;
}

interface FieldWithFarm extends Field {
  farm_name: string;
}

export function AnalysisForm({
  onResult,
  isAnalyzing,
  setIsAnalyzing,
  initialFieldId = null,
}: AnalysisFormProps) {
  const { user } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [crop, setCrop] = useState("generic");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [capturedAt, setCapturedAt] = useState<string | null>(null);
  const [placeLabel, setPlaceLabel] = useState<string | null>(null);
  const [autoFilled, setAutoFilled] = useState(false);

  const [fields, setFields] = useState<FieldWithFarm[]>([]);
  const [fieldId, setFieldId] = useState<string>(initialFieldId ?? "");

  // Load farms + fields once when authenticated.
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
            return fs.map((x) => ({ ...x, farm_name: f.name }) as FieldWithFarm);
          }),
        );
        if (!cancelled) setFields(lists.flat());
      } catch {
        /* surfaces as empty dropdown */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Re-sync fieldId if initial prop changes (e.g. deep link to /analyze?field=xxx).
  useEffect(() => {
    if (initialFieldId && initialFieldId !== fieldId) setFieldId(initialFieldId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFieldId]);

  // When a field is selected, prefill centroid + crop.
  useEffect(() => {
    if (!fieldId) return;
    const f = fields.find((x) => x.id === fieldId);
    if (!f) return;
    if (f.centroid_lat != null && f.centroid_lon != null) {
      if (!lat && !lon) {
        setLat(f.centroid_lat.toFixed(6));
        setLon(f.centroid_lon.toFixed(6));
      }
    }
    if (f.crop_name) setCrop(f.crop_name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldId, fields]);

  function handleExif(meta: ExifMetadata) {
    if (meta.latitude != null && meta.longitude != null) {
      setLat(meta.latitude.toFixed(6));
      setLon(meta.longitude.toFixed(6));
      setAutoFilled(true);
      // Auto-select field if point-in-polygon matches one the user owns.
      const match = fields.find((f) => pointInBoundary(f.boundary, meta.latitude!, meta.longitude!));
      if (match && !fieldId) {
        setFieldId(match.id);
        toast.info(`Matched field: ${match.name}`);
      }
    }
    setCapturedAt(meta.capturedAt ?? null);
  }

  function handleClearLocation() {
    setLat("");
    setLon("");
    setCapturedAt(null);
    setPlaceLabel(null);
    setAutoFilled(false);
  }

  useEffect(() => {
    const latNum = parseFloat(lat);
    const lonNum = parseFloat(lon);
    if (isNaN(latNum) || isNaN(lonNum)) {
      setPlaceLabel(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      const label = await reverseGeocode(latNum, lonNum);
      if (!cancelled) setPlaceLabel(label);
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [lat, lon]);

  const canSubmit = file && lat && lon && !isAnalyzing;

  const fieldGroups = useMemo(() => {
    const byFarm: Record<string, FieldWithFarm[]> = {};
    for (const f of fields) {
      (byFarm[f.farm_name] ??= []).push(f);
    }
    return byFarm;
  }, [fields]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !lat || !lon) return;

    const latNum = parseFloat(lat);
    const lonNum = parseFloat(lon);
    if (isNaN(latNum) || latNum < -90 || latNum > 90) {
      toast.error("Latitude must be between -90 and 90");
      return;
    }
    if (isNaN(lonNum) || lonNum < -180 || lonNum > 180) {
      toast.error("Longitude must be between -180 and 180");
      return;
    }

    setIsAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      formData.append("crop_name", crop);
      formData.append("latitude", latNum.toString());
      formData.append("longitude", lonNum.toString());
      if (capturedAt) formData.append("captured_at", capturedAt);
      if (fieldId) formData.append("field_id", fieldId);

      const result = await analyzeImage(formData);
      onResult(result);
      toast.success("Analysis complete!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Analysis failed. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleGeolocate() {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(4));
        setLon(pos.coords.longitude.toFixed(4));
        toast.success("Location detected!");
      },
      () => toast.error("Unable to get your location"),
    );
  }

  function handleUseSample() {
    setLat("28.6139");
    setLon("77.2090");
    setCrop("tomato");
    toast.info("Sample location set (New Delhi, India)");
  }

  return (
    <Card className="sticky top-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2.5 text-headline">
          <MagnifyingGlass size={20} className="text-primary" weight="duotone" />
          Input Parameters
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <ImageUpload file={file} onFileChange={setFile} onExif={handleExif} />

          <CropSelector value={crop} onChange={setCrop} />

          {user && fields.length > 0 && (
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <Leaf size={13} className="text-primary" />
                Assign to field
              </Label>
              <select
                value={fieldId}
                onChange={(e) => setFieldId(e.target.value)}
                className="h-10 w-full rounded-xl bg-surface-container-low px-3 text-sm outline-none"
              >
                <option value="">Quick analysis (no field)</option>
                {Object.entries(fieldGroups).map(([farmName, list]) => (
                  <optgroup key={farmName} label={farmName}>
                    {list.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                        {f.crop_name ? ` — ${f.crop_name}` : ""}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">Geospatial Marker</Label>
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="text-xs"
                  onClick={handleGeolocate}
                >
                  <MapPin size={12} className="mr-1" />
                  Locate
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="text-xs"
                  onClick={handleUseSample}
                >
                  Sample Site
                </Button>
                {(lat || lon) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="text-xs"
                    onClick={handleClearLocation}
                    title="Clear location"
                  >
                    <X size={12} className="mr-1" />
                    Clear
                  </Button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Input
                  placeholder="Latitude"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  className="bg-surface-container-low rounded-xl"
                />
              </div>
              <div>
                <Input
                  placeholder="Longitude"
                  value={lon}
                  onChange={(e) => setLon(e.target.value)}
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  className="bg-surface-container-low rounded-xl"
                />
              </div>
            </div>
            {(placeLabel || autoFilled) && (
              <p className="text-xs text-muted-foreground/60 flex items-center gap-1">
                <MapPin size={11} />
                {placeLabel ? (
                  <span>{placeLabel}</span>
                ) : (
                  <span>Location auto-detected from photo</span>
                )}
              </p>
            )}
          </div>

          <Button
            type="submit"
            className="w-full font-semibold rounded-xl"
            size="lg"
            disabled={!canSubmit}
          >
            {isAnalyzing ? (
              <>
                <SpinnerGap size={16} className="mr-2 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Lightning size={16} className="mr-2" weight="bold" />
                Generate Analysis Report
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ---------- helpers ----------

function pointInBoundary(geometry: unknown, lat: number, lon: number): boolean {
  if (!geometry || typeof geometry !== "object") return false;
  const g = geometry as { type?: string; coordinates?: unknown };
  if (!g.coordinates) return false;
  if (g.type === "Polygon") {
    const coords = g.coordinates as number[][][];
    if (!coords[0]) return false;
    if (!ringContains(coords[0], lat, lon)) return false;
    for (let i = 1; i < coords.length; i++) {
      if (ringContains(coords[i], lat, lon)) return false;
    }
    return true;
  }
  if (g.type === "MultiPolygon") {
    const coords = g.coordinates as number[][][][];
    for (const poly of coords) {
      if (!poly[0]) continue;
      if (ringContains(poly[0], lat, lon) && !poly.slice(1).some((h) => ringContains(h, lat, lon))) {
        return true;
      }
    }
  }
  return false;
}

function ringContains(ring: number[][], lat: number, lon: number): boolean {
  let inside = false;
  const n = ring.length;
  if (n < 3) return false;
  let j = n - 1;
  for (let i = 0; i < n; i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
    j = i;
  }
  return inside;
}
