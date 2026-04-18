"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Camera,
  CloudSlash,
  CloudArrowUp,
  Queue,
  Trash,
  ArrowLeft,
  CheckCircle,
  SpinnerGap,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listFarms,
  listFields,
  type Field,
} from "@/lib/api";
import {
  enqueueAnalysis,
  flushQueue,
  listPending,
  removePending,
  cacheFarmsAndFields,
  getCachedFields,
  type PendingAnalysis,
} from "@/lib/offline-queue";
import { CROPS } from "@/lib/constants";

export default function ScoutPage() {
  const [online, setOnline] = useState(true);
  const [fields, setFields] = useState<Field[]>([]);
  const [fieldId, setFieldId] = useState<string>("");
  const [crop, setCrop] = useState<string>("tomato");
  const [pending, setPending] = useState<PendingAnalysis[]>([]);
  const [busy, setBusy] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const loadFields = useCallback(async () => {
    try {
      const { farms } = await listFarms();
      const byFarm: Record<string, Field[]> = {};
      const all: Field[] = [];
      for (const f of farms) {
        const { fields } = await listFields(f.id).catch(() => ({ fields: [] as Field[] }));
        byFarm[f.id] = fields;
        all.push(...fields);
      }
      setFields(all);
      await cacheFarmsAndFields(farms as unknown[], byFarm as Record<string, unknown[]>).catch(() => {});
    } catch {
      // Offline fallback from cache.
      const cached = await getCachedFields<Field>().catch(() => [] as Field[]);
      setFields(cached);
    }
  }, []);

  const loadPending = useCallback(async () => {
    const p = await listPending();
    setPending(p);
  }, []);

  useEffect(() => { loadFields(); loadPending(); }, [loadFields, loadPending]);

  const capture = () => inputRef.current?.click();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      let lat: number | null = null, lon: number | null = null;
      if ("geolocation" in navigator) {
        try {
          const pos = await new Promise<GeolocationPosition>((res, rej) =>
            navigator.geolocation.getCurrentPosition(res, rej, { timeout: 5000 }));
          lat = pos.coords.latitude;
          lon = pos.coords.longitude;
        } catch {}
      }
      await enqueueAnalysis({
        image_blob: file,
        filename: file.name,
        crop_name: crop,
        latitude: lat,
        longitude: lon,
        field_id: fieldId || null,
        captured_at: new Date().toISOString(),
      });
      toast.success(online ? "Captured — syncing" : "Captured — will sync when online");
      await loadPending();
      if (online) {
        await flush();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Capture failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const flush = async () => {
    setFlushing(true);
    try {
      const r = await flushQueue();
      if (r.sent > 0) toast.success(`Synced ${r.sent}`);
      if (r.failed > 0) toast.error(`${r.failed} failed — will retry`);
      await loadPending();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setFlushing(false);
    }
  };

  const drop = async (id: string) => {
    await removePending(id);
    await loadPending();
  };

  return (
    <div className="min-h-screen bg-surface">
      <div className="px-4 pt-4 pb-3 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <ArrowLeft size={14} /> Dashboard
        </Link>
        <div className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium ${online ? "bg-green-500/10 text-green-600" : "bg-destructive/10 text-destructive"}`}>
          {online ? <CheckCircle size={10} /> : <CloudSlash size={10} />}
          {online ? "Online" : "Offline"}
        </div>
      </div>

      <div className="px-4 pb-6 space-y-4 max-w-md mx-auto">
        <div>
          <h1 className="font-heading text-3xl font-semibold">Scout</h1>
          <p className="text-sm text-muted-foreground">
            Capture plants quickly. Submissions queue offline and sync when you’re back online.
          </p>
        </div>

        <Card className="p-4 space-y-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Field</label>
            <Select value={fieldId} onValueChange={(v) => setFieldId(v ?? "")}>
              <SelectTrigger><SelectValue placeholder="(optional)" /></SelectTrigger>
              <SelectContent>
                {fields.map(f => (
                  <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Crop</label>
            <Select value={crop} onValueChange={(v) => setCrop(v ?? "tomato")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CROPS.map(c => (
                  <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Card>

        <input
          type="file"
          accept="image/*"
          capture="environment"
          ref={inputRef}
          onChange={onFile}
          className="hidden"
        />
        <button
          onClick={capture}
          disabled={busy}
          className="w-full aspect-square max-h-[60vh] flex flex-col items-center justify-center gap-3 rounded-3xl gradient-primary text-primary-foreground shadow-lg disabled:opacity-60"
        >
          {busy ? <SpinnerGap size={56} className="animate-spin" /> : <Camera size={72} />}
          <span className="text-lg font-medium">{busy ? "Processing…" : "Capture"}</span>
        </button>

        <Card className="p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm">
              <Queue size={14} />
              <span>Queue: <span className="font-semibold">{pending.length}</span></span>
            </div>
            <Button size="sm" variant="outline" onClick={flush} disabled={flushing || pending.length === 0 || !online}>
              <CloudArrowUp /> {flushing ? "Syncing…" : "Sync now"}
            </Button>
          </div>
          {pending.length > 0 && (
            <div className="space-y-2 mt-3">
              {pending.map(p => (
                <div key={p.id} className="flex items-center gap-2 text-xs bg-surface-container-low rounded-lg p-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium capitalize">{p.crop_name} · {p.filename}</p>
                    <p className="text-[10px] text-muted-foreground">
                      Queued {new Date(p.queued_at).toLocaleTimeString()}
                      {p.last_error && ` · Error: ${p.last_error}`}
                    </p>
                  </div>
                  <button onClick={() => drop(p.id)} className="text-muted-foreground hover:text-destructive">
                    <Trash size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
