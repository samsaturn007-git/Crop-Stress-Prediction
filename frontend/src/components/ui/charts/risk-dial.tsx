"use client";

import * as React from "react";
import { riskColor, stressColor, type StressKind } from "@/components/ui/primitives/risk-helpers";

export type RiskDialVariant = "gauge" | "bar" | "sparkline" | "radial";

export interface RiskDialProps {
  score: number;
  peak?: number;
  band?: string;
  stress?: StressKind;
  variant?: RiskDialVariant;
  size?: number;
}

function useAnimatedNumber(target: number, duration = 900) {
  const [v, setV] = React.useState(target);
  const fromRef = React.useRef(target);
  React.useEffect(() => {
    let raf: number;
    const start = performance.now();
    const from = fromRef.current;
    const to = target;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setV(from + (to - from) * eased);
      if (p < 1) raf = requestAnimationFrame(step);
      else fromRef.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return v;
}

export function RiskDial({
  score,
  peak,
  band,
  stress,
  variant = "gauge",
  size = 240,
}: RiskDialProps) {
  const animated = useAnimatedNumber(score);
  const v = Math.round(animated);

  if (variant === "bar") {
    return (
      <div style={{ padding: "12px 4px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div className="display" style={{ fontSize: 64 }}>
            {v}
          </div>
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              color: "var(--ink-3)",
            }}
          >
            / 100
          </div>
          {band && (
            <div
              style={{
                marginLeft: "auto",
                fontSize: 13,
                color: riskColor(v),
                fontWeight: 600,
              }}
            >
              {band}
            </div>
          )}
        </div>
        <div
          style={{
            position: "relative",
            height: 14,
            background: "var(--paper-dim)",
            borderRadius: 999,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              width: `${v}%`,
              background:
                "linear-gradient(90deg, var(--sev-low), var(--sev-mod) 50%, var(--sev-high) 75%, var(--sev-sev))",
              borderRadius: 999,
              transition: "width .4s var(--ease)",
            }}
          />
          {peak != null && (
            <div
              style={{
                position: "absolute",
                top: -4,
                bottom: -4,
                left: `${peak}%`,
                width: 2,
                background: "var(--ink)",
              }}
              title="48h peak"
            />
          )}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginTop: 6,
            fontFamily: "var(--font-mono)",
            fontSize: 10,
            color: "var(--ink-4)",
          }}
        >
          <span>0</span>
          <span>25</span>
          <span>50</span>
          <span>75</span>
          <span>100</span>
        </div>
      </div>
    );
  }

  if (variant === "sparkline") {
    const pts = Array.from(
      { length: 24 },
      (_, i) => 20 + Math.sin(i * 0.4) * 4 + (i / 24) * (v - 22),
    );
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const d = pts
      .map(
        (p, i) =>
          `${i === 0 ? "M" : "L"} ${(i / 23) * 100} ${
            40 - ((p - min) / (max - min || 1)) * 36
          }`,
      )
      .join(" ");
    return (
      <div style={{ padding: "12px 4px" }}>
        <div className="eyebrow">Current fusion score</div>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 8,
            marginTop: 6,
          }}
        >
          <div
            className="display"
            style={{ fontSize: 84, color: riskColor(v) }}
          >
            {v}
          </div>
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 13,
              color: "var(--ink-3)",
            }}
          >
            / 100
          </div>
        </div>
        {band && (
          <div
            style={{
              fontSize: 13,
              color: "var(--ink-2)",
              fontWeight: 500,
              marginTop: 4,
            }}
          >
            {band} — 24h trend
          </div>
        )}
        <svg
          width="100%"
          height="44"
          viewBox="0 0 100 44"
          preserveAspectRatio="none"
          style={{ marginTop: 12 }}
        >
          <path
            d={d}
            fill="none"
            stroke={riskColor(v)}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
    );
  }

  if (variant === "radial") {
    const r1 = 76;
    const r2 = 60;
    const c1 = 2 * Math.PI * r1;
    const c2 = 2 * Math.PI * r2;
    return (
      <div className="dial-wrap" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox="0 0 200 200">
          <circle
            cx="100"
            cy="100"
            r={r1}
            fill="none"
            stroke="var(--paper-dim)"
            strokeWidth="10"
          />
          <circle
            cx="100"
            cy="100"
            r={r1}
            fill="none"
            stroke={riskColor(v)}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={c1}
            strokeDashoffset={c1 - (v / 100) * c1}
            transform="rotate(-90 100 100)"
            style={{ transition: "stroke-dashoffset .6s var(--ease)" }}
          />
          <circle
            cx="100"
            cy="100"
            r={r2}
            fill="none"
            stroke="var(--paper-dim)"
            strokeWidth="6"
          />
          {peak != null && (
            <circle
              cx="100"
              cy="100"
              r={r2}
              fill="none"
              stroke={stressColor(stress)}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={c2}
              strokeDashoffset={c2 - (peak / 100) * c2}
              transform="rotate(-90 100 100)"
              opacity="0.85"
              style={{ transition: "stroke-dashoffset .6s var(--ease)" }}
            />
          )}
        </svg>
        <div className="dial-center">
          <div className="dial-num" style={{ color: riskColor(v) }}>
            {v}
          </div>
          {band && <div className="dial-unit">{band}</div>}
          {peak != null && (
            <div
              style={{
                marginTop: 10,
                fontSize: 11,
                fontFamily: "var(--font-mono)",
                color: stressColor(stress),
              }}
            >
              peak 48h · {peak}
            </div>
          )}
        </div>
      </div>
    );
  }

  // gauge (default — half-ring)
  const r = 84;
  const circ = Math.PI * r;
  const offset = circ - (v / 100) * circ;
  return (
    <div className="dial-wrap" style={{ width: size, height: size * 0.72 }}>
      <svg width={size} height={size * 0.72} viewBox="0 0 220 160">
        <defs>
          <linearGradient id="cg-gauge-grad" x1="0" x2="1">
            <stop offset="0" stopColor="var(--sev-low)" />
            <stop offset="0.5" stopColor="var(--sev-mod)" />
            <stop offset="0.75" stopColor="var(--sev-high)" />
            <stop offset="1" stopColor="var(--sev-sev)" />
          </linearGradient>
        </defs>
        <path
          d={`M 26 130 A ${r} ${r} 0 0 1 194 130`}
          fill="none"
          stroke="var(--paper-dim)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d={`M 26 130 A ${r} ${r} 0 0 1 194 130`}
          fill="none"
          stroke="url(#cg-gauge-grad)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset .6s var(--ease)" }}
        />
        {peak != null &&
          (() => {
            const ang = Math.PI - (peak / 100) * Math.PI;
            const x = 110 + Math.cos(ang) * r;
            const y = 130 - Math.sin(ang) * r;
            return (
              <circle
                cx={x}
                cy={y}
                r="5"
                fill={stressColor(stress)}
                stroke="white"
                strokeWidth="2"
              />
            );
          })()}
      </svg>
      <div className="dial-center" style={{ paddingTop: "12%" }}>
        <div className="dial-num" style={{ color: riskColor(v) }}>
          {v}
        </div>
        {band && <div className="dial-unit">{band} risk</div>}
      </div>
    </div>
  );
}
