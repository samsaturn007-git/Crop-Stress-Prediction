"use client";

interface Props {
  fieldsCovered: number;
  fieldsTotal: number;
  farmsTotal: number;
  analyses7d: number;
  analyses90d: number;
}

function Ring({
  value,
  max,
  label,
  sub,
  color = "var(--moss)",
}: {
  value: number;
  max: number;
  label: string;
  sub?: string;
  color?: string;
}) {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const size = 92;
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--rule-soft)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.4,0,0.2,1)" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[20px] font-medium leading-none tracking-[-0.03em] text-ink tnum">
            {value.toLocaleString()}
          </span>
          {sub ? (
            <span className="text-[10px] text-ink-4 mt-0.5 tnum" style={{ fontFamily: "var(--font-mono)" }}>
              {sub}
            </span>
          ) : null}
        </div>
      </div>
      <p className="eyebrow">{label}</p>
    </div>
  );
}

export function CoverageRing({
  fieldsCovered,
  fieldsTotal,
  farmsTotal,
  analyses7d,
  analyses90d,
}: Props) {
  const coveragePct = fieldsTotal > 0 ? Math.round((fieldsCovered / fieldsTotal) * 100) : 0;

  return (
    <div className="flex items-center justify-around gap-4">
      <Ring
        value={fieldsCovered}
        max={Math.max(1, fieldsTotal)}
        label="Fields covered"
        sub={`of ${fieldsTotal} · ${coveragePct}%`}
        color="var(--moss)"
      />
      <Ring
        value={farmsTotal}
        max={Math.max(1, farmsTotal)}
        label="Farms"
        color="var(--moss-2)"
      />
      <Ring
        value={analyses7d}
        max={Math.max(1, analyses90d)}
        label="Analyses · 7d"
        sub={`of ${analyses90d} · 90d`}
        color="var(--drought)"
      />
    </div>
  );
}
