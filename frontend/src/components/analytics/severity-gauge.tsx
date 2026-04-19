"use client";

interface Props {
  p50: number | null;
  p90: number | null;
  p99: number | null;
}

function tone(v: number): string {
  if (v < 25) return "var(--sev-low)";
  if (v < 50) return "var(--sev-mod)";
  if (v < 75) return "var(--sev-high)";
  return "var(--sev-sev)";
}

function Row({
  label,
  value,
  description,
}: {
  label: string;
  value: number | null;
  description: string;
}) {
  const v = value ?? 0;
  const pct = Math.max(0, Math.min(100, v));
  const color = tone(pct);

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="eyebrow">{label}</span>
          <span className="text-[11px] text-ink-4">{description}</span>
        </div>
        <span className="font-display text-[22px] font-medium leading-none tracking-[-0.03em] text-ink tnum">
          {value === null ? "—" : pct.toFixed(0)}
          <span className="text-[12px] text-ink-3 ml-0.5">%</span>
        </span>
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-rule-soft">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
    </div>
  );
}

export function SeverityGauge({ p50, p90, p99 }: Props) {
  if (p50 === null && p90 === null && p99 === null) {
    return (
      <div className="flex h-[180px] items-center justify-center text-sm text-ink-3">
        No severity data yet
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <Row label="P50" value={p50} description="median lesion coverage" />
      <Row label="P90" value={p90} description="top decile" />
      <Row label="P99" value={p99} description="worst cases" />
    </div>
  );
}
