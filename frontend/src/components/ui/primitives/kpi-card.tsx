import * as React from "react";
import { cn } from "@/lib/utils";
import { Eyebrow } from "./eyebrow";

export interface KpiCardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  unit?: React.ReactNode;
  meta?: React.ReactNode;
  spark?: React.ReactNode;
  tint?: string;
  className?: string;
  onClick?: () => void;
}

export function KpiCard({
  label,
  value,
  unit,
  meta,
  spark,
  tint,
  className,
  onClick,
}: KpiCardProps) {
  return (
    <div
      className={cn(
        "fi-card kpi card-hover",
        onClick && "cursor-pointer",
        className,
      )}
      onClick={onClick}
    >
      <Eyebrow>{label}</Eyebrow>
      <div className="value" style={{ color: tint || "var(--ink)" }}>
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {spark && (
        <div className="spark" style={{ marginTop: 12 }}>
          {spark}
        </div>
      )}
      {meta && <div className="meta">{meta}</div>}
    </div>
  );
}
