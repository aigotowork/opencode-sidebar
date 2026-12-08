import { useI18n } from "../shared/i18n/react"
import { isPromptImage, type DraftItem, type MessageAttachment } from "../shared/draft"
import { XIcon } from "../components/icons"

interface Props {
  items: readonly DraftItem[]
  onRemove: (id: string) => void
  onComment: (id: string, comment: string) => void
}

export function DraftItems({ items, onRemove, onComment }: Props) {
  const { t } = useI18n()
  if (!items.length) return null
  return (
    <ul className="draft-items" aria-label={t("composer.draftItems")}>
      {items.map((item) => (
        <li key={item.id} className={`draft-item draft-${item.kind}`}>
          {item.kind === "quote" ? (
            <div className="draft-item-content">
              <blockquote tabIndex={0}>{item.text}</blockquote>
              {item.source ? <small title={item.source}>{item.source}</small> : null}
              {item.selector ? <code title={item.selector}>{item.selector}</code> : null}
              <input aria-label={t("composer.comment")} placeholder={t("composer.comment")}
                value={item.comment ?? ""} onChange={(event) => onComment(item.id, event.currentTarget.value)} />
            </div>
          ) : (
            <Attachment name={item.name} image={isPromptImage(item.mime) ? item.uri : undefined} />
          )}
          <button className="icon-btn draft-remove" type="button"
            aria-label={item.kind === "quote" ? t("composer.removeQuote") : t("composer.removeFile", { name: item.name })}
            onClick={() => onRemove(item.id)}>
            <XIcon size={13} />
          </button>
        </li>
      ))}
    </ul>
  )
}

export function Attachment({ name, image }: MessageAttachment) {
  const { t } = useI18n()
  return (
    <span className="message-attachment">
      {image ? <img src={image} alt={name ?? t("composer.image")} loading="lazy" /> : null}
      <span title={name}>{name ?? t("composer.attachment")}</span>
    </span>
  )
}
