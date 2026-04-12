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
import { Progress } from "@/components/ui/progress";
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
    {
      label: "Drought Risk",
      value: weather.drought_risk,
      icon: CloudSun,
      color: "bg-orange-500",
    },
    {
      label: "Waterlogging Risk",
      value: weather.waterlogging_risk,
      icon: Waves,
      color: "bg-blue-500",
    },
    {
      label: "Humidity Risk",
      value: weather.humidity_risk,
      icon: Drop,
      color: "bg-purple-500",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {conditions.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label}>
              <CardContent className="pt-4 pb-4">
                <div className="flex items-center gap-2 mb-2">
                  <Icon size={16} className="text-primary" />
                  <span className="text-xs text-muted-foreground">{c.label}</span>
                </div>
                <p className="text-xl font-bold">{c.value}</p>
                {c.sub && (
                  <p className="text-xs text-muted-foreground mt-0.5">{c.sub}</p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Weather Risk Indicators</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {risks.map((r) => {
            const Icon = r.icon;
            return (
              <div key={r.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <Icon size={16} className="text-muted-foreground" />
                    <span>{r.label}</span>
                  </div>
                  <span className="font-medium">{r.value.toFixed(0)}%</span>
                </div>
                <Progress value={r.value} className="h-2" />
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
