import { useEffect, useRef, useState } from "react"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { XIcon } from "./icons"
import { IconButton } from "./ui"
import { useI18n } from "../shared/i18n/react"

export type MediaViewerTarget =
  | {
      kind: "image"
      src: string
      alt: string
      title?: string
    }
  | {
      kind: "svg"
      svg: string
      title: string
      sourceCode?: string
    }

const MIN_ZOOM = 0.25
const MAX_ZOOM = 4
const ZOOM_STEP = 0.25

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100))
}

export function isExternalHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

interface MediaViewerProps {
  target?: MediaViewerTarget
  items?: readonly MediaViewerTarget[]
  initialIndex?: number
  onClose: () => void
}

export function MediaViewer({
  target,
  items,
  initialIndex = 0,
  onClose,
}: MediaViewerProps) {
  const { t } = useI18n()
  const gallery: readonly MediaViewerTarget[] =
    items && items.length > 0 ? items : target ? [target] : []
  const clampedInitial = Math.min(Math.max(0, initialIndex), Math.max(0, gallery.length - 1))
  const [index, setIndex] = useState(clampedInitial)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [copied, setCopied] = useState(false)
  const dragStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)

  const current = gallery[index] ?? gallery[0]
  const hasGallery = gallery.length > 1

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  function resetView() {
    setZoom(1)
    setOffset({ x: 0, y: 0 })
  }

  function stepGallery(delta: number) {
    if (gallery.length <= 1) return
    setIndex((currentIndex) => (currentIndex + delta + gallery.length) % gallery.length)
    setZoom(1)
    setOffset({ x: 0, y: 0 })
    setCopied(false)
  }

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current()
      else if (event.key === "+" || event.key === "=") setZoom((value) => clampZoom(value + ZOOM_STEP))
      else if (event.key === "-") setZoom((value) => clampZoom(value - ZOOM_STEP))
      else if (event.key === "0") {
        setZoom(1)
        setOffset({ x: 0, y: 0 })
      } else if (event.key === "ArrowLeft" && gallery.length > 1) {
        setIndex((currentIndex) => (currentIndex - 1 + gallery.length) % gallery.length)
        setZoom(1)
        setOffset({ x: 0, y: 0 })
        setCopied(false)
      } else if (event.key === "ArrowRight" && gallery.length > 1) {
        setIndex((currentIndex) => (currentIndex + 1) % gallery.length)
        setZoom(1)
        setOffset({ x: 0, y: 0 })
        setCopied(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [gallery.length])

  if (!current) return null

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    dragStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      originX: offset.x,
      originY: offset.y,
    }
    setDragging(true)
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current
    if (!start) return
    setOffset({
      x: start.originX + (event.clientX - start.x),
      y: start.originY + (event.clientY - start.y),
    })
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current) return
    dragStartRef.current = null
    setDragging(false)
    event.currentTarget.releasePointerCapture?.(event.pointerId)
  }

  function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    const delta = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP
    setZoom((value) => clampZoom(value + delta))
  }

  function handleDownload() {
    const link = document.createElement("a")
    if (current.kind === "svg") {
      const blob = new Blob([current.svg], { type: "image/svg+xml;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      link.href = url
      link.download = "diagram.svg"
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      return
    }
    link.href = current.src
    link.download = current.alt || "image"
    link.click()
  }

  async function handleCopy() {
    const text = current.kind === "svg" ? current.sourceCode ?? current.svg : current.src
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Ignore clipboard permission denial.
    }
  }

  const label =
    current.kind === "svg"
      ? current.title
      : current.title || current.alt || t("media.imageAltFallback")
  const canOpenExternal = current.kind === "image" && isExternalHttpUrl(current.src)

  return (
    <div
      className="media-viewer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="media-viewer" role="dialog" aria-modal="true" aria-label={label}>
        <div className="media-viewer-head">
          <strong className="media-viewer-title" title={label}>{label}</strong>
          {hasGallery ? (
            <span className="media-viewer-counter" aria-live="polite">
              {index + 1} / {gallery.length}
            </span>
          ) : null}
          <div className="media-viewer-controls">
            {hasGallery ? (
              <>
                <IconButton
                  type="button"
                  onClick={() => stepGallery(-1)}
                  title={t("media.previous")}
                  aria-label={t("media.previous")}
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </IconButton>
                <IconButton
                  type="button"
                  onClick={() => stepGallery(1)}
                  title={t("media.next")}
                  aria-label={t("media.next")}
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </IconButton>
              </>
            ) : null}
            <IconButton
              type="button"
              onClick={() => setZoom((value) => clampZoom(value - ZOOM_STEP))}
              disabled={zoom <= MIN_ZOOM}
              title={t("media.zoomOut")}
              aria-label={t("media.zoomOut")}
            >
              <ZoomOut size={14} aria-hidden="true" />
            </IconButton>
            <span className="media-viewer-zoom-readout" aria-live="polite">
              {Math.round(zoom * 100)}%
            </span>
            <IconButton
              type="button"
              onClick={() => setZoom((value) => clampZoom(value + ZOOM_STEP))}
              disabled={zoom >= MAX_ZOOM}
              title={t("media.zoomIn")}
              aria-label={t("media.zoomIn")}
            >
              <ZoomIn size={14} aria-hidden="true" />
            </IconButton>
            <IconButton
              type="button"
              onClick={resetView}
              title={t("media.zoomReset")}
              aria-label={t("media.zoomReset")}
            >
              <RotateCcw size={14} aria-hidden="true" />
            </IconButton>
            <IconButton
              type="button"
              onClick={() => void handleCopy()}
              title={copied ? t("media.copied") : t("media.copySource")}
              aria-label={copied ? t("media.copied") : t("media.copySource")}
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            </IconButton>
            <IconButton
              type="button"
              onClick={handleDownload}
              title={t("media.download")}
              aria-label={t("media.download")}
            >
              <Download size={14} aria-hidden="true" />
            </IconButton>
            {canOpenExternal ? (
              <a
                className="icon-btn"
                href={current.src}
                target="_blank"
                rel="noreferrer"
                title={t("media.openOriginal")}
                aria-label={t("media.openOriginal")}
              >
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            ) : null}
            <IconButton
              ref={closeRef}
              type="button"
              onClick={onClose}
              title={t("common.close")}
              aria-label={t("common.close")}
            >
              <XIcon size={14} />
            </IconButton>
          </div>
        </div>

        <div
          className={`media-viewer-stage${dragging ? " is-dragging" : ""}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
        >
          <div
            className="media-viewer-canvas"
            style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}
          >
            {current.kind === "svg" ? (
              <div className="media-viewer-svg" dangerouslySetInnerHTML={{ __html: current.svg }} />
            ) : (
              <img src={current.src} alt={current.alt} draggable={false} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
