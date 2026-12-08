import { useEffect, useId, useState } from "react"
import type { Project, SessionCreateInput } from "@opencode/client"
import type { AgentInfo } from "../shared/types"
import { Button, Dialog, Notice, Select } from "../components/ui"
import { useI18n } from "../shared/i18n/react"
import { request } from "./api"
import { SessionDirectory } from "./sessionDirectory"

interface Props {
  configuredDirectory?: string
  projects: Project[]
  projectsLoading: boolean
  projectsError: string | null
  creating: boolean
  obscured: boolean
  error: string | null
  onClose: () => void
  onCreate: (input: SessionCreateInput) => void
}

export function useSessionRoles(directory: string | undefined, enabled = true) {
  const [result, setResult] = useState<{ directory?: string; roles: AgentInfo[]; error?: string } | null>(null)
  useEffect(() => {
    if (!enabled) return
    let active = true
    void request({ type: "agents:list", ...(directory ? { directory } : {}) }).then((response) => {
      if (!active) return
      setResult(response.ok
        ? { directory, roles: SessionDirectory.visibleRoles(response.agents ?? []) }
        : { directory, roles: [], error: response.error })
    })
    return () => { active = false }
  }, [directory, enabled])
  return enabled && result?.directory === directory ? result : null
}

export function SessionDialog({ configuredDirectory, projects, projectsLoading, projectsError, creating, obscured, error, onClose, onCreate }: Props) {
  const { t } = useI18n()
  const projectSelectId = useId()
  const roleSelectId = useId()
  const directoryModel = new SessionDirectory(projects, configuredDirectory)
  const [directory, setDirectory] = useState(configuredDirectory ?? "")
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null)
  const current = useSessionRoles(directory || undefined)
  const roles = current?.roles ?? []
  const agent = selectedAgent ?? directoryModel.defaultRoleFor(directory || undefined, roles)

  return (
    <Dialog open={!obscured} title={t("session.new")} onClose={onClose} busy={creating} className="session-dialog">
      <form onSubmit={(event) => {
        event.preventDefault()
        if (!current || creating) return
        onCreate({ location: directory ? { directory } : null, agent: agent || null })
      }}>
        <div className="ui-field">
          <div className="session-field-label-row"><label className="ui-field-label" htmlFor={projectSelectId}>{t("session.projectLabel")}</label>{projectsLoading ? <span className="session-field-loading" role="status">{t("session.loadingProjects")}</span> : null}</div>
          <Select id={projectSelectId} fullWidth value={directory} title={directory || undefined} disabled={creating} onChange={(event) => {
            setDirectory(event.target.value)
            setSelectedAgent(null)
          }}>
            <option value="">{t("session.projectDefault")}</option>
            {configuredDirectory ? (
              <option value={configuredDirectory} title={configuredDirectory}>{t("session.browserFolderName")}</option>
            ) : null}
            {directoryModel.locationGroups().map((group) => (
              <optgroup key={group.id} label={group.label.split(/[\\/]/).filter(Boolean).at(-1) || group.label}>
                {group.paths.map((path, index) => <option key={path} value={path} title={path}>{index === 0 ? group.label.split(/[\\/]/).filter(Boolean).at(-1) || group.label : path.split(/[\\/]/).filter(Boolean).at(-1) || path}</option>)}
              </optgroup>
            ))}
          </Select>
        </div>
        {projectsError ? <Notice tone="error">{projectsError}</Notice> : null}
        <div className="ui-field">
          <div className="session-field-label-row"><label className="ui-field-label" htmlFor={roleSelectId}>{t("session.roleLabel")}</label>{!current ? <span className="session-field-loading" role="status">{t("session.loadingRoles")}</span> : null}</div>
          <Select id={roleSelectId} fullWidth value={agent} onChange={(event) => setSelectedAgent(event.target.value)} disabled={!current || creating}>
            <option value="">{t("session.roleServerDefault")}</option>
            {roles.map((role) => <option key={role.id} value={role.id}>{role.name || role.id}</option>)}
          </Select>
        </div>
        {current?.error ? <Notice tone="error">{current.error}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="session-dialog-actions">
          <Button variant="ghost" onClick={onClose} disabled={creating}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary" disabled={!current || creating}>
            {creating ? t("session.newBusy") : t("session.createAction")}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
