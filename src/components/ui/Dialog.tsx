import * as DialogPrimitive from "@radix-ui/react-dialog"
import type { ReactNode } from "react"

export interface DialogProps {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  busy?: boolean
  className?: string
  headerExtra?: ReactNode
  footer?: ReactNode
  children: ReactNode
}

export function Dialog({ open, title, description, onClose, busy = false, className, headerExtra, footer, children }: DialogProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => {
      if (!next && !busy) onClose()
    }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ui-dialog-overlay" />
        <DialogPrimitive.Content
          className={["ui-dialog", className].filter(Boolean).join(" ")}
          {...(description ? {} : { "aria-describedby": undefined })}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault()
          }}
          onPointerDownOutside={(event) => {
            if (busy) event.preventDefault()
          }}
        >
          <div className="ui-dialog-head">
            <DialogPrimitive.Title className="ui-dialog-title">{title}</DialogPrimitive.Title>
            {headerExtra}
          </div>
          {description ? <DialogPrimitive.Description className="ui-dialog-desc">{description}</DialogPrimitive.Description> : null}
          <div className="ui-dialog-body">{children}</div>
          {footer ? <div className="ui-dialog-footer">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
