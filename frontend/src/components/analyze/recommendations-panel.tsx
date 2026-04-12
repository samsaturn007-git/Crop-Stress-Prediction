"use client";

import { CheckCircle } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface RecommendationsPanelProps {
  recommendations: string[];
}

export function RecommendationsPanel({ recommendations }: RecommendationsPanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Recommended Actions</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {recommendations.map((rec, i) => (
            <div key={i} className="flex items-start gap-3">
              <CheckCircle size={20} className="text-primary mt-0.5 shrink-0" weight="bold" />
              <p className="text-sm leading-relaxed">{rec}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
