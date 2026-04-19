"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SoilData } from "@/types";

interface SoilPanelProps {
  soil: SoilData;
}

function ratingColor(rating: string) {
  switch (rating) {
    case "Low":
      return "bg-[oklch(0.95_0.05_85)] text-[oklch(0.40_0.12_85)]";
    case "Normal":
      return "bg-moss-tint text-moss";
    case "High":
      return "bg-[oklch(0.93_0.06_45)] text-[oklch(0.42_0.14_45)]";
    case "Very High":
      return "bg-[oklch(0.90_0.08_25)] text-[oklch(0.40_0.18_25)]";
    default:
      return "bg-paper-dim text-ink-3";
  }
}

export function SoilPanel({ soil }: SoilPanelProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-5 pb-5 text-center">
            <p className="text-label-upper text-ink-4">Texture Class</p>
            <p className="text-headline text-lg mt-1.5">{soil.texture_class}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-5 text-center">
            <p className="text-label-upper text-ink-4">Vulnerability</p>
            <p className="text-display text-lg mt-1.5">{soil.vulnerability_score.toFixed(0)}%</p>
          </CardContent>
        </Card>
        {soil.ph !== null && (
          <Card>
            <CardContent className="pt-5 pb-5 text-center">
              <p className="text-label-upper text-ink-4">Soil pH</p>
              <p className="text-display text-lg mt-1.5">{soil.ph.toFixed(1)}</p>
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-headline text-base">Soil Profile</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3.5">
          {soil.properties.map((prop) => (
            <div key={prop.name} className="flex items-center justify-between text-sm">
              <span className="text-ink-3">{prop.name}</span>
              <div className="flex items-center gap-2.5">
                <span className="font-medium tabular-nums">
                  {prop.value.toFixed(1)} {prop.unit}
                </span>
                <span className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[10px] font-semibold ${ratingColor(prop.rating)}`}>
                  {prop.rating}
                </span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Texture composition */}
      {soil.sand !== null && soil.silt !== null && soil.clay !== null && (
        <Card>
          <CardHeader>
            <CardTitle className="text-headline text-base">Soil Texture Composition</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {[
              { label: "Sand", value: soil.sand },
              { label: "Silt", value: soil.silt },
              { label: "Clay", value: soil.clay },
            ].map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-ink-3">{item.label}</span>
                  <span className="font-medium tabular-nums">{item.value.toFixed(0)}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-paper-dim overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[linear-gradient(135deg,var(--moss),var(--moss-2))] transition-all duration-700 ease-[cubic-bezier(0.4,0,0.2,1)]"
                    style={{ width: `${item.value}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
