// Local pairing relay for development and tests. Same protocol and rules as the AWS Lambda relay.
// Usage: pnpm --filter @tangible/source-phone signaling   (listens on ws://localhost:8787)
import { WebSocketServer, type WebSocket } from "ws"
import { ROOM_RE, type ClientMessage, type ServerMessage } from "../src/protocol.js"

export function startSignaling(port = Number(process.env.PORT ?? 8787)) {
  const wss = new WebSocketServer({ port })
  const rooms = new Map<string, Map<WebSocket, string>>()
  const post = (ws: WebSocket, m: ServerMessage) => ws.send(JSON.stringify(m))
  wss.on("connection", (ws) => {
    let room: string | null = null
    ws.on("message", (raw) => {
      if (raw.toString().length > 64_000) return
      let m: ClientMessage
      try { m = JSON.parse(raw.toString()) } catch { return }
      if (!ROOM_RE.test(m.room)) return
      if (m.action === "join") {
        const members = rooms.get(m.room) ?? new Map<WebSocket, string>()
        if (members.size >= 2) { post(ws, { type: "full" }); return }
        const role = m.role === "camera" ? "camera" : "screen"
        for (const [peer, peerRole] of members) { post(peer, { type: "peer", role }); post(ws, { type: "peer", role: peerRole as "camera" | "screen" }) }
        post(ws, { type: "joined", peers: members.size })
        members.set(ws, role)
        rooms.set(m.room, members)
        room = m.room
      } else if (m.action === "signal" && room === m.room) {
        for (const peer of rooms.get(room)?.keys() ?? []) if (peer !== ws) post(peer, { type: "signal", data: m.data })
      }
    })
    ws.on("close", () => {
      if (!room) return
      const members = rooms.get(room)
      members?.delete(ws)
      for (const peer of members?.keys() ?? []) post(peer, { type: "peer-left" })
      if (!members?.size) rooms.delete(room)
    })
  })
  return wss
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const wss = startSignaling()
  wss.on("listening", () => console.log(`Pairing relay on ws://localhost:${(wss.address() as { port: number }).port}`))
}
