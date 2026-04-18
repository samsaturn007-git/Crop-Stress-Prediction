"use client";

import {
  Thermometer,
  Drop,
  Wind,
  CloudRain,
  Flame,
  CloudSun,
  Waves,
} from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { WeatherData } from "@/types";

interface WeatherPanelProps {
  weather: WeatherData;
}

export function WeatherPanel({ weather }: WeatherPanelProps) {
  const current = weather.current;

  const conditions = [
    {
      icon: Thermometer,
      label: "Temperature",
      value: `${current.temperature.toFixed(1)}°C`,
      sub: current.apparent_temperature
        ? `Feels like ${current.apparent_temperature.toFixed(1)}°C`
        : undefined,
    },
    {
      icon: Drop,
      label: "Humidity",
      value: `${current.humidity.toFixed(0)}%`,
    },
    {
      icon: CloudRain,
      label: "Precipitation",
      value: `${current.precipitation.toFixed(1)} mm`,
    },
    {
      icon: Wind,
      label: "Wind Speed",
      value: `${current.wind_speed.toFixed(1)} km/h`,
    },
  ];

  const risks = [
    { label: "Heat Risk", value: weather.heat_risk, icon: Flame, color: "bg-red-500" },
    { label: "Drought Risk", value: weather.drought_risk, icon: CloudSun, color: "bg-orange-500" },
    { label: "Waterlogging", value: weather.waterlogging_risk, icon: Waves, color: "bg-blue-500" },
    { label: "Humidity Pressure", value: weather.humidity_risk, icon: Drop, color: "bg-purple-500" },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {conditions.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label}>
              <CardContent className="pt-5 pb-5">
                <div className="flex items-center gap-2 mb-2.5">
                  <Icon size={16} className="text-primary" weight="duotone" />
                  <span className="text-label-upper text-muted-foreground/50">{c.label}</span>
                </div>
                <p className="text-display text-2xl text-foreground">{c.value}</p>
                {c.sub && (
                  <p className="text-xs text-muted-foreground/50 mt-1">{c.sub}</p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-headline text-base">Weather Risk Indicators</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {risks.map((r) => {
            const Icon = r.icon;
            return (
              <div key={r.label} className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2.5">
                    <Icon size={16} className="text-muted-foreground/60" weight="duotone" />
                    <span className="font-medium">{r.label}</span>
                  </div>
                  <span className="text-display text-sm tabular-nums">{r.value.toFixed(0)}%</span>
                </div>
                <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                  <div
                    className={`h-full rounded-full ${r.color} transition-all duration-700 ease-[cubic-bezier(0.4,0,0.2,1)]`}
                    style={{ width: `${r.value}%` }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
