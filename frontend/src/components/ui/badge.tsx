import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        outline:
          "border-rule-soft text-ink-2 [a]:hover:bg-paper-dim",
        ghost:
          "hover:bg-moss-tint hover:text-ink",
        link: "text-moss underline-offset-4 hover:underline",
        moss:
          "bg-moss-tint text-moss",
        heat:
          "bg-heat-soft text-[oklch(0.40_0.13_50)]",
        water:
          "bg-water-soft text-[oklch(0.35_0.10_235)]",
        drought:
          "bg-drought-soft text-[oklch(0.35_0.12_35)]",
        low:
          "bg-[oklch(0.95_0.05_150)] text-[oklch(0.30_0.10_150)]",
        mod:
          "bg-[oklch(0.95_0.05_85)] text-[oklch(0.35_0.10_70)]",
        high:
          "bg-[oklch(0.93_0.06_45)] text-[oklch(0.40_0.13_35)]",
        sev:
          "bg-[oklch(0.90_0.08_25)] text-[oklch(0.38_0.16_25)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
