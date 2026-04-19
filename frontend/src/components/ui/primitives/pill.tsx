import * as React from "react";
import { cn } from "@/lib/utils";

type PillTone =
  | "default"
  | "low"
  | "mod"
  | "high"
  | "sev"
  | "heat"
  | "water"
  | "drought"
  | "moss";

export interface PillProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: PillTone | null;
  mono?: boolean;
}

export function Pill({
  tone = "default",
  mono = false,
  className,
  children,
  ...props
}: PillProps) {
  return (
    <span
      className={cn(
        "pill",
        mono && "mono",
        tone && tone !== "default" && tone,
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
