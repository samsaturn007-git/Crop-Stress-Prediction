"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import type { SoilData } from "@/types";

interface SoilPanelProps {
  soil: SoilData;
}

function ratingColor(rating: string) {
  switch (rating) {
    case "Low":
      return "bg-yellow-500/10 text-yellow-600 border-yellow-500/20";
    case "Normal":
      return "bg-primary/10 text-primary border-primary/20";
    case "High":
      return "bg-orange-500/10 text-orange-600 border-orange-500/20";
    case "Very High":
      return "bg-red-500/10 text-red-600 border-red-500/20";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export function SoilPanel({ soil }: SoilPanelProps) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-4 text-center">
            <p className="text-xs text-muted-foreground">Texture Class</p>
            <p className="text-lg font-bold mt-1">{soil.texture_class}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-center">
            <p className="text-xs text-muted-foreground">Vulnerability Score</p>
            <p className="text-lg font-bold mt-1">{soil.vulnerability_score.toFixed(0)}%</p>
          </CardContent>
        </Card>
        {soil.ph !== null && (
          <Card>
            <CardContent className="pt-4 text-center">
              <p className="text-xs text-muted-foreground">Soil pH</p>
              <p className="text-lg font-bold mt-1">{soil.ph.toFixed(1)}</p>
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Soil Properties</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {soil.properties.map((prop) => (
            <div key={prop.name} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span>{prop.name}</span>
                <div className="flex items-center gap-2">
                  <span className="font-medium">
                    {prop.value.toFixed(1)} {prop.unit}
                  </span>
                  <Badge variant="outline" className={`text-xs ${ratingColor(prop.rating)}`}>
                    {prop.rating}
                  </Badge>
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Texture triangle (simplified bars) */}
      {soil.sand !== null && soil.silt !== null && soil.clay !== null && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Soil Texture Composition</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-sm">
                <span>Sand</span>
                <span className="font-medium">{soil.sand.toFixed(0)}%</span>
              </div>
              <Progress value={soil.sand} className="h-3" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-sm">
                <span>Silt</span>
                <span className="font-medium">{soil.silt.toFixed(0)}%</span>
              </div>
              <Progress value={soil.silt} className="h-3" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-sm">
                <span>Clay</span>
                <span className="font-medium">{soil.clay.toFixed(0)}%</span>
              </div>
              <Progress value={soil.clay} className="h-3" />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
