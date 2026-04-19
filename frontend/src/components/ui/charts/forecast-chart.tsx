"use client";

import * as React from "react";
import { stressColor, type StressKind } from "@/components/ui/primitives/risk-helpers";

export type ForecastChartStyle = "bars" | "line" | "area" | "step";

export interface ForecastPoint {
  /** Hour offset (0..n) */
  h: number;
  /** Probability 0..1 */
  p: number;
}

export interface ForecastChartProps {
  data: ForecastPoint[];
  stress?: StressKind;
  active?: number | null;
  onActive?: (idx: number | null) => void;
  chartStyle?: ForecastChartStyle;
  height?: number;
  showAxis?: boolean;
}

export function ForecastChart({
  data,
  stress,
  active,
  onActive,
  chartStyle = "bars",
  height = 200,
  showAxis = true,
}: ForecastChartProps) {
  const ref = React.useRef<HTMLDivElement | SVGSVGElement | null>(null);
  const color = stressColor(stress);

  const path = React.useMemo(() => {
    if (chartStyle === "bars" || data.length === 0) return null;
    const pts = data.map((d, i) => ({
      x: (i / (data.length - 1)) * 100,
      y: 100 - d.p * 94,
    }));
    if (chartStyle === "step") {
      const seg = pts
        .map((p, i) => {
          if (i === 0) return `M ${p.x} ${p.y}`;
          const prev = pts[i - 1];
          return `L ${p.x} ${prev.y} L ${p.x} ${p.y}`;
        })
        .join(" ");
      return { line: seg, area: `${seg} L 100 100 L 0 100 Z` };
    }
    let line = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const mx = (p0.x + p1.x) / 2;
      line += ` Q ${mx} ${p0.y}, ${mx} ${(p0.y + p1.y) / 2} T ${p1.x} ${p1.y}`;
    }
    return { line, area: `${line} L 100 100 L 0 100 Z` };
  }, [data, chartStyle]);

  const handleMove = (e: React.MouseEvent) => {
    if (!ref.current || !onActive) return;
    const r = (ref.current as Element).getBoundingClientRect();
    const x = Math.max(0, Math.min(r.width, e.clientX - r.left));
    const idx = Math.round((x / r.width) * (data.length - 1));
    onActive(idx);
  };

  if (chartStyle === "bars") {
    return (
      <div>
        <div
          className="forecast-strip"
          ref={ref as React.RefObject<HTMLDivElement>}
          style={{ height }}
          onMouseMove={handleMove}
          onMouseLeave={() => onActive?.(null)}
        >
          {data.map((d, i) => {
            const h = Math.max(4, d.p * (height - 28));
            const isActive = active === i;
            const crossed = d.p >= 0.6;
            return (
              <div
                key={i}
                className={`forecast-bar ${isActive ? "active" : ""}`}
                style={{
                  height: h,
                  background: color,
                  opacity: crossed ? 1 : 0.35 + d.p * 0.55,
                }}
              />
            );
          })}
        </div>
        {showAxis && <HourAxis data={data} active={active ?? null} />}
      </div>
    );
  }

  return (
    <div>
      <svg
        ref={ref as React.RefObject<SVGSVGElement>}
        width="100%"
        height={height}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ display: "block" }}
        onMouseMove={handleMove}
        onMouseLeave={() => onActive?.(null)}
      >
        <line
          x1="0"
          y1="43.6"
          x2="100"
          y2="43.6"
          stroke="var(--rule)"
          strokeWidth="0.25"
          strokeDasharray="1 1"
          vectorEffect="non-scaling-stroke"
        />
        <text
          x="99"
          y="42"
          fontSize="2.4"
          fill="var(--ink-4)"
          textAnchor="end"
          fontFamily="var(--font-mono)"
        >
          alert · 0.60
        </text>
        {chartStyle === "area" && path && (
          <path d={path.area} fill={color} opacity="0.18" />
        )}
        {path && (
          <path
            d={path.line}
            fill="none"
            stroke={color}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        )}
        {active != null &&
          data[active] &&
          (() => {
            const x = (active / (data.length - 1)) * 100;
            const y = 100 - data[active].p * 94;
            return (
              <>
                <line
                  x1={x}
                  y1="0"
                  x2={x}
                  y2="100"
                  stroke="var(--ink)"
                  strokeWidth="0.4"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={x}
                  cy={y}
                  r="1.8"
                  fill="var(--card)"
                  stroke={color}
                  strokeWidth="0.6"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            );
          })()}
      </svg>
      {showAxis && <HourAxis data={data} active={active ?? null} />}
    </div>
  );
}

function HourAxis({
  data,
  active,
}: {
  data: ForecastPoint[];
  active: number | null;
}) {
  if (data.length === 0) return null;
  const last = data.length - 1;
  const marks = [0, Math.floor(last / 4), Math.floor(last / 2), Math.floor((3 * last) / 4), last];
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        marginTop: 10,
        fontFamily: "var(--font-mono)",
        fontSize: 10.5,
        color: "var(--ink-4)",
      }}
    >
      {marks.map((m) => {
        const d = data[m];
        if (!d) return null;
        const pct = Math.round(d.p * 100);
        const isAct = active === m;
        return (
          <div
            key={m}
            style={{
              textAlign: "center",
              color: isAct ? "var(--ink)" : "var(--ink-4)",
            }}
          >
            <div>+{m}h</div>
            <div style={{ fontSize: 9, marginTop: 2 }}>{pct}%</div>
          </div>
        );
      })}
    </div>
  );
}
