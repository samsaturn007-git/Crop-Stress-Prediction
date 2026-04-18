"use client";

import { Plant } from "@phosphor-icons/react";

interface StageBadgeProps {
  bbch: number;
  cropName?: string;
  daysSincePlanting?: number | null;
}

// Generic BBCH 10-step bands. Good enough for display — backend is the source of truth.
function genericLabel(bbch: number): string {
  if (bbch >= 89) return "Full maturity";
  if (bbch >= 80) return "Ripening";
  if (bbch >= 70) return "Fruit / grain development";
  if (bbch >= 60) return "Full flowering";
  if (bbch >= 50) return "Inflorescence emergence";
  if (bbch >= 40) return "Booting / pre-flowering";
  if (bbch >= 30) return "Stem elongation";
  if (bbch >= 20) return "Tillering / side-shoots";
  if (bbch >= 10) return "Leaf development";
  if (bbch >= 5) return "Emergence";
  return "Sowing";
}

function vulnerabilityNote(bbch: number): string | null {
  if (bbch >= 60 && bbch <= 79) {
    return "Flowering / fruit set — highest vulnerability to fungal disease.";
  }
  if (bbch >= 80) {
    return "Ripening — prefer PHI-compliant treatments.";
  }
  return null;
}

export function StageBadge({ bbch, cropName, daysSincePlanting }: StageBadgeProps) {
  const label = genericLabel(bbch);
  const note = vulnerabilityNote(bbch);
  const daysText =
    typeof daysSincePlanting === "number" ? ` (${daysSincePlanting} days after planting)` : "";
  return (
    <div className="rounded-2xl bg-surface-container-lowest p-4 shadow-[var(--shadow-ambient)] flex items-start gap-3">
      <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
        <Plant size={18} className="text-primary" weight="duotone" />
      </div>
      <div className="flex-1">
        <p className="text-label-upper text-muted-foreground/60">Growth stage</p>
        <p className="font-semibold text-sm mt-0.5">
          BBCH {bbch} — {label}
          {daysText && <span className="text-muted-foreground/60 font-medium">{daysText}</span>}
        </p>
        {cropName && (
          <p className="text-xs text-muted-foreground/60 capitalize mt-0.5">{cropName}</p>
        )}
        {note && (
          <p className="mt-1.5 text-xs text-amber-700">{note}</p>
        )}
      </div>
    </div>
  );
}
