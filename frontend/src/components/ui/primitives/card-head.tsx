import * as React from "react";
import { cn } from "@/lib/utils";

export interface CardHeadProps {
  title: React.ReactNode;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}

export function CardHead({ title, sub, right, className }: CardHeadProps) {
  return (
    <div className={cn("card-head", className)}>
      <div>
        <h3>{title}</h3>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {right}
    </div>
  );
}
