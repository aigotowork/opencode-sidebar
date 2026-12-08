import { forwardRef } from "react"
import type { HTMLAttributes } from "react"

export type NoticeTone = "info" | "status" | "error"

export interface NoticeProps extends HTMLAttributes<HTMLParagraphElement> {
  tone?: NoticeTone
}

export const Notice = forwardRef<HTMLParagraphElement, NoticeProps>(function Notice(
  { tone = "info", className, ...props },
  ref,
) {
  const classes = ["ui-notice", tone, className].filter(Boolean).join(" ")
  return (
    <p
      role={tone === "error" ? "alert" : tone === "status" ? "status" : undefined}
      {...props}
      ref={ref}
      className={classes}
    />
  )
})
