"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { RISK_COLORS } from "@/lib/constants";

interface RiskGaugeProps {
  score: number;
  band: string;
}

export function RiskGauge({ score, band }: RiskGaugeProps) {
  const [animatedScore, setAnimatedScore] = useState(0);
  const riskColor =
    RISK_COLORS[band as keyof typeof RISK_COLORS]?.hex || "#eab308";

  useEffect(() => {
    const duration = 1500;
    const start = performance.now();
    function animate(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Math.round(score * eased));
      if (progress < 1) requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);
  }, [score]);

  const radius = 70;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference - (animatedScore / 100) * circumference;

  return (
    <div className="relative flex flex-col items-center">
      <svg width="180" height="110" viewBox="0 0 180 110">
        {/* Background arc */}
        <path
          d="M 10 100 A 70 70 0 0 1 170 100"
          fill="none"
          stroke="oklch(0.94 0.005 85)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {/* Value arc */}
        <motion.path
          d="M 10 100 A 70 70 0 0 1 170 100"
          fill="none"
          stroke={riskColor}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={{ duration: 1.5, ease: [0.4, 0, 0.2, 1] }}
        />
      </svg>
      <div className="absolute top-8 flex flex-col items-center">
        <span className="text-display text-5xl" style={{ color: riskColor }}>
          {animatedScore}
        </span>
        <span className="text-label-upper text-muted-foreground/50 mt-1">Stress Level</span>
      </div>
    </div>
  );
}
