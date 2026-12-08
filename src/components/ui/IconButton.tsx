import { forwardRef } from "react"
import type { ButtonHTMLAttributes } from "react"

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { type = "button", active = false, className, ...props },
  ref,
) {
  const classes = ["icon-btn", active ? "active" : "", className].filter(Boolean).join(" ")
  return <button {...props} ref={ref} type={type} className={classes} />
})
