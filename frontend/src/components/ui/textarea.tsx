import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-lg border border-rule bg-card px-2.5 py-2 text-base text-ink transition-colors outline-none placeholder:text-ink-4 focus-visible:border-moss focus-visible:ring-3 focus-visible:ring-moss-soft/60 disabled:cursor-not-allowed disabled:bg-paper-dim disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
