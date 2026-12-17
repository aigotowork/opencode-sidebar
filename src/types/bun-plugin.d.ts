interface BunServer {
  stop(force?: boolean): void
  upgrade<T>(request: Request, options?: { data?: T }): boolean
}

interface BunWebSocket<T> {
  data: T
  send(data: string): void
  close(code?: number, reason?: string): void
}

interface BunServeOptions<T> {
  hostname?: string
  port: number
  fetch(request: Request, server: BunServer): Response | undefined | Promise<Response | undefined>
  websocket: {
    maxPayloadLength?: number
    open?(socket: BunWebSocket<T>): void
    message?(socket: BunWebSocket<T>, raw: string | Uint8Array | ArrayBuffer): void
    close?(socket: BunWebSocket<T>): void
  }
}

declare const Bun: {
  serve<T = undefined>(options: BunServeOptions<T>): BunServer
}
