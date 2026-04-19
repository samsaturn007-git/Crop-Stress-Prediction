import * as React from "react";

export type DriversVariant = "bars" | "pills" | "sentence";

export interface Driver {
  name: string;
  /** Signed value, e.g. +0.42 / -0.18 */
  value: number;
  /** Display label for value, e.g. "+42%" */
  unit?: string;
  kind?: string;
}

export interface DriversProps {
  drivers: Driver[];
  variant?: DriversVariant;
  limit?: number;
}

export function Drivers({
  drivers,
  variant = "bars",
  limit = 5,
}: DriversProps) {
  const rows = drivers.slice(0, limit);

  if (variant === "pills") {
    return (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {rows.map((d) => (
          <span
            key={d.name}
            className="pill"
            style={{
              background: d.value > 0 ? "var(--heat-soft)" : "var(--water-soft)",
              color:
                d.value > 0
                  ? "oklch(0.38 0.13 50)"
                  : "oklch(0.35 0.10 235)",
              fontFamily: "var(--font-mono)",
              fontSize: 11,
            }}
          >
            {d.name} · {d.unit ?? formatVal(d.value)}
          </span>
        ))}
      </div>
    );
  }

  if (variant === "sentence" && rows.length >= 2) {
    const top = rows[0];
    const second = rows[1];
    return (
      <p style={{ lineHeight: 1.55, color: "var(--ink-2)", fontSize: 14 }}>
        Risk is driven primarily by{" "}
        <strong style={{ color: "var(--ink)" }}>{top.name}</strong> (
        {top.unit ?? formatVal(top.value)}) and{" "}
        <strong style={{ color: "var(--ink)" }}>{second.name}</strong> (
        {second.unit ?? formatVal(second.value)}). Contributing factors include{" "}
        {rows
          .slice(2, 4)
          .map((r) => r.name)
          .join(", ") || "weather and soil signals"}
        .
      </p>
    );
  }

  // bars (default — SHAP-like, positive right, negative left)
  if (rows.length === 0) return null;
  const maxAbs = Math.max(...rows.map((d) => Math.abs(d.value)));
  return (
    <div>
      {rows.map((d) => {
        const pct = (Math.abs(d.value) / (maxAbs || 1)) * 50;
        return (
          <div key={d.name} className="driver-row">
            <div className="driver-label">{d.name}</div>
            <div className="driver-track">
              <div
                style={{
                  position: "absolute",
                  left: "50%",
                  top: 0,
                  bottom: 0,
                  width: 1,
                  background: "var(--rule)",
                }}
              />
              <div
                className={`driver-fill ${d.value > 0 ? "pos" : "neg"}`}
                style={{
                  left: d.value > 0 ? "50%" : `${50 - pct}%`,
                  width: `${pct}%`,
                }}
              />
            </div>
            <div className="driver-val">{d.unit ?? formatVal(d.value)}</div>
          </div>
        );
      })}
    </div>
  );
}

function formatVal(v: number): string {
  const sign = v > 0 ? "+" : "";
  return `${sign}${(v * 100).toFixed(0)}%`;
}
