"use client";

import { motion } from "framer-motion";
import { DownloadSimple, Warning } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RiskGauge } from "./risk-gauge";
import { PredictionsChart } from "./predictions-chart";
import { WeatherPanel } from "./weather-panel";
import { SoilPanel } from "./soil-panel";
import { RecommendationsPanel } from "./recommendations-panel";
import { ContributionChart } from "./contribution-chart";
import { ForecastChart } from "./forecast-chart";
import { getReportUrl, getImageUrl } from "@/lib/api";
import { RISK_COLORS } from "@/lib/constants";
import type { AnalysisResult } from "@/types";

interface ResultsDashboardProps {
  result: AnalysisResult;
}

export function ResultsDashboard({ result }: ResultsDashboardProps) {
  const riskColor = RISK_COLORS[result.risk_band as keyof typeof RISK_COLORS] || RISK_COLORS.Moderate;

  return (
    <div className="space-y-6">
      {/* Warnings */}
      {result.warnings.length > 0 && (
        <Card className="border-yellow-500/50 bg-yellow-500/5">
          <CardContent className="pt-4">
            {result.warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-2 text-sm text-yellow-600 dark:text-yellow-400">
                <Warning size={16} className="mt-0.5 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Top row: Risk score + Image + Primary info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-1">
          <CardContent className="pt-6 flex flex-col items-center">
            <RiskGauge score={result.risk_score} band={result.risk_band} />
            <Badge
              className={`mt-4 text-sm px-3 py-1 ${riskColor.bg} text-white`}
            >
              {result.risk_band} Risk
            </Badge>
          </CardContent>
        </Card>

        <Card className="md:col-span-1">
          <CardContent className="pt-6">
            <div className="rounded-xl overflow-hidden border border-border mb-4">
              <img
                src={getImageUrl(result.image_path)}
                alt="Analyzed crop"
                className="w-full h-40 object-cover"
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Crop</span>
                <span className="font-medium capitalize">{result.crop_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Location</span>
                <span className="font-medium">
                  {result.latitude.toFixed(2)}, {result.longitude.toFixed(2)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Analysis Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-xs text-muted-foreground">Primary Cause</p>
              <p className="font-semibold text-sm">{result.primary_cause}</p>
            </div>
            {result.secondary_cause && (
              <div>
                <p className="text-xs text-muted-foreground">Secondary Cause</p>
                <p className="font-medium text-sm">{result.secondary_cause}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground">AI Prediction</p>
              <p className="font-medium text-sm">
                {result.visual?.top_prediction.replace(/___/g, " - ").replace(/_/g, " ") || "N/A"}
              </p>
              {result.visual && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {(result.visual.top_confidence * 100).toFixed(1)}% confidence
                </p>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full mt-2"
              onClick={() => window.open(getReportUrl(result.id), "_blank")}
            >
              <DownloadSimple size={16} className="mr-2" />
              Download PDF Report
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Explanation */}
      <Card>
        <CardContent className="pt-6">
          <p className="text-sm leading-relaxed">{result.explanation}</p>
        </CardContent>
      </Card>

      {/* Detailed tabs */}
      <Tabs defaultValue="visual" className="w-full">
        <TabsList className="w-full grid grid-cols-5">
          <TabsTrigger value="visual">Visual</TabsTrigger>
          <TabsTrigger value="weather">Weather</TabsTrigger>
          <TabsTrigger value="soil">Soil</TabsTrigger>
          <TabsTrigger value="factors">Factors</TabsTrigger>
          <TabsTrigger value="actions">Actions</TabsTrigger>
        </TabsList>

        <TabsContent value="visual" className="mt-4">
          {result.visual ? (
            <PredictionsChart visual={result.visual} />
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Image analysis was not available for this analysis.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="weather" className="mt-4">
          {result.weather ? (
            <div className="space-y-6">
              <WeatherPanel weather={result.weather} />
              <ForecastChart forecast={result.weather.daily_forecast} />
            </div>
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Weather data was not available for this location.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="soil" className="mt-4">
          {result.soil ? (
            <SoilPanel soil={result.soil} />
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Soil data was not available for this location.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="factors" className="mt-4">
          <ContributionChart factors={result.contributing_factors} />
        </TabsContent>

        <TabsContent value="actions" className="mt-4">
          <RecommendationsPanel recommendations={result.recommendations} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
