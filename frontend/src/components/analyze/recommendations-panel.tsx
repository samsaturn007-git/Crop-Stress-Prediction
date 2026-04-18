"use client";

import { CheckCircle, ArrowRight } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface RecommendationsPanelProps {
  recommendations: string[];
}

const PRIORITY_COLORS = [
  "gradient-primary",
  "bg-primary/80",
  "bg-primary/60",
  "bg-primary/40",
  "bg-primary/25",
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
              className="flex items-start gap-4 rounded-xl p-3.5 bg-surface-container-low/50 hover:bg-surface-container-low transition-all duration-200 group"
            >
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${i === 0 ? "gradient-primary" : "bg-primary/10"}`}>
                <CheckCircle size={16} className={i === 0 ? "text-white" : "text-primary"} weight="bold" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm leading-relaxed">{rec}</p>
              </div>
              <ArrowRight size={14} className="text-muted-foreground/20 mt-1 shrink-0 group-hover:text-primary transition-colors" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
