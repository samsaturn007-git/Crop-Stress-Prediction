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
  ArrowRight,
  Leaf,
  Lightning,
} from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const fadeIn = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

const sections = [
  {
    icon: Brain,
    title: "Image Analysis Model",
    color: "text-violet-600",
    bgColor: "bg-violet-50",
    content: [
      <>CropGuard uses a <strong className="text-foreground">pretrained MobileNetV2</strong> model fine-tuned on the <strong className="text-foreground">PlantVillage dataset</strong> for plant disease identification. The model classifies images into 38 disease/health categories across 14 crop species.</>,
      "The model was not trained by us -- it is a publicly available checkpoint from the Hugging Face model hub. Image-based inference may reflect disease/anomaly signals rather than direct abiotic stress alone.",
    ],
    badges: ["MobileNetV2", "38 Classes", "14 Crop Species", "PlantVillage Dataset"],
  },
  {
    icon: CloudSun,
    title: "Weather Data",
    color: "text-sky-600",
    bgColor: "bg-sky-50",
    content: [
      <>Real-time weather conditions and 7-day forecasts are fetched from the <strong className="text-foreground">Open-Meteo API</strong>, a free and open-source weather service. Data includes temperature, humidity, precipitation, wind speed, evapotranspiration, and solar radiation.</>,
      "Derived risk indicators (heat stress, drought, waterlogging, humidity pressure) are computed using rule-based thresholds on the weather variables.",
    ],
    badges: ["Open-Meteo API", "7-Day Forecast", "6 Weather Variables", "4 Risk Indicators"],
  },
  {
    icon: Flask,
    title: "Soil Data",
    color: "text-amber-600",
    bgColor: "bg-amber-50",
    content: [
      <>Soil properties are obtained from <strong className="text-foreground">SoilGrids v2.0</strong> by ISRIC -- World Soil Information. Properties include pH, organic carbon, sand/silt/clay content, bulk density, cation exchange capacity, and nitrogen.</>,
      "Soil vulnerability scoring considers pH extremes, low organic matter, extreme texture, and nutrient deficiency indicators.",
    ],
    badges: ["SoilGrids v2.0", "ISRIC", "8 Properties", "Vulnerability Scoring"],
  },
  {
    icon: Stack,
    title: "Fusion Engine",
    color: "text-primary",
    bgColor: "bg-primary/10",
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
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <motion.div {...fadeIn} transition={{ duration: 0.3 }}>
        <div className="flex items-center gap-2 mb-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <BookOpen size={16} className="text-primary" weight="fill" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Documentation</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          How CropGuard works, its methodology, limitations, and the technology behind it.
        </p>
      </motion.div>

      {/* Architecture Overview */}
      <motion.div {...fadeIn} transition={{ delay: 0.1 }}>
        <div className="rounded-2xl gradient-primary p-6 text-white">
          <div className="flex items-center gap-2 mb-3">
            <Lightning size={18} weight="fill" className="text-green-300" />
            <span className="text-xs font-semibold uppercase tracking-wider text-green-200">How It Works</span>
          </div>
          <h2 className="text-lg font-bold mb-2">Multi-Signal Analysis Pipeline</h2>
          <p className="text-sm text-white/70 mb-4">
            CropGuard analyzes crop health by combining three data signals into a unified risk score.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { step: "1", label: "Image AI", desc: "Disease detection via deep learning" },
              { step: "2", label: "Environmental", desc: "Weather + soil data integration" },
              { step: "3", label: "Risk Fusion", desc: "Weighted scoring & recommendations" },
            ].map((s) => (
              <div key={s.step} className="rounded-xl bg-white/10 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-xs font-bold">{s.step}</span>
                  <span className="text-sm font-semibold">{s.label}</span>
                </div>
                <p className="text-xs text-white/60">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Sections */}
      <div className="space-y-4">
        {sections.map((section, i) => {
          const Icon = section.icon;
          return (
            <motion.div key={section.title} {...fadeIn} transition={{ delay: 0.15 + i * 0.05 }}>
              <Card className="border-0 shadow-sm overflow-hidden">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-3 text-base font-semibold">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${section.bgColor}`}>
                      <Icon size={18} className={section.color} weight="duotone" />
                    </div>
                    {section.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted-foreground">
                  {section.content.map((paragraph, j) => (
                    <p key={j}>{paragraph}</p>
                  ))}

                  {section.weights && (
                    <div className="space-y-2 pt-2">
                      {section.weights.map((w) => (
                        <div key={w.label}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-medium text-foreground">{w.label}</span>
                            <span className="text-xs font-bold text-primary">{w.weight}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${w.weight}%` }}
                              transition={{ duration: 0.8, delay: 0.5 + i * 0.1 }}
                              className="h-full rounded-full bg-primary"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {section.badges && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {section.badges.map((badge) => (
                        <Badge key={badge} variant="secondary" className="text-xs font-medium">
                          {badge}
                        </Badge>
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
      <motion.div {...fadeIn} transition={{ delay: 0.4 }}>
        <Card className="border-amber-200 bg-amber-50/50 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-3 text-base font-semibold">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100">
                <Warning size={18} className="text-amber-600" weight="duotone" />
              </div>
              Limitations & Disclaimer
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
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
                  <div className="h-1.5 w-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </motion.div>

      {/* Academic Title */}
      <motion.div {...fadeIn} transition={{ delay: 0.45 }}>
        <Card className="border-0 shadow-sm">
          <CardContent className="pt-6 pb-6">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                <GraduationCap size={22} className="text-primary" weight="duotone" />
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Academic Title</p>
                <p className="font-bold text-foreground">
                  Crop Stress Prediction and Analysis using Pretrained AI Models, Weather
                  Data, and Soil Intelligence
                </p>
                <p className="mt-1.5 text-sm text-muted-foreground">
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
