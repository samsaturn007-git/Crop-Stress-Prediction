"use client";

import { useEffect, useRef, useState } from "react";
import { Leaf } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getImageUrl, getSegmentation, type SegmentationResult } from "@/lib/api";

interface Props {
  analysisId: string;
  imagePath: string;
}

export function SegmentationOverlay({ analysisId, imagePath }: Props) {
  const [data, setData] = useState<SegmentationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        const r = await getSegmentation(analysisId);
        if (!alive) return;
        setData(r);
        if (r.status === "pending") {
          timer = setTimeout(poll, 3000);
        }
      } catch (e) {
        if (alive) setError((e as Error)?.message || "failed");
      }
    };
    poll();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [analysisId]);

  useEffect(() => {
    if (!data || data.status !== "ready" || !data.masks || !canvasRef.current || !imgRef.current) return;
    const canvas = canvasRef.current;
    const img = imgRef.current;
    const rect = img.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const scaleX = rect.width / (data.image_width || rect.width);
    const scaleY = rect.height / (data.image_height || rect.height);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(16, 185, 129, 0.9)";
    ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
    ctx.lineWidth = 1.5;
    for (const m of data.masks) {
      if (m.polygon.length < 3) continue;
      ctx.beginPath();
      ctx.moveTo(m.polygon[0][0] * scaleX, m.polygon[0][1] * scaleY);
      for (let i = 1; i < m.polygon.length; i++) {
        ctx.lineTo(m.polygon[i][0] * scaleX, m.polygon[i][1] * scaleY);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Lesion dots
    ctx.fillStyle = "rgba(239, 68, 68, 0.85)";
    for (const les of data.lesions || []) {
      const r = Math.max(3, Math.sqrt(les.area_px) * 0.4 * Math.min(scaleX, scaleY));
      ctx.beginPath();
      ctx.arc(les.centroid[0] * scaleX, les.centroid[1] * scaleY, r, 0, 2 * Math.PI);
      ctx.fill();
    }
  }, [data]);

  if (error || !data || data.status === "none") return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-headline text-base flex items-center gap-2">
          <Leaf size={16} className="text-primary" />
          Pixel-precise Segmentation
        </CardTitle>
      </CardHeader>
      <CardContent>
        {data.status === "pending" && (
          <p className="text-sm text-muted-foreground">Running SAM model… this may take 5–30 seconds.</p>
        )}
        {data.status === "failed" && (
          <p className="text-sm text-muted-foreground">Segmentation failed — using HSV proxy instead.</p>
        )}
        {data.status === "ready" && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-label-upper text-muted-foreground/50">Leaves</p>
                <p className="text-2xl font-semibold tabular-nums">{data.leaf_count ?? 0}</p>
              </div>
              <div>
                <p className="text-label-upper text-muted-foreground/50">Lesions</p>
                <p className="text-2xl font-semibold tabular-nums text-red-600">{data.lesion_count ?? 0}</p>
              </div>
              <div>
                <p className="text-label-upper text-muted-foreground/50">Precise severity</p>
                <p className="text-2xl font-semibold tabular-nums">{data.severity_precise?.toFixed(1) ?? "—"}%</p>
              </div>
            </div>
            <div className="relative rounded-xl overflow-hidden border">
              <img
                ref={imgRef}
                src={getImageUrl(imagePath)}
                alt="Analyzed crop"
                className="w-full block"
                onLoad={() => {
                  setData((d) => (d ? { ...d } : d));
                }}
              />
              <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
