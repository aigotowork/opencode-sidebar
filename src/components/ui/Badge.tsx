import { forwardRef } from "react"
import type { HTMLAttributes } from "react"

export type BadgeTone = "neutral" | "accent" | "context" | "ok" | "warn" | "err"

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
  pill?: boolean
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge(
  { tone = "neutral", pill = false, className, ...props },
  ref,
) {
  const classes = ["ui-badge", tone, pill ? "pill" : "", className].filter(Boolean).join(" ")
  return <span {...props} ref={ref} className={classes} />
})
