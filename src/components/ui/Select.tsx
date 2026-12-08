import { forwardRef } from "react"
import type { SelectHTMLAttributes } from "react"

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  fullWidth?: boolean
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { fullWidth = false, className, ...props },
  ref,
) {
  const classes = ["select", fullWidth ? "ui-select full-width" : "", className].filter(Boolean).join(" ")
  return <select {...props} ref={ref} className={classes} />
})
