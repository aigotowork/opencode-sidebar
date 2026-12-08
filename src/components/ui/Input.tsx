import { forwardRef } from "react"
import type { InputHTMLAttributes } from "react"

export type InputSize = "md" | "sm"

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: InputSize
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { size = "md", className, ...props },
  ref,
) {
  const classes = ["input", size === "sm" ? "ui-input small" : "", className].filter(Boolean).join(" ")
  return <input {...props} ref={ref} className={classes} />
})
