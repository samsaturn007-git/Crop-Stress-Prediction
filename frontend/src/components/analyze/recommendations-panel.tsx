"use client";

import { CheckCircle, ArrowRight } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface RecommendationsPanelProps {
  recommendations: string[];
}

const PRIORITY_COLORS = [
  "bg-[linear-gradient(135deg,var(--moss),var(--moss-2))]",
  "bg-moss/80",
  "bg-moss/60",
  "bg-moss/40",
  "bg-moss/25",
];

export function RecommendationsPanel({ recommendations }: RecommendationsPanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-headline text-base">AI Recommended Protocol</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {recommendations.map((rec, i) => (
            <div
              key={i}
              className="flex items-start gap-4 rounded-xl p-3.5 bg-paper-dim/50 hover:bg-paper-dim transition-all duration-200 group"
            >
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${i === 0 ? "bg-[linear-gradient(135deg,var(--moss),var(--moss-2))]" : "bg-moss-tint"}`}>
                <CheckCircle size={16} className={i === 0 ? "text-white" : "text-moss"} weight="bold" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm leading-relaxed">{rec}</p>
              </div>
              <ArrowRight size={14} className="text-ink-3/20 mt-1 shrink-0 group-hover:text-moss transition-colors" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
