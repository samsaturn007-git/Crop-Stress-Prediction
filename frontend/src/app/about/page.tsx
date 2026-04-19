"use client";

import { motion } from "framer-motion";
import {
  Brain,
  CloudSun,
  Flask,
  Stack,
  Warning,
  GraduationCap,
  Lightning,
} from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Eyebrow, PageHead, Pill } from "@/components/ui/primitives";

const fadeIn = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
};

const sections = [
  {
    icon: Brain,
    title: "Neural image synthesis",
    accent: "var(--moss)",
    accentSoft: "var(--moss-tint)",
    content: [
      <>
        CropGuard uses a{" "}
        <strong className="text-ink">pretrained MobileNetV2</strong> model
        fine-tuned on the{" "}
        <strong className="text-ink">PlantVillage dataset</strong> for plant
        disease identification. The model classifies images into 38 disease /
        health categories across 14 crop species.
      </>,
      "The model was not trained by us — it is a publicly available checkpoint from the Hugging Face model hub. Image-based inference may reflect disease/anomaly signals rather than direct abiotic stress alone.",
    ],
    badges: ["MobileNetV2", "38 Classes", "14 Crop Species", "PlantVillage Dataset"],
  },
  {
    icon: CloudSun,
    title: "Hyper-local meteorology",
    accent: "var(--water)",
    accentSoft: "var(--water-soft)",
    content: [
      <>
        Real-time weather conditions and 7-day forecasts are fetched from the{" "}
        <strong className="text-ink">Open-Meteo API</strong>, a free and
        open-source weather service. Data includes temperature, humidity,
        precipitation, wind speed, evapotranspiration, and solar radiation.
      </>,
      "Derived risk indicators (heat stress, drought, waterlogging, humidity pressure) are computed using rule-based thresholds on the weather variables.",
    ],
    badges: ["Open-Meteo API", "7-Day Forecast", "6 Weather Variables", "4 Risk Indicators"],
  },
  {
    icon: Flask,
    title: "Sub-surface telemetry",
    accent: "var(--drought)",
    accentSoft: "var(--drought-soft)",
    content: [
      <>
        Soil properties are obtained from{" "}
        <strong className="text-ink">SoilGrids v2.0</strong> by ISRIC — World
        Soil Information. Properties include pH, organic carbon, sand/silt/clay
        content, bulk density, cation exchange capacity, and nitrogen.
      </>,
      "Soil vulnerability scoring considers pH extremes, low organic matter, extreme texture, and nutrient deficiency indicators.",
    ],
    badges: ["SoilGrids v2.0", "ISRIC", "8 Properties", "Vulnerability Scoring"],
  },
  {
    icon: Stack,
    title: "The fusion engine",
    accent: "var(--moss-2)",
    accentSoft: "var(--moss-soft)",
    content: [
      <>
        The stress fusion engine combines signals from all three data sources
        using a{" "}
        <strong className="text-ink">transparent weighted scoring system</strong>.
      </>,
      "If any data source is unavailable, its weight is redistributed proportionally among the available sources. The final risk score (0-100) is mapped to bands: Low (0-24), Moderate (25-49), High (50-74), Severe (75-100).",
    ],
    weights: [
      { label: "Visual stress signal", weight: 40 },
      { label: "Current weather severity", weight: 25 },
      { label: "Forecast severity", weight: 20 },
      { label: "Soil vulnerability", weight: 15 },
    ],
  },
];

export default function AboutPage() {
  return (
    <div className="page animate-in" style={{ padding: 0, maxWidth: 880 }}>
      <PageHead
        eyebrow="Documentation · methodology"
        title="Intelligence grown from the ground up."
        sub="CropGuard synthesizes AI on satellite imagery, hyper-local weather data, and sub-surface telemetry to deliver field-level precision."
      />

      {/* Architecture overview hero */}
      <motion.div
        {...fadeIn}
        transition={{ ease: [0.4, 0, 0.2, 1] }}
        style={{ marginBottom: "var(--gap)" }}
      >
        <div
          className="rounded-3xl p-8 text-white relative overflow-hidden"
          style={{
            background:
              "linear-gradient(135deg, var(--moss), var(--moss-2))",
          }}
        >
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-4">
              <Lightning size={14} weight="fill" style={{ color: "white" }} />
              <span
                className="uppercase"
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 10.5,
                  letterSpacing: "0.08em",
                  color: "rgba(255,255,255,0.7)",
                }}
              >
                Our methodology
              </span>
            </div>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 500,
                fontSize: 22,
                marginBottom: 8,
              }}
            >
              Multi-signal analysis pipeline
            </h2>
            <p
              className="text-sm mb-6 max-w-md"
              style={{ color: "rgba(255,255,255,0.7)" }}
            >
              CropGuard analyzes crop health by combining three data signals
              into a unified risk score.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { step: "1", label: "Image analysis", desc: "Disease detection via deep learning", icon: Brain },
                { step: "2", label: "Environmental data", desc: "Weather + soil data integration", icon: CloudSun },
                { step: "3", label: "Risk fusion", desc: "Weighted scoring & recommendations", icon: Stack },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <div
                    key={s.step}
                    className="rounded-2xl p-4 backdrop-blur-sm"
                    style={{ background: "rgba(255,255,255,0.08)" }}
                  >
                    <div className="flex items-center gap-2.5 mb-2">
                      <span
                        className="grid h-7 w-7 place-items-center rounded-lg text-xs font-bold"
                        style={{ background: "rgba(255,255,255,0.18)" }}
                      >
                        {s.step}
                      </span>
                      <Icon size={16} weight="duotone" />
                      <span className="text-sm font-semibold">{s.label}</span>
                    </div>
                    <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 12 }}>
                      {s.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
          <div
            className="absolute top-0 right-0 w-48 h-48 rounded-full"
            style={{
              background: "rgba(255,255,255,0.04)",
              transform: "translate(25%, -33%)",
            }}
          />
          <div
            className="absolute bottom-0 right-20 w-32 h-32 rounded-full"
            style={{
              background: "rgba(255,255,255,0.04)",
              transform: "translateY(33%)",
            }}
          />
        </div>
      </motion.div>

      {/* Sections */}
      <div className="space-y-5">
        {sections.map((section, i) => {
          const Icon = section.icon;
          return (
            <motion.div
              key={section.title}
              {...fadeIn}
              transition={{ delay: 0.05 + i * 0.05, ease: [0.4, 0, 0.2, 1] }}
            >
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-3 text-headline text-base">
                    <div
                      className="grid h-10 w-10 place-items-center rounded-xl"
                      style={{ background: section.accentSoft }}
                    >
                      <Icon
                        size={20}
                        weight="duotone"
                        style={{ color: section.accent }}
                      />
                    </div>
                    {section.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-ink-3 leading-relaxed">
                  {section.content.map((paragraph, j) => (
                    <p key={j}>{paragraph}</p>
                  ))}

                  {section.weights && (
                    <div className="space-y-3 pt-3">
                      {section.weights.map((w) => (
                        <div key={w.label}>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-medium text-ink">
                              {w.label}
                            </span>
                            <span
                              className="tabular-nums text-xs font-semibold"
                              style={{
                                fontFamily: "var(--font-mono)",
                                color: section.accent,
                              }}
                            >
                              {w.weight}%
                            </span>
                          </div>
                          <div
                            className="h-2 rounded-full overflow-hidden"
                            style={{ background: "var(--paper-dim)" }}
                          >
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${w.weight}%` }}
                              transition={{
                                duration: 0.8,
                                delay: 0.3 + i * 0.1,
                                ease: [0.4, 0, 0.2, 1],
                              }}
                              className="h-full rounded-full"
                              style={{ background: section.accent }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {section.badges && (
                    <div className="flex flex-wrap gap-2 pt-3">
                      {section.badges.map((badge) => (
                        <Pill key={badge} mono>
                          {badge}
                        </Pill>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Limitations */}
      <motion.div
        {...fadeIn}
        transition={{ delay: 0.3, ease: [0.4, 0, 0.2, 1] }}
        style={{ marginTop: "var(--gap)" }}
      >
        <div
          className="rounded-2xl p-6"
          style={{
            background:
              "color-mix(in oklab, var(--heat-soft) 70%, var(--card))",
            border: "1px solid var(--rule-soft)",
          }}
        >
          <div className="flex items-center gap-3 mb-4">
            <div
              className="grid h-10 w-10 place-items-center rounded-xl"
              style={{ background: "var(--heat-soft)" }}
            >
              <Warning size={20} className="text-heat" weight="duotone" />
            </div>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 500,
                fontSize: 17,
              }}
            >
              Limitations & scientific disclaimer
            </h3>
          </div>
          <ul className="space-y-2.5 text-sm text-ink-2 leading-relaxed">
            {[
              <>
                This system uses{" "}
                <strong>pretrained models</strong> and{" "}
                <strong>public data integrations</strong> — no custom model
                training was performed.
              </>,
              <>It is designed as an <strong>educational prototype</strong> for academic purposes.</>,
              <>It does <strong>not replace</strong> agronomist judgment or professional crop management advice.</>,
              "Image-based inference reflects disease/anomaly signals rather than direct abiotic stress measurement.",
              "Final risk scores are derived from multi-signal fusion, not field-calibrated measurements.",
              "Weather and soil data accuracy depends on the resolution and availability of the underlying APIs.",
            ].map((item, j) => (
              <li key={j} className="flex items-start gap-2.5">
                <div
                  className="h-1.5 w-1.5 rounded-full mt-2 shrink-0"
                  style={{ background: "var(--heat)" }}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </motion.div>

      {/* Academic title */}
      <motion.div
        {...fadeIn}
        transition={{ delay: 0.35, ease: [0.4, 0, 0.2, 1] }}
        style={{ marginTop: "var(--gap)" }}
      >
        <Card>
          <CardContent className="pt-6 pb-6">
            <div className="flex items-start gap-4">
              <div
                className="grid h-12 w-12 place-items-center rounded-2xl shrink-0"
                style={{ background: "var(--moss-tint)" }}
              >
                <GraduationCap size={24} className="text-moss" weight="duotone" />
              </div>
              <div>
                <Eyebrow>Academic title</Eyebrow>
                <p
                  className="text-ink mt-1.5"
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 500,
                    fontSize: 17,
                    lineHeight: 1.3,
                  }}
                >
                  Crop stress prediction and analysis using pretrained AI models,
                  weather data, and soil intelligence
                </p>
                <p className="mt-2 text-sm text-ink-3">
                  CropGuard: A multi-signal crop stress analysis platform
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
