import * as React from "react";
import { riskColor } from "@/components/ui/primitives/risk-helpers";

export interface HeatmapField {
  id: string;
  name: string;
  crop?: string;
  risk: number;
}

export interface FieldHeatmapGridProps {
  fields: HeatmapField[];
  cols?: number;
  onSelect?: (f: HeatmapField) => void;
}

export function FieldHeatmapGrid({
  fields,
  cols = 12,
  onSelect,
}: FieldHeatmapGridProps) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gap: 4,
      }}
    >
      {fields.map((f, i) => {
        const color = riskColor(f.risk);
        return (
          <div
            key={`${f.id}-${i}`}
            className="heatmap-cell"
            title={`${f.name}${f.crop ? ` · ${f.crop}` : ""} · risk ${f.risk}`}
            onClick={() => onSelect?.(f)}
            style={{
              background: color,
              opacity: 0.25 + (f.risk / 100) * 0.75,
            }}
          />
        );
      })}
    </div>
  );
}
