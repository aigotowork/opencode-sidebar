import type { SessionInfo, SessionListInput, SessionListOutput } from "@opencode/client"

interface SessionPages {
  listSessions(input?: SessionListInput): Promise<SessionListOutput>
}

export class SessionCatalog {
  private loading?: Promise<SessionInfo[]>

  constructor(private readonly source: SessionPages) {}

  uses(source: SessionPages): boolean {
    return this.source === source
  }

  load(): Promise<SessionInfo[]> {
    this.loading ??= this.readPages().finally(() => { this.loading = undefined })
    return this.loading
  }

  private async readPages(): Promise<SessionInfo[]> {
    const sessions = new Map<string, SessionInfo>()
    const visited = new Set<string>()
    let cursor: string | undefined
    do {
      const page = await this.source.listSessions({ limit: 100, cursor })
      for (const session of page.data) {
        if (!sessions.has(session.id)) sessions.set(session.id, session)
      }
      cursor = page.cursor?.next ?? undefined
      if (cursor && visited.has(cursor)) break
      if (cursor) visited.add(cursor)
    } while (cursor)
    return [...sessions.values()].sort((a, b) => b.time.updated - a.time.updated)
  }
}
