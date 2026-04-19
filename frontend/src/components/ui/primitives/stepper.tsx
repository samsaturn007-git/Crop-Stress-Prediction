import * as React from "react";
import { cn } from "@/lib/utils";

export interface StepperStep {
  label: React.ReactNode;
}

export interface StepperProps {
  steps: StepperStep[];
  current: number; // zero-indexed
  className?: string;
}

export function Stepper({ steps, current, className }: StepperProps) {
  return (
    <div className={cn("stepper", className)}>
      {steps.map((s, i) => {
        const state = i < current ? "done" : i === current ? "current" : "";
        return (
          <React.Fragment key={i}>
            <div className={cn("step", state)}>
              <span className="num">{i + 1}</span>
              <span className="lbl">{s.label}</span>
            </div>
            {i < steps.length - 1 && <div className="step-line" />}
          </React.Fragment>
        );
      })}
    </div>
  );
}
