import * as React from "react";
import { cn } from "@/lib/utils";

export function LiveDot({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("live-dot", className)} {...props} />;
}
