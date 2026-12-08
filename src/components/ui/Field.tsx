import type { ReactNode } from "react"

export interface FieldProps {
  label: string
  htmlFor?: string
  hint?: string
  error?: string
  className?: string
  children: ReactNode
}

export function Field({ label, htmlFor, hint, error, className, children }: FieldProps) {
  return (
    <div className={["ui-field", className].filter(Boolean).join(" ")}>
      <label className="ui-field-label" htmlFor={htmlFor}>{label}</label>
      <div className="ui-field-control">{children}</div>
      {hint ? <p className="ui-field-hint">{hint}</p> : null}
      {error ? <p className="ui-field-error" role="alert">{error}</p> : null}
    </div>
  )
}
