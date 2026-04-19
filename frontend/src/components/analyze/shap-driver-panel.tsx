"use client";

import { useState } from "react";
import { CaretDown, Brain } from "@phosphor-icons/react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { FeatureAttribution } from "@/types";

interface ShapDriverPanelProps {
  drivers: FeatureAttribution[];
}

const FEATURE_LABELS: Record<string, string> = {
  t_air: "Air temperature",
  rh: "Relative humidity",
  precip: "Precipitation",
  wind: "Wind speed",
  et0: "Reference evapotranspiration",
  vpd: "Vapor pressure deficit",
  gdd_cum: "Growing degree days (cum)",
  spi_7d: "SPI 7-day",
  spi_14d: "SPI 14-day",
  spi_30d: "SPI 30-day",
  dtr: "Diurnal temperature range",
  soil_water_balance: "Soil water balance",
  sand_pct: "Soil sand %",
  clay_pct: "Soil clay %",
  silt_pct: "Soil silt %",
  ph: "Soil pH",
  organic_carbon: "Soil organic carbon",
  bulk_density: "Soil bulk density",
};

function prettyFeature(name: string): string {
  return (
    FEATURE_LABELS[name] ||
    name.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export function ShapDriverPanel({ drivers }: ShapDriverPanelProps) {
  const [open, setOpen] = useState(true);

  if (!drivers.length) return null;

  const data = drivers
    .slice()
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, 5)
    .map((d) => ({
      feature: prettyFeature(d.feature),
      contribution: +d.contribution.toFixed(4),
    }));

  const maxAbs = Math.max(...data.map((d) => Math.abs(d.contribution)), 1e-6);

  return (
    <Card>
      <CardHeader
        className="pb-2 cursor-pointer md:cursor-default"
        onClick={() => setOpen((s) => !s)}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Brain size={16} className="text-primary" weight="duotone" />
            <CardTitle className="text-headline text-base">
              Model Drivers (XAI)
            </CardTitle>
          </div>
          <button
            type="button"
            className="md:hidden h-7 w-7 rounded-lg hover:bg-surface-container-low flex items-center justify-center"
            aria-label={open ? "Collapse" : "Expand"}
          >
            <CaretDown
              size={14}
              className={`transition-transform ${open ? "rotate-180" : ""}`}
            />
          </button>
        </div>
        <p className="text-xs text-muted-foreground/70 mt-1">
          Integrated-gradients attribution for the dominant stress class — green
          pushes probability up, red pulls it down.
        </p>
      </CardHeader>
      <CardContent
        className={`${open ? "block" : "hidden"} md:block`}
      >
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ left: 8, right: 24, top: 4, bottom: 4 }}
            >
              <XAxis
                type="number"
                domain={[-maxAbs * 1.1, maxAbs * 1.1]}
                tick={{ fontSize: 10, fill: "oklch(0.48 0.01 85)" }}
                tickFormatter={(v) => v.toFixed(2)}
              />
              <YAxis
                type="category"
                dataKey="feature"
                width={140}
                tick={{ fontSize: 11, fill: "oklch(0.35 0.01 85)" }}
              />
              <Tooltip
                formatter={(v) => Number(v).toFixed(4)}
                contentStyle={{
                  backgroundColor: "oklch(1 0 0 / 0.92)",
                  backdropFilter: "blur(12px)",
                  border: "none",
                  borderRadius: "12px",
                  boxShadow: "0 20px 40px -12px rgba(0, 54, 41, 0.12)",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="contribution" radius={[4, 4, 4, 4]}>
                {data.map((d, i) => (
                  <Cell
                    key={i}
                    fill={d.contribution >= 0 ? "#10b981" : "#ef4444"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
