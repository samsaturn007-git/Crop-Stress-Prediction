import * as React from "react";

export interface SparkProps {
  values: number[];
  stroke?: string;
  fill?: boolean;
  height?: number;
  className?: string;
}

export function Spark({
  values,
  stroke = "var(--moss)",
  fill = false,
  height = 32,
  className,
}: SparkProps) {
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => ({
    x: (i / (values.length - 1)) * 100,
    y: 100 - ((v - min) / span) * 90 - 5,
  }));
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  return (
    <svg
      width="100%"
      height={height}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={{ display: "block" }}
      className={className}
    >
      {fill && (
        <path d={`${d} L 100 100 L 0 100 Z`} fill={stroke} opacity="0.15" />
      )}
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
