"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getImageUrl } from "@/lib/api";

interface HeatmapPanelProps {
  originalUrl: string;
  heatmapUrl?: string | null;
  heatmapBase64?: string | null;
}

type ViewMode = "original" | "heatmap" | "side-by-side";

export function HeatmapPanel({ originalUrl, heatmapUrl, heatmapBase64 }: HeatmapPanelProps) {
  const [mode, setMode] = useState<ViewMode>("side-by-side");
  const [opacity, setOpacity] = useState(65);

  const heatSrc = heatmapBase64 || (heatmapUrl ? getImageUrl(heatmapUrl) : null);
  if (!heatSrc) return null;

  const origSrc = getImageUrl(originalUrl);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-headline text-base flex items-center justify-between gap-3">
          <span>Model Attention (Grad-CAM)</span>
          <div className="flex gap-1">
            {(["original", "heatmap", "side-by-side"] as ViewMode[]).map((m) => (
              <Button
                key={m}
                type="button"
                size="xs"
                variant={mode === m ? "default" : "ghost"}
                onClick={() => setMode(m)}
                className="text-xs capitalize"
              >
                {m.replace("-", " / ")}
              </Button>
            ))}
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {mode === "side-by-side" ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <img src={origSrc} alt="Original" className="w-full rounded-xl" />
              <p className="mt-1.5 text-xs text-muted-foreground/60 text-center">Original</p>
            </div>
            <div>
              <img src={heatSrc} alt="Grad-CAM heatmap" className="w-full rounded-xl" />
              <p className="mt-1.5 text-xs text-muted-foreground/60 text-center">Heatmap</p>
            </div>
          </div>
        ) : mode === "original" ? (
          <img src={origSrc} alt="Original" className="w-full rounded-xl" />
        ) : (
          <div className="relative">
            <img src={origSrc} alt="Original" className="w-full rounded-xl" />
            <img
              src={heatSrc}
              alt="Heatmap overlay"
              className="absolute inset-0 w-full h-full object-cover rounded-xl pointer-events-none"
              style={{ opacity: opacity / 100 }}
            />
          </div>
        )}

        {mode === "heatmap" && (
          <div className="mt-4 flex items-center gap-3">
            <label className="text-xs text-muted-foreground/60 w-20">Opacity</label>
            <input
              type="range"
              min={0}
              max={100}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              className="flex-1 accent-primary"
            />
            <span className="text-xs tabular-nums text-muted-foreground/60 w-10 text-right">
              {opacity}%
            </span>
          </div>
        )}

        <p className="mt-3 text-xs text-muted-foreground/60">
          Red regions indicate areas most influential to the diagnosis.
        </p>
      </CardContent>
    </Card>
  );
}
