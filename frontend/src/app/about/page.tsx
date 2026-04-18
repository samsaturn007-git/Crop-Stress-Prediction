"use client";

import { motion } from "framer-motion";
import {
  Brain,
  CloudSun,
  Flask,
  Stack,
  Warning,
  BookOpen,
  GraduationCap,
  Lightning,
  Leaf,
} from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const fadeIn = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
};

const sections = [
  {
    icon: Brain,
    title: "Neural Image Synthesis",
    color: "text-violet-600",
    bgColor: "bg-violet-500/8",
    content: [
      <>CropGuard uses a <strong className="text-foreground">pretrained MobileNetV2</strong> model fine-tuned on the <strong className="text-foreground">PlantVillage dataset</strong> for plant disease identification. The model classifies images into 38 disease/health categories across 14 crop species.</>,
      "The model was not trained by us -- it is a publicly available checkpoint from the Hugging Face model hub. Image-based inference may reflect disease/anomaly signals rather than direct abiotic stress alone.",
    ],
    badges: ["MobileNetV2", "38 Classes", "14 Crop Species", "PlantVillage Dataset"],
  },
  {
    icon: CloudSun,
    title: "Hyper-Local Meteorology",
    color: "text-sky-600",
    bgColor: "bg-sky-500/8",
    content: [
      <>Real-time weather conditions and 7-day forecasts are fetched from the <strong className="text-foreground">Open-Meteo API</strong>, a free and open-source weather service. Data includes temperature, humidity, precipitation, wind speed, evapotranspiration, and solar radiation.</>,
      "Derived risk indicators (heat stress, drought, waterlogging, humidity pressure) are computed using rule-based thresholds on the weather variables.",
    ],
    badges: ["Open-Meteo API", "7-Day Forecast", "6 Weather Variables", "4 Risk Indicators"],
  },
  {
    icon: Flask,
    title: "Sub-Surface Telemetry",
    color: "text-amber-600",
    bgColor: "bg-amber-500/8",
    content: [
      <>Soil properties are obtained from <strong className="text-foreground">SoilGrids v2.0</strong> by ISRIC -- World Soil Information. Properties include pH, organic carbon, sand/silt/clay content, bulk density, cation exchange capacity, and nitrogen.</>,
      "Soil vulnerability scoring considers pH extremes, low organic matter, extreme texture, and nutrient deficiency indicators.",
    ],
    badges: ["SoilGrids v2.0", "ISRIC", "8 Properties", "Vulnerability Scoring"],
  },
  {
    icon: Stack,
    title: "The Fusion Engine",
    color: "text-primary",
    bgColor: "bg-primary/8",
    content: [
      <>The stress fusion engine combines signals from all three data sources using a <strong className="text-foreground">transparent weighted scoring system</strong>.</>,
      "If any data source is unavailable, its weight is redistributed proportionally among the available sources. The final risk score (0-100) is mapped to bands: Low (0-24), Moderate (25-49), High (50-74), Severe (75-100).",
    ],
    weights: [
      { label: "Visual Stress Signal", weight: 40 },
      { label: "Current Weather Severity", weight: 25 },
      { label: "Forecast Severity", weight: 20 },
      { label: "Soil Vulnerability", weight: 15 },
    ],
  },
];

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <motion.div {...fadeIn} transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}>
        <div className="flex items-center gap-2.5 mb-1.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/8">
            <BookOpen size={18} className="text-primary" weight="fill" />
          </div>
          <h1 className="text-headline text-2xl text-foreground">
            Intelligence Grown From the Ground Up.
          </h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground/70 ml-[46px] max-w-lg">
          CropGuard synthesizes AI in satellite imagery, hyper-local weather data, and sub-surface telemetry to deliver field-level precision.
        </p>
      </motion.div>

      {/* Architecture Overview - Premium hero card */}
      <motion.div {...fadeIn} transition={{ delay: 0.1, ease: [0.4, 0, 0.2, 1] }}>
        <div className="rounded-3xl gradient-primary p-8 text-white relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-4">
              <Lightning size={18} weight="fill" className="text-green-300" />
              <span className="text-label-upper text-green-200/70">Our Methodology</span>
            </div>
            <h2 className="text-headline text-xl mb-2">Multi-Signal Analysis Pipeline</h2>
            <p className="text-sm text-white/50 mb-6 max-w-md">
              CropGuard analyzes crop health by combining three data signals into a unified risk score.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { step: "1", label: "Image Analysis", desc: "Disease detection via deep learning", icon: Brain },
                { step: "2", label: "Environmental Data", desc: "Weather + soil data integration", icon: CloudSun },
                { step: "3", label: "Risk Fusion", desc: "Weighted scoring & recommendations", icon: Stack },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <div key={s.step} className="rounded-2xl bg-white/[0.08] p-4 backdrop-blur-sm">
                    <div className="flex items-center gap-2.5 mb-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-xs font-bold">{s.step}</span>
                      <span className="text-sm font-semibold">{s.label}</span>
                    </div>
                    <p className="text-xs text-white/40">{s.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
          {/* Decorative */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-white/[0.03] rounded-full -translate-y-1/3 translate-x-1/4" />
          <div className="absolute bottom-0 right-20 w-32 h-32 bg-white/[0.03] rounded-full translate-y-1/3" />
        </div>
      </motion.div>

      {/* Sections */}
      <div className="space-y-5">
        {sections.map((section, i) => {
          const Icon = section.icon;
          return (
            <motion.div key={section.title} {...fadeIn} transition={{ delay: 0.15 + i * 0.05, ease: [0.4, 0, 0.2, 1] }}>
              <Card className="overflow-hidden">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-3 text-headline text-base">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${section.bgColor}`}>
                      <Icon size={20} className={section.color} weight="duotone" />
                    </div>
                    {section.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted-foreground/70 leading-relaxed">
                  {section.content.map((paragraph, j) => (
                    <p key={j}>{paragraph}</p>
                  ))}

                  {section.weights && (
                    <div className="space-y-3 pt-3">
                      {section.weights.map((w) => (
                        <div key={w.label}>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-medium text-foreground">{w.label}</span>
                            <span className="text-xs font-bold text-primary tabular-nums">{w.weight}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${w.weight}%` }}
                              transition={{ duration: 0.8, delay: 0.5 + i * 0.1, ease: [0.4, 0, 0.2, 1] }}
                              className="h-full rounded-full gradient-primary"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {section.badges && (
                    <div className="flex flex-wrap gap-2 pt-3">
                      {section.badges.map((badge) => (
                        <span key={badge} className="inline-flex items-center rounded-lg bg-surface-container-low px-2.5 py-1 text-xs font-medium text-muted-foreground/70">
                          {badge}
                        </span>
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
      <motion.div {...fadeIn} transition={{ delay: 0.4, ease: [0.4, 0, 0.2, 1] }}>
        <div className="rounded-2xl bg-amber-50/60 p-6 shadow-[var(--shadow-ambient)]">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10">
              <Warning size={20} className="text-amber-600" weight="duotone" />
            </div>
            <h3 className="text-headline text-base text-foreground">Limitations & Scientific Disclaimer</h3>
          </div>
          <div className="text-sm text-muted-foreground/70 leading-relaxed">
            <ul className="space-y-2.5">
              {[
                <>This system uses <strong className="text-foreground">pretrained models</strong> and <strong className="text-foreground">public data integrations</strong> -- no custom model training was performed.</>,
                <>It is designed as an <strong className="text-foreground">educational prototype</strong> for academic purposes.</>,
                <>It does <strong className="text-foreground">not replace</strong> agronomist judgment or professional crop management advice.</>,
                "Image-based inference reflects disease/anomaly signals rather than direct abiotic stress measurement.",
                "Final risk scores are derived from multi-signal fusion, not field-calibrated measurements.",
                "Weather and soil data accuracy depends on the resolution and availability of the underlying APIs.",
              ].map((item, j) => (
                <li key={j} className="flex items-start gap-2.5">
                  <div className="h-1.5 w-1.5 rounded-full bg-amber-400 mt-2 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </motion.div>

      {/* Academic Title */}
      <motion.div {...fadeIn} transition={{ delay: 0.45, ease: [0.4, 0, 0.2, 1] }}>
        <Card>
          <CardContent className="pt-6 pb-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/8">
                <GraduationCap size={24} className="text-primary" weight="duotone" />
              </div>
              <div>
                <p className="text-label-upper text-muted-foreground/50 mb-1.5">Academic Title</p>
                <p className="text-headline text-base text-foreground">
                  Crop Stress Prediction and Analysis using Pretrained AI Models, Weather
                  Data, and Soil Intelligence
                </p>
                <p className="mt-2 text-sm text-muted-foreground/60">
                  CropGuard: A Multi-Signal Crop Stress Analysis Platform
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
