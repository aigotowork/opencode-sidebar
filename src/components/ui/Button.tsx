import { forwardRef } from "react"
import type { ButtonHTMLAttributes } from "react"

export type ButtonVariant = "default" | "primary" | "danger" | "ghost"
export type ButtonSize = "md" | "sm"

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { type = "button", variant = "default", size = "md", className, ...props },
  ref,
) {
  const classes = ["btn", variant !== "default" ? variant : "", size === "sm" ? "small" : "", className]
    .filter(Boolean).join(" ")
  return <button {...props} ref={ref} type={type} className={classes} />
})
