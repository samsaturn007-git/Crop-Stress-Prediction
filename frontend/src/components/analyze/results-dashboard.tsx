"use client";

import { motion } from "framer-motion";
import { DownloadSimple, Warning, Leaf, Lightning } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RiskGauge } from "./risk-gauge";
import { PredictionsChart } from "./predictions-chart";
import { WeatherPanel } from "./weather-panel";
import { SoilPanel } from "./soil-panel";
import { RecommendationsPanel } from "./recommendations-panel";
import { ContributionChart } from "./contribution-chart";
import { ForecastChart } from "./forecast-chart";
import { StressForecastChart } from "./stress-forecast-chart";
import { LeadTimeAlert } from "./lead-time-alert";
import { ShapDriverPanel } from "./shap-driver-panel";
import { SeverityIndicator } from "./severity-indicator";
import { HeatmapPanel } from "./heatmap-panel";
import { ChatDrawer } from "./chat-drawer";
import { StageBadge } from "./stage-badge";
import { TreatmentPlanPanel } from "./treatment-plan";
import { ProgressionForecast } from "./progression-forecast";
import { NdviPanel } from "./ndvi-panel";
import { SegmentationOverlay } from "./segmentation-overlay";
import { CommentsPanel } from "./comments-panel";
import { ShareDialog } from "@/components/share/share-dialog";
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
        <div className="rounded-2xl bg-amber-50/60 p-4 shadow-[var(--shadow-ambient)]">
          {result.warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2.5 text-sm text-amber-700">
              <Warning size={16} className="mt-0.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Top row: Risk score + Image + Primary info - Asymmetric 1:1:1 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card className="md:col-span-1">
          <CardContent className="pt-6 pb-6 flex flex-col items-center">
            <p className="text-label-upper text-muted-foreground/60 mb-2">
              Current State
            </p>
            <RiskGauge score={result.risk_score} band={result.risk_band} />
            <div className="mt-4 flex items-center gap-2">
              <span className={`h-3 w-3 rounded-full ${riskColor.bg}`} />
              <span className="text-sm font-semibold">{result.risk_band} Risk</span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground/60 text-center">
              Multi-signal fusion of visual + weather + soil
            </p>
          </CardContent>
        </Card>

        <Card className="md:col-span-1">
          <CardContent className="pt-6 pb-5">
            <div className="rounded-2xl overflow-hidden mb-4">
              <img
                src={getImageUrl(result.image_path)}
                alt="Analyzed crop"
                className="w-full h-40 object-cover"
              />
            </div>
            <div className="space-y-2.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground/60">Crop</span>
                <span className="font-medium capitalize">{result.crop_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground/60">Location</span>
                <span className="font-medium tabular-nums">
                  {result.latitude.toFixed(2)}, {result.longitude.toFixed(2)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-headline text-base">Analysis Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-label-upper text-muted-foreground/50">Primary Cause</p>
              <p className="font-semibold text-sm mt-0.5">{result.primary_cause}</p>
            </div>
            {result.secondary_cause && (
              <div>
                <p className="text-label-upper text-muted-foreground/50">Secondary Cause</p>
                <p className="font-medium text-sm mt-0.5">{result.secondary_cause}</p>
              </div>
            )}
            <div>
              <p className="text-label-upper text-muted-foreground/50">AI Prediction</p>
              <p className="font-medium text-sm mt-0.5">
                {result.visual?.top_prediction.replace(/___/g, " - ").replace(/_/g, " ") || "N/A"}
              </p>
              {result.visual && (
                <p className="text-xs text-muted-foreground/50 mt-0.5">
                  {(result.visual.top_confidence * 100).toFixed(1)}% confidence
                </p>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full mt-2 gap-2"
              onClick={() => window.open(getReportUrl(result.id), "_blank")}
            >
              <DownloadSimple size={14} />
              Download PDF Report
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Growth stage (when analysis is tagged to a cycle) */}
      {typeof result.growth_stage_bbch === "number" && (
        <StageBadge
          bbch={result.growth_stage_bbch}
          cropName={result.crop_name}
        />
      )}

      {/* AI Explanation */}
      <div className="rounded-2xl bg-surface-container-lowest p-5 shadow-[var(--shadow-ambient)]">
        <div className="flex items-center gap-2 mb-3">
          <Lightning size={14} className="text-primary" weight="fill" />
          <span className="text-label-upper text-primary/60">AI Intelligence</span>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground/80">{result.explanation}</p>
      </div>

      {/* Phase 3: Abiotic stress forecast (lead-time banner + 48h chart + XAI drivers) */}
      {result.stress_forecast && (
        <div className="space-y-5">
          <LeadTimeAlert forecast={result.stress_forecast} />
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            <div className="lg:col-span-3">
              <StressForecastChart forecast={result.stress_forecast} />
            </div>
            <div className="lg:col-span-2">
              <ShapDriverPanel drivers={result.stress_forecast.top_drivers} />
            </div>
          </div>
        </div>
      )}

      {/* Wave 4: Disease progression forecast */}
      {result.visual?.disease_flag && <ProgressionForecast analysisId={result.id} />}

      {/* Wave 4: SAM segmentation overlay */}
      <SegmentationOverlay analysisId={result.id} imagePath={result.image_path} />

      {/* Wave 4: NDVI satellite panel (when analysis is field-linked) */}
      {result.field_id && <NdviPanel fieldId={result.field_id} />}

      {/* Detailed tabs - styled for tonal layering */}
      <Tabs defaultValue="visual" className="w-full">
        <TabsList className="w-full grid grid-cols-6 bg-surface-container-lowest rounded-xl p-1 shadow-[var(--shadow-ambient)]">
          <TabsTrigger value="visual" className="rounded-lg data-active:gradient-primary data-active:text-white">Visual</TabsTrigger>
          <TabsTrigger value="weather" className="rounded-lg data-active:gradient-primary data-active:text-white">Weather</TabsTrigger>
          <TabsTrigger value="soil" className="rounded-lg data-active:gradient-primary data-active:text-white">Soil</TabsTrigger>
          <TabsTrigger value="factors" className="rounded-lg data-active:gradient-primary data-active:text-white">Factors</TabsTrigger>
          <TabsTrigger value="actions" className="rounded-lg data-active:gradient-primary data-active:text-white">Actions</TabsTrigger>
          <TabsTrigger value="treatments" className="rounded-lg data-active:gradient-primary data-active:text-white">Treatments</TabsTrigger>
        </TabsList>

        <TabsContent value="visual" className="mt-5">
          {result.visual ? (
            <div className="space-y-5">
              {(result.severity_percent ?? result.visual.severity_percent) != null && (
                <SeverityIndicator
                  percent={(result.severity_percent ?? result.visual.severity_percent) as number}
                  cropName={result.crop_name}
                />
              )}
              {(result.visual.heatmap_base64 || result.heatmap_url) && (
                <HeatmapPanel
                  originalUrl={result.image_path}
                  heatmapUrl={result.heatmap_url}
                  heatmapBase64={result.visual.heatmap_base64}
                />
              )}
              <PredictionsChart visual={result.visual} />
            </div>
          ) : (
            <Card>
              <CardContent className="py-14 text-center text-muted-foreground/50">
                Image analysis was not available for this analysis.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="weather" className="mt-5">
          {result.weather ? (
            <div className="space-y-6">
              <WeatherPanel weather={result.weather} />
              <ForecastChart forecast={result.weather.daily_forecast} />
            </div>
          ) : (
            <Card>
              <CardContent className="py-14 text-center text-muted-foreground/50">
                Weather data was not available for this location.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="soil" className="mt-5">
          {result.soil ? (
            <SoilPanel soil={result.soil} />
          ) : (
            <Card>
              <CardContent className="py-14 text-center text-muted-foreground/50">
                Soil data was not available for this location.
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="factors" className="mt-5">
          <ContributionChart factors={result.contributing_factors} />
        </TabsContent>

        <TabsContent value="actions" className="mt-5">
          <RecommendationsPanel recommendations={result.recommendations} />
        </TabsContent>

        <TabsContent value="treatments" className="mt-5">
          <TreatmentPlanPanel analysisId={result.id} />
        </TabsContent>
      </Tabs>

      <div className="flex items-center justify-end">
        <ShareDialog analysisId={result.id} />
      </div>

      <CommentsPanel analysisId={result.id} imagePath={result.image_path} />

      <ChatDrawer analysisId={result.id} />
    </div>
  );
}
