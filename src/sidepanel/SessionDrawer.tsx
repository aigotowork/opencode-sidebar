import { useEffect, useState } from "react"
import type { Project } from "@opencode/client"
import { ChevronRight, Folder, History, ListFilter, Plus, Trash2, X } from "lucide-react"
import { Button, IconButton, Input, Popover, Select } from "../components/ui"
import type { SessionInfo, SessionMeta } from "../shared/types"
import { useI18n } from "../shared/i18n/react"
import { SessionDirectory } from "./sessionDirectory"

export interface SessionDrawerProps {
  open: boolean
  pinned: boolean
  sessions: SessionInfo[]
  activeID: string | null
  busy: boolean
  creating?: boolean
  meta?: SessionMeta[]
  projects?: Project[]
  configuredDirectory?: string
  onHoverOpen: () => void
  onHoverClose: () => void
  onClose: () => void
  onSelect: (id: string) => void
  onNew: () => void
  onDelete: (id: string) => void
}

export function SessionDrawer({
  open, pinned, sessions, activeID, busy, creating = false, meta = [],
  projects = [], configuredDirectory, onHoverOpen, onHoverClose, onClose,
  onSelect, onNew, onDelete,
}: SessionDrawerProps) {
  const { t, locale } = useI18n()
  const [filter, setFilter] = useState("")
  const [projectFilter, setProjectFilter] = useState("")
  const [filterOpen, setFilterOpen] = useState(false)
  const [recent, setRecent] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const { groups, items, projectOptions } = new SessionDirectory(projects, configuredDirectory).groupSessions(sessions, {
    search: filter,
    projectKey: projectFilter,
    locale,
    browserFolderLabel: t("session.browserFolderName"),
  })
  const metaBySession = new Map(meta.map((item) => [item.sessionID, item]))
  const visibleGroups = recent ? [{
    key: "recent",
    label: t("drawer.recent"),
    items: [...items].sort((left, right) => right.session.time.updated - left.session.time.updated).slice(0, 20),
  }] : groups

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !filterOpen) onClose()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, onClose, filterOpen])

  return (
    <>
      {!open ? <div className="drawer-edge-trigger" aria-hidden="true" onMouseEnter={onHoverOpen} /> : null}
      <div className={`drawer-backdrop${open ? " open" : ""}`} aria-hidden="true" onClick={onClose} />
      <aside className={`session-drawer${open ? " open" : ""}`} data-pinned={pinned} aria-label={t("drawer.title")} aria-hidden={!open} inert={!open} onMouseEnter={onHoverOpen} onMouseLeave={onHoverClose}>
        <div className="drawer-head">
          <span className="drawer-title">{t("drawer.title")}</span>
          <div className="drawer-head-actions">
            <IconButton active={recent} aria-pressed={recent} onClick={() => setRecent(!recent)} aria-label={t("drawer.recent")} title={t("drawer.recent")}><History size={15} /></IconButton>
            <IconButton onClick={onNew} disabled={creating} aria-busy={creating} aria-label={t("session.new")} title={creating ? t("session.newBusy") : t("session.new")}><Plus size={15} /></IconButton>
            <IconButton onClick={onClose} aria-label={t("drawer.close")} title={t("drawer.close")}><X size={15} /></IconButton>
          </div>
        </div>
        <div className="drawer-controls drawer-search-row">
          <Input type="search" size="sm" className="drawer-search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={t("session.searchTitle")} aria-label={t("session.searchTitle")} />
          {projectOptions.length > 1 || projectFilter ? <Popover open={open && filterOpen} onOpenChange={setFilterOpen} align="end" className="drawer-filter-popover" ariaLabel={t("session.filterProject")} trigger={
            <IconButton className={`drawer-filter-trigger${projectFilter ? " is-filtered" : ""}`} aria-label={t("session.filterProject")} title={t("session.filterProject")}>
              <ListFilter size={16} />
              {projectFilter ? <span className="drawer-filter-dot" aria-hidden="true" /> : null}
            </IconButton>
          }>
          <Select fullWidth value={projectFilter} aria-label={t("session.filterProject")} onChange={(event) => { setProjectFilter(event.target.value); setFilterOpen(false) }}>
            <option value="">{t("session.allProjects")}</option>
            {projectFilter && !projectOptions.some((option) => option.key === projectFilter) ? <option value={projectFilter}>{t("session.projectNoLongerListed")}</option> : null}
            {projectOptions.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </Select>
          </Popover> : null}
        </div>
        <div className="drawer-list">
          {items.length === 0 ? <div className="drawer-empty"><p>{sessions.length ? t("session.noMatches") : t("session.empty")}</p>{filter ? <Button variant="ghost" onClick={() => setFilter("")}><X size={13} />{t("common.cancel")}</Button> : null}</div> : visibleGroups.map((group) => (
            <section key={group.key} className="drawer-group">
              {!recent ? <button type="button" className="drawer-group-label" aria-expanded={!!filter.trim() || !!projectFilter || expanded.has(group.key)} onClick={() => setExpanded((current) => {
                const next = new Set(current)
                if (next.has(group.key)) next.delete(group.key)
                else next.add(group.key)
                return next
              })}><ChevronRight className="drawer-group-chevron" size={12} /><Folder size={12} /><span>{group.label}</span><span className="drawer-group-count">· {group.items.length}</span></button> : null}
              {recent || filter.trim() || projectFilter || expanded.has(group.key) ? (
              <ul>
                {group.items.map((item) => {
                  const itemMeta = metaBySession.get(item.id)
                  return (
                    <li key={item.id} className={`drawer-item${item.id === activeID ? " active" : ""}`}>
                      <button type="button" className="drawer-item-btn" aria-current={item.id === activeID ? "true" : undefined} onClick={() => { onSelect(item.id); onClose() }}>
                        <span className="drawer-item-title">{item.title}</span>
                        {itemMeta?.busy ? <span className="drawer-item-dot is-busy" role="img" aria-label={t("session.busySuffix")} title={t("session.busySuffix")} /> : itemMeta?.unread ? <span className="drawer-item-dot is-unread" role="img" aria-label={t("session.unreadSuffix")} title={t("session.unreadSuffix")} /> : null}
                      </button>
                      <IconButton className="drawer-item-delete" onClick={() => onDelete(item.id)} disabled={busy && item.id === activeID} title={t("session.delete")} aria-label={t("session.delete")}><Trash2 size={13} /></IconButton>
                    </li>
                  )
                })}
              </ul>
              ) : null}
            </section>
          ))}
        </div>
      </aside>
    </>
  )
}
