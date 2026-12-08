import { useState } from "react"
import type { CSSProperties } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { Check, Globe, Link, Plus, Settings, Trash2, X } from "lucide-react"
import {
  Badge,
  Button,
  Dialog,
  Field,
  IconButton,
  Input,
  Notice,
  Popover,
  Select,
} from "../components/ui"
import type { BadgeTone, ButtonSize, ButtonVariant } from "../components/ui"
import { useI18n } from "../shared/i18n/react"

const meta = {
  title: "Design System/Primitives",
  parameters: { layout: "centered" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const stack: CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 20, width: "min(356px, calc(100vw - 24px))" }
const row: CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }
const variants: ButtonVariant[] = ["default", "primary", "danger", "ghost"]
const sizes: ButtonSize[] = ["md", "sm"]
const tones: BadgeTone[] = ["neutral", "accent", "context", "ok", "warn", "err"]

function ButtonsShowcase() {
  const { t } = useI18n()
  const [active, setActive] = useState(true)
  const [clicks, setClicks] = useState(0)

  return (
    <div style={stack}>
      <h2>Button / IconButton</h2>
      {sizes.map((size) => (
        <section key={size} style={{ display: "grid", gap: 12 }} aria-label={`Button ${size}`}>
          <code>{size}</code>
          <div style={row}>
            {variants.map((variant) => (
              <Button key={variant} variant={variant} size={size} onClick={() => setClicks((count) => count + 1)}>
                <Plus size={14} aria-hidden="true" /> {variant}
              </Button>
            ))}
          </div>
          <div style={row}>
            {variants.map((variant) => <Button key={variant} variant={variant} size={size} disabled>{variant}</Button>)}
          </div>
        </section>
      ))}
      <div style={row}>
        <IconButton aria-label={t("app.settingsTitle")} onClick={() => setClicks((count) => count + 1)}>
          <Settings size={16} aria-hidden="true" />
        </IconButton>
        <IconButton active={active} aria-pressed={active} aria-label={t("session.attach.current")} onClick={() => setActive((value) => !value)}>
          <Link size={16} aria-hidden="true" />
        </IconButton>
        <IconButton disabled aria-label={t("session.delete")}><Trash2 size={16} aria-hidden="true" /></IconButton>
      </div>
      <Notice tone="status">{t("tool.actionsCount", { count: clicks })}</Notice>
    </div>
  )
}

export const ButtonsAndIcons: Story = { render: () => <ButtonsShowcase /> }

function FormShowcase() {
  const { t } = useI18n()
  const [search, setSearch] = useState("")

  return (
    <div style={stack}>
      <h2>Field / Input / Select</h2>
      <Field label={t("session.projectLabel")} htmlFor="primitive-project" hint={t("session.projectDefault")}>
        <Input id="primitive-project" defaultValue="opencode-sidebar" />
      </Field>
      <Field label={`${t("composer.fileName")} · sm`} htmlFor="primitive-small">
        <Input id="primitive-small" size="sm" defaultValue="notes.md" />
      </Field>
      <Field label={t("session.searchTitle")} htmlFor="primitive-search" hint={search ? t("session.noMatches") : t("session.allProjects")}>
        <Input id="primitive-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("session.searchTitle")} />
      </Field>
      <Field label={t("onboarding.pairLabel")} htmlFor="primitive-error" error={t("banner.unauthorized.title")}>
        <Input id="primitive-error" defaultValue="http://127.0.0.1:4096" aria-invalid="true" />
      </Field>
      <Field label={t("composer.inputLabel")} htmlFor="primitive-disabled">
        <Input id="primitive-disabled" disabled placeholder={t("composer.placeholder.busy")} />
      </Field>
      <Field label={t("session.roleLabel")} htmlFor="primitive-select">
        <Select id="primitive-select" defaultValue="default">
          <option value="default">{t("session.roleServerDefault")}</option>
          <option value="browser">OpenCode Sidebar</option>
        </Select>
      </Field>
      <Field label={`${t("session.projectLabel")} · fullWidth`} htmlFor="primitive-full-select">
        <Select id="primitive-full-select" fullWidth defaultValue="browser">
          <option value="browser">opencode-sidebar</option>
          <option value="default">{t("session.projectDefault")}</option>
        </Select>
      </Field>
      <Field label={t("model.title")} htmlFor="primitive-disabled-select">
        <Select id="primitive-disabled-select" disabled><option>{t("model.empty")}</option></Select>
      </Field>
    </div>
  )
}

export const FormControls: Story = { render: () => <FormShowcase /> }

function BadgesShowcase() {
  const { t } = useI18n()
  return (
    <div style={stack}>
      <h2>Badge / Notice</h2>
      <div style={row}>{tones.map((tone) => <Badge key={tone} tone={tone}>{tone}</Badge>)}</div>
      <div style={row}>{tones.map((tone) => <Badge key={tone} tone={tone} pill><Check size={12} aria-hidden="true" />{tone}</Badge>)}</div>
      <Notice tone="info">{t("onboarding.tip")}</Notice>
      <Notice tone="status">{t("common.connected")}</Notice>
      <Notice tone="error">{t("banner.unreachable.title")}</Notice>
    </div>
  )
}

export const BadgesAndNotices: Story = { render: () => <BadgesShowcase /> }

function DialogShowcase() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  return (
    <div style={stack}>
      <h2>Dialog</h2>
      <Button variant="primary" onClick={() => { setSaved(false); setOpen(true) }}>
        <Plus size={16} aria-hidden="true" />{t("session.new")}
      </Button>
      {saved ? <Notice tone="status">{t("app.toast.groupCreated")}</Notice> : null}
      <Dialog
        open={open}
        title={t("session.new")}
        description={t("session.projectDefault")}
        busy={busy}
        onClose={() => setOpen(false)}
        headerExtra={<IconButton aria-label={t("common.close")} disabled={busy} onClick={() => setOpen(false)}><X size={16} aria-hidden="true" /></IconButton>}
        footer={
          <>
            <Button disabled={busy} onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button variant="primary" disabled={busy} onClick={() => { setSaved(true); setOpen(false) }}>
              {busy ? t("session.newBusy") : t("session.createAction")}
            </Button>
          </>
        }
      >
        <Field label={t("session.projectLabel")} htmlFor="dialog-project">
          <Input id="dialog-project" defaultValue="opencode-sidebar" disabled={busy} />
        </Field>
        <Field label={t("session.roleLabel")} htmlFor="dialog-role">
          <Select id="dialog-role" fullWidth disabled={busy}>
            <option>{t("session.roleServerDefault")}</option>
            <option>OpenCode Sidebar</option>
          </Select>
        </Field>
        <Notice tone={busy ? "status" : "info"}>{busy ? t("app.working") : t("onboarding.tip")}</Notice>
        <label style={row}>
          <input type="checkbox" checked={busy} onChange={(event) => setBusy(event.target.checked)} />
          busy · {t("app.working")}
        </label>
      </Dialog>
    </div>
  )
}

export const RadixDialog: Story = { render: () => <DialogShowcase /> }

interface ConnectedTab {
  id: number
  title: string
  url: string
}

function PopoverShowcase() {
  const { t } = useI18n()
  const [tabs, setTabs] = useState<ConnectedTab[]>([
    { id: 1, title: "OpenCode", url: "opencode.ai" },
    { id: 2, title: "Storybook", url: "storybook.js.org" },
  ])

  return (
    <div style={stack}>
      <h2>Popover</h2>
      <div>
        <Popover
          align="start"
          sideOffset={8}
          ariaLabel={t("session.attach.menu")}
          trigger={<Button><Link size={16} aria-hidden="true" />{t("session.attach.menu")}<Badge tone="context" pill>{tabs.length}</Badge></Button>}
        >
          <div style={{ display: "grid", gap: 12 }}>
            <strong>{t("session.attach.menu")}</strong>
            {tabs.map((tab) => (
              <div key={tab.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Globe size={16} aria-hidden="true" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div>{tab.title}</div>
                  <small style={{ color: "var(--muted)" }}>{tab.url}</small>
                </div>
                <IconButton aria-label={t("session.attach.remove", { title: tab.title })} onClick={() => setTabs((current) => current.filter((item) => item.id !== tab.id))}>
                  <X size={14} aria-hidden="true" />
                </IconButton>
              </div>
            ))}
            <Button size="sm" onClick={() => setTabs((current) => [...current, { id: Math.max(0, ...current.map((tab) => tab.id)) + 1, title: "OpenCode Sidebar", url: "github.com" }])}>
              <Plus size={14} aria-hidden="true" />{t("session.attach.add")}
            </Button>
          </div>
        </Popover>
      </div>
    </div>
  )
}

export const RadixPopover: Story = { render: () => <PopoverShowcase /> }
