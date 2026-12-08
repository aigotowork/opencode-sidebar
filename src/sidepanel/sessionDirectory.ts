import type { Project } from "@opencode/client"
import type { AgentInfo, SessionInfo } from "../shared/types"
import type { Locale } from "../shared/i18n"
import { sessionLabel } from "../shared/sessionLabel"

export const BROWSER_AGENT_ID = "opencode-sidebar"

export interface ProjectLocationGroup {
  id: string
  label: string
  paths: string[]
}

export interface ProjectFilterOption {
  key: string
  label: string
}

export interface SessionListItem {
  id: string
  title: string
  projectKey: string
  projectLabel?: string
  directory?: string
  session: SessionInfo
}

export interface SessionFilterQuery {
  search: string
  projectKey: string
  locale: string
  browserFolderLabel: string
}

export interface SessionFilterResult {
  items: SessionListItem[]
  projectOptions: ProjectFilterOption[]
}

export interface SessionProjectGroup {
  key: string
  label: string
  directory?: string
  items: SessionListItem[]
}

export interface SessionGroupResult extends SessionFilterResult {
  groups: SessionProjectGroup[]
}

export class SessionDirectory {
  private readonly projectsByID: ReadonlyMap<string, Project>

  constructor(
    private readonly projects: readonly Project[] = [],
    private readonly configuredDirectory?: string,
  ) {
    this.projectsByID = new Map(projects.map((project) => [project.id, project]))
  }

  static projectLabel(project: Project): string {
    return project.name?.trim() || project.canonical
  }

  static visibleRoles(agents: readonly AgentInfo[]): AgentInfo[] {
    return agents.filter((agent) => !agent.hidden && agent.mode !== "subagent")
  }

  isBrowserDirectory(directory?: string): boolean {
    return Boolean(directory && this.configuredDirectory && directory === this.configuredDirectory)
  }

  defaultRoleFor(directory: string | undefined, agents: readonly AgentInfo[]): string {
    if (this.isBrowserDirectory(directory) && SessionDirectory.visibleRoles(agents).some((agent) => agent.id === BROWSER_AGENT_ID)) {
      return BROWSER_AGENT_ID
    }
    return ""
  }

  locationGroups(): ProjectLocationGroup[] {
    return this.projects.map((project) => ({
      id: project.id,
      label: SessionDirectory.projectLabel(project),
      paths: [...new Set([project.canonical, ...(project.sandboxes ?? [])])]
        .filter((path) => path !== this.configuredDirectory),
    })).filter((group) => group.paths.length > 0)
  }

  filterSessions(sessions: readonly SessionInfo[], query: SessionFilterQuery): SessionFilterResult {
    const projectOptionsMap = new Map(this.projects.map((project) => [
      `project:${project.id}`,
      SessionDirectory.projectLabel(project),
    ]))
    const needle = query.search.trim().toLocaleLowerCase(query.locale)
    const items: SessionListItem[] = []

    for (const session of sessions) {
      const directory = session.location?.directory
      const projectID = session.projectID
      const project = projectID ? this.projectsByID.get(projectID) : undefined
      const isBrowser = this.isBrowserDirectory(directory)
      const directoryKey = directory ? `directory:${directory}` : ""
      const projectKey = isBrowser || !projectID ? directoryKey : `project:${projectID}`
      const projectLabel = isBrowser ? query.browserFolderLabel : project ? SessionDirectory.projectLabel(project) : directory
      if (projectKey && projectLabel) projectOptionsMap.set(projectKey, projectLabel)
      const title = sessionLabel(session, query.locale as Locale)
      const matchesSearch = !needle || [title, projectLabel, directory]
        .some((value) => value?.toLocaleLowerCase(query.locale).includes(needle))
      const matchesProject = !query.projectKey || projectKey === query.projectKey
      if (matchesSearch && matchesProject) {
        items.push({ id: session.id, title, projectKey, projectLabel, directory, session })
      }
    }

    const projectOptions = [...projectOptionsMap].map(([key, label]) => ({ key, label }))
      .sort((left, right) => left.label.localeCompare(right.label, query.locale))
    return { items, projectOptions }
  }

  groupSessions(sessions: readonly SessionInfo[], query: SessionFilterQuery): SessionGroupResult {
    const { items, projectOptions } = this.filterSessions(sessions, query)
    const groupsByKey = new Map<string, SessionProjectGroup>()

    for (const item of items) {
      const key = item.projectKey || "__ungrouped__"
      let group = groupsByKey.get(key)
      if (!group) {
        group = {
          key,
          label: item.projectLabel ?? query.browserFolderLabel,
          directory: item.directory,
          items: [],
        }
        groupsByKey.set(key, group)
      }
      group.items.push(item)
    }

    return { groups: [...groupsByKey.values()], items, projectOptions }
  }
}
