import { useState } from "react"
import { ExternalLink, ImageOff, Maximize2 } from "lucide-react"
import { IconButton } from "./ui"
import { MediaViewer, isExternalHttpUrl, type MediaViewerTarget } from "./MediaViewer"
import { useMediaGallery } from "./MediaGalleryContext"
import { useI18n } from "../shared/i18n/react"

const SAFE_IMAGE_SCHEMES = /^(?:https?:|blob:|data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml);)/i

export function isSafeImageSrc(src: string | undefined): src is string {
  if (!src) return false
  const trimmed = src.trim()
  return SAFE_IMAGE_SCHEMES.test(trimmed)
}

const MARKDOWN_IMAGE_RE = /!\[([^\]]*)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)/g

/** Extracts safe Markdown images in document order for gallery navigation. */
export function extractMarkdownImages(markdown: string): MediaViewerTarget[] {
  const results: MediaViewerTarget[] = []
  for (const match of markdown.matchAll(MARKDOWN_IMAGE_RE)) {
    const alt = match[1] ?? ""
    const rawSrc = match[2]?.trim()
    const title = match[3]
    if (!isSafeImageSrc(rawSrc)) continue
    results.push({
      kind: "image",
      src: rawSrc,
      alt: alt || title || "Image",
      ...(title ? { title } : {}),
    })
  }
  return results
}

interface Props {
  src?: string
  alt?: string
  title?: string
}

export function MarkdownImage({ src, alt, title }: Props) {
  const { t } = useI18n()
  const gallery = useMediaGallery()
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const label = alt?.trim() || title?.trim() || t("media.imageAltFallback")

  if (!isSafeImageSrc(src)) {
    return (
      <span className="md-image-fallback" role="img" aria-label={label}>
        <ImageOff size={14} aria-hidden="true" />
        <span>{label}</span>
      </span>
    )
  }

  const safeSrc = src.trim()
  const external = isExternalHttpUrl(safeSrc)

  if (failed) {
    return (
      <span className="md-image-fallback">
        <ImageOff size={14} aria-hidden="true" />
        <span>{alt?.trim() || t("media.imageLoadError")}</span>
        {external ? (
          <a href={safeSrc} target="_blank" rel="noreferrer">
            {t("media.openOriginal")}
          </a>
        ) : null}
      </span>
    )
  }

  const galleryIndex = gallery.findIndex((item) => item.kind === "image" && item.src === safeSrc)
  const useGallery = gallery.length > 1 && galleryIndex >= 0

  return (
    <span className="md-image-frame">
      <button
        type="button"
        className="md-image-trigger"
        onClick={() => setExpanded(true)}
        aria-label={`${t("media.expand")}: ${label}`}
      >
        <img
          src={safeSrc}
          alt={alt ?? ""}
          title={title}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      </button>
      <span className="md-image-actions">
        <IconButton
          type="button"
          className="md-image-action"
          onClick={() => setExpanded(true)}
          title={t("media.expand")}
          aria-label={t("media.expand")}
        >
          <Maximize2 size={12} aria-hidden="true" />
        </IconButton>
        {external ? (
          <a
            className="icon-btn md-image-action"
            href={safeSrc}
            target="_blank"
            rel="noreferrer"
            title={t("media.openOriginal")}
            aria-label={t("media.openOriginal")}
          >
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        ) : null}
      </span>
      {title ? <span className="md-image-caption">{title}</span> : null}
      {expanded ? (
        useGallery ? (
          <MediaViewer
            items={gallery}
            initialIndex={galleryIndex}
            onClose={() => setExpanded(false)}
          />
        ) : (
          <MediaViewer
            target={{ kind: "image", src: safeSrc, alt: alt ?? label, title }}
            onClose={() => setExpanded(false)}
          />
        )
      ) : null}
    </span>
  )
}
