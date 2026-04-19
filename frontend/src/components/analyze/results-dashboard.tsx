"use client";

import { DownloadSimple, Warning, Lightning } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CardHead, Eyebrow, Pill, pillToneForBand } from "@/components/ui/primitives";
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
  const riskMeta =
    RISK_COLORS[result.risk_band as keyof typeof RISK_COLORS] ||
    RISK_COLORS.Moderate;
  const bandTone = pillToneForBand(
    result.risk_band as "Low" | "Moderate" | "High" | "Severe",
  );

  return (
    <div className="space-y-6">
      {/* Warnings */}
      {result.warnings.length > 0 && (
        <div
          className="rounded-2xl p-4"
          style={{
            background:
              "color-mix(in oklab, var(--heat-soft) 70%, var(--card))",
            borderLeft: "3px solid var(--heat)",
            border: "1px solid var(--rule-soft)",
          }}
        >
          {result.warnings.map((w, i) => (
            <div
              key={i}
              className="flex items-start gap-2.5 text-sm"
              style={{ color: "oklch(0.40 0.13 50)" }}
            >
              <Warning size={16} className="mt-0.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Top row: Risk + Image + Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card className="md:col-span-1">
          <CardContent className="pt-6 pb-6 flex flex-col items-center">
            <Eyebrow style={{ marginBottom: 10 }}>Current state</Eyebrow>
            <RiskGauge score={result.risk_score} band={result.risk_band} />
            <div className="mt-4 flex items-center gap-2">
              <Pill tone={bandTone} mono>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: riskMeta.hex }}
                />
                {result.risk_band} risk
              </Pill>
            </div>
            <p className="mt-2 text-[11px] text-ink-3 text-center">
              Multi-signal fusion of visual + weather + soil
            </p>
          </CardContent>
        </Card>

        <Card className="md:col-span-1">
          <CardContent className="pt-6 pb-5">
            <div
              className="rounded-xl overflow-hidden mb-4"
              style={{ border: "1px solid var(--rule-soft)" }}
            >
              <img
                src={getImageUrl(result.image_path)}
                alt="Analyzed crop"
                className="w-full h-40 object-cover"
              />
            </div>
            <div className="space-y-2.5">
              <div className="flex justify-between text-sm">
                <span className="text-ink-3">Crop</span>
                <span className="font-medium capitalize text-ink">
                  {result.crop_name}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink-3">Location</span>
                <span
                  className="font-medium tabular-nums text-ink"
                  style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}
                >
                  {result.latitude.toFixed(2)}, {result.longitude.toFixed(2)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-1">
          <CardContent className="pt-6 pb-6">
            <CardHead title="Analysis summary" />
            <div className="space-y-3">
              <div>
                <Eyebrow>Primary cause</Eyebrow>
                <p className="font-semibold text-sm mt-1 text-ink">
                  {result.primary_cause}
                </p>
              </div>
              {result.secondary_cause && (
                <div>
                  <Eyebrow>Secondary cause</Eyebrow>
                  <p className="font-medium text-sm mt-1 text-ink">
                    {result.secondary_cause}
                  </p>
                </div>
              )}
              <div>
                <Eyebrow>AI prediction</Eyebrow>
                <p className="font-medium text-sm mt-1 text-ink">
                  {result.visual?.top_prediction
                    .replace(/___/g, " - ")
                    .replace(/_/g, " ") || "N/A"}
                </p>
                {result.visual && (
                  <Eyebrow style={{ marginTop: 2 }}>
                    {(result.visual.top_confidence * 100).toFixed(1)}% confidence
                  </Eyebrow>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full mt-2 gap-2"
                onClick={() => window.open(getReportUrl(result.id), "_blank")}
              >
                <DownloadSimple size={14} />
                Download PDF report
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Growth stage */}
      {typeof result.growth_stage_bbch === "number" && (
        <StageBadge
          bbch={result.growth_stage_bbch}
          cropName={result.crop_name}
        />
      )}

      {/* AI Explanation */}
      <div
        className="rounded-2xl p-5"
        style={{
          background: "var(--moss-tint)",
          border: "1px solid var(--rule-soft)",
        }}
      >
        <div className="flex items-center gap-2 mb-3">
          <Lightning size={14} className="text-moss" weight="fill" />
          <Eyebrow style={{ color: "var(--moss)" }}>AI intelligence</Eyebrow>
        </div>
        <p className="text-sm leading-relaxed text-ink-2">
          {result.explanation}
        </p>
      </div>

      {/* Phase 3: Abiotic stress forecast */}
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

      {/* Wave 4: Disease progression */}
      {result.persisted !== false && result.visual?.disease_flag && (
        <ProgressionForecast analysisId={result.id} />
      )}

      {/* Wave 4: SAM segmentation */}
      {result.persisted !== false && (
        <SegmentationOverlay
          analysisId={result.id}
          imagePath={result.image_path}
        />
      )}

      {/* Wave 4: NDVI */}
      {result.field_id && <NdviPanel fieldId={result.field_id} />}

      {/* Detailed tabs */}
      <Tabs defaultValue="visual" className="w-full">
        <TabsList
          className="w-full grid grid-cols-6 rounded-xl p-1"
          style={{
            background: "var(--paper-dim)",
            border: "1px solid var(--rule-soft)",
          }}
        >
          {["visual", "weather", "soil", "factors", "actions", "treatments"].map(
            (v) => (
              <TabsTrigger
                key={v}
                value={v}
                className="rounded-lg capitalize data-active:bg-card data-active:text-ink data-active:shadow-sm"
              >
                {v}
              </TabsTrigger>
            ),
          )}
        </TabsList>

        <TabsContent value="visual" className="mt-5">
          {result.visual ? (
            <div className="space-y-5">
              {(result.severity_percent ?? result.visual.severity_percent) !=
                null && (
                <SeverityIndicator
                  percent={
                    (result.severity_percent ??
                      result.visual.severity_percent) as number
                  }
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
              <CardContent className="py-14 text-center text-ink-3">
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
              <CardContent className="py-14 text-center text-ink-3">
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
              <CardContent className="py-14 text-center text-ink-3">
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
          {result.persisted === false ? (
            <p className="text-sm text-ink-3">
              Treatment plan is only available for saved analyses. Sign in and
              re-run to enable this panel.
            </p>
          ) : (
            <TreatmentPlanPanel analysisId={result.id} />
          )}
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
