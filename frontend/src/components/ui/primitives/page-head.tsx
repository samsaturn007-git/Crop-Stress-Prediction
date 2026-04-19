import * as React from "react";
import { cn } from "@/lib/utils";
import { Eyebrow } from "./eyebrow";

export interface PageHeadProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHead({
  eyebrow,
  title,
  sub,
  actions,
  className,
}: PageHeadProps) {
  return (
    <div className={cn("page-head", className)}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <div
        className="row between"
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 16,
          marginTop: eyebrow ? 8 : 0,
        }}
      >
        <div>
          <h1>{title}</h1>
          {sub && <div className="sub">{sub}</div>}
        </div>
        {actions && (
          <div
            className="row"
            style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
