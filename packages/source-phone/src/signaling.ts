import type { ClientMessage, Role, ServerMessage, SignalData } from "./protocol.js"

export interface Signaling {
  sendSignal(data: SignalData): void
  close(): void
}

/** Connect to the relay and join a room. Reconnects are left to the caller (a demo session is short). */
export function joinRoom(url: string, room: string, role: Role, onMessage: (m: ServerMessage) => void): Promise<Signaling> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    const send = (m: ClientMessage) => ws.send(JSON.stringify(m))
    ws.onopen = () => {
      send({ action: "join", room, role })
      resolve({ sendSignal: (data) => send({ action: "signal", room, data }), close: () => ws.close() })
    }
    ws.onerror = () => reject(new Error(`Cannot reach the pairing service at ${url}`))
    ws.onmessage = (ev) => { try { onMessage(JSON.parse(String(ev.data)) as ServerMessage) } catch { /* ignore malformed */ } }
  })
}
