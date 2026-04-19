"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudArrowUp, Play, X } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createBatch, registerBatchImages, submitBatch, type PresignedUpload } from "@/lib/api";

type Item = {
  file: File;
  status: "pending" | "uploading" | "done" | "failed";
  publicUrl?: string;
  storageKey?: string;
  latitude?: number | null;
  longitude?: number | null;
  error?: string;
};

async function extractExifGps(file: File): Promise<{ lat: number | null; lon: number | null }> {
  try {
    const exifr = (await import("exifr")).default;
    const data = await exifr.gps(file);
    return { lat: data?.latitude ?? null, lon: data?.longitude ?? null };
  } catch {
    return { lat: null, lon: null };
  }
}

async function uploadToSignedUrl(upload: PresignedUpload, file: File): Promise<boolean> {
  if (!upload.upload_url) return false;
  try {
    const res = await fetch(upload.upload_url, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": file.type || "image/jpeg" },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export default function NewBatchPage() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState("");
  const [cropName, setCropName] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const next = Array.from(files).map((f) => ({ file: f, status: "pending" as const }));
    setItems((prev) => [...prev, ...next]);
  };

  const remove = (idx: number) => {
    if (isRunning) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const run = async () => {
    if (items.length === 0) return;
    setIsRunning(true);
    try {
      const res = await createBatch({ name: name || undefined, file_count: items.length });
      const uploads = res.uploads;

      // Upload in parallel batches of 5
      const concurrency = 5;
      const working = [...items];
      const registered: Array<{ storage_key: string; public_url: string; latitude?: number | null; longitude?: number | null; crop_name?: string | null }> = [];

      for (let i = 0; i < working.length; i += concurrency) {
        const slice = working.slice(i, i + concurrency);
        await Promise.all(
          slice.map(async (_it, j) => {
            const idx = i + j;
            const it = working[idx];
            const upload = uploads[idx];
            setItems((prev) => prev.map((p, k) => (k === idx ? { ...p, status: "uploading" } : p)));
            const gps = await extractExifGps(it.file);
            const ok = await uploadToSignedUrl(upload, it.file);
            if (ok) {
              registered.push({
                storage_key: upload.storage_key,
                public_url: upload.public_url,
                latitude: gps.lat,
                longitude: gps.lon,
                crop_name: cropName || null,
              });
              setItems((prev) =>
                prev.map((p, k) =>
                  k === idx ? { ...p, status: "done", publicUrl: upload.public_url, storageKey: upload.storage_key, latitude: gps.lat, longitude: gps.lon } : p,
                ),
              );
            } else {
              setItems((prev) =>
                prev.map((p, k) => (k === idx ? { ...p, status: "failed", error: "upload failed" } : p)),
              );
            }
          }),
        );
      }

      if (registered.length === 0) {
        setIsRunning(false);
        return;
      }
      await registerBatchImages(res.batch.id, registered);
      await submitBatch(res.batch.id);
      router.push(`/batches/${res.batch.id}`);
    } finally {
      setIsRunning(false);
    }
  };

  const doneCount = items.filter((i) => i.status === "done").length;
  const failCount = items.filter((i) => i.status === "failed").length;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-headline text-2xl">New Batch</h1>
        <p className="text-sm text-ink-3">Drop dozens or hundreds of geotagged drone images to process as one mission.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-headline text-base">Batch Metadata</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-ink-3">Name</label>
              <input
                className="w-full mt-1 rounded-lg bg-card border border-rule px-3 py-2 text-sm text-ink"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Tomato field — 2026-04-18 drone run"
              />
            </div>
            <div>
              <label className="text-sm text-ink-3">Crop (applied to all images)</label>
              <input
                className="w-full mt-1 rounded-lg bg-card border border-rule px-3 py-2 text-sm text-ink"
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                placeholder="Tomato"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div
            className="rounded-2xl border-2 border-dashed border-moss/30 p-10 text-center cursor-pointer hover:bg-moss/5 transition"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              addFiles(e.dataTransfer.files);
            }}
          >
            <CloudArrowUp size={40} className="mx-auto text-moss" />
            <p className="mt-3 text-sm font-medium">Drop images here or click to select</p>
            <p className="text-xs text-ink-3 mt-1">JPEG/PNG, geotagged preferred. Up to hundreds at a time.</p>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="image/*"
              className="hidden"
              onChange={(e) => addFiles(e.target.files)}
            />
          </div>

          {items.length > 0 && (
            <div className="mt-5 space-y-2 max-h-72 overflow-y-auto">
              {items.map((it, i) => (
                <div key={i} className="flex items-center justify-between rounded-lg bg-paper-dim px-3 py-2 text-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="truncate text-ink">{it.file.name}</span>
                    <span className="text-xs text-ink-3 flex-shrink-0" style={{ fontFamily: "var(--font-mono)" }}>
                      {(it.file.size / 1024).toFixed(0)} KB
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[10px] uppercase font-semibold tracking-wider"
                      style={{
                        fontFamily: "var(--font-mono)",
                        color:
                          it.status === "done"
                            ? "var(--moss)"
                            : it.status === "failed"
                            ? "var(--heat)"
                            : "var(--ink-3)",
                      }}
                    >
                      {it.status}
                    </span>
                    {!isRunning && (
                      <button onClick={() => remove(i)} className="text-ink-3 hover:text-ink">
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {items.length > 0 && (
            <div className="mt-5 flex items-center justify-between">
              <p className="text-sm text-ink-3">
                {items.length} files — {doneCount} uploaded, {failCount} failed
              </p>
              <Button onClick={run} disabled={isRunning || items.length === 0} className="gap-2">
                <Play size={14} weight="fill" />
                {isRunning ? "Uploading…" : "Start Batch"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
