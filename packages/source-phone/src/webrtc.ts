import { joinRoom, type Signaling } from "./signaling.js"
import type { ServerMessage, SignalData } from "./protocol.js"

const ICE: RTCConfiguration = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }

export type LinkStatus = "connecting" | "waiting-for-peer" | "negotiating" | "connected" | "disconnected" | "room-full" | "failed"

export interface LinkOptions {
  readonly signalingUrl: string
  readonly room: string
  readonly onStatus?: (s: LinkStatus) => void
}

function wire(pc: RTCPeerConnection, sig: Promise<Signaling>, onStatus?: (s: LinkStatus) => void) {
  pc.onicecandidate = (e) => { if (e.candidate) void sig.then((s) => s.sendSignal({ kind: "ice", candidate: e.candidate!.toJSON() })) }
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "connected") onStatus?.("connected")
    if (pc.connectionState === "failed") onStatus?.("failed")
    if (pc.connectionState === "disconnected" || pc.connectionState === "closed") onStatus?.("disconnected")
  }
  return async (d: SignalData) => {
    if (d.kind === "ice") await pc.addIceCandidate(d.candidate).catch(() => {})
  }
}

/**
 * Screen side: wait for a phone to join the room and return its video stream.
 * Resolves once the first video track arrives.
 */
export function receivePhoneStream(o: LinkOptions): { stream: Promise<MediaStream>; close(): void } {
  const pc = new RTCPeerConnection(ICE)
  pc.addTransceiver("video", { direction: "recvonly" })
  let resolveStream!: (s: MediaStream) => void
  const stream = new Promise<MediaStream>((r) => { resolveStream = r })
  pc.ontrack = (e) => resolveStream(e.streams[0] ?? new MediaStream([e.track]))
  o.onStatus?.("connecting")
  let onIce: (d: SignalData) => Promise<void> = async () => {}
  const sig = joinRoom(o.signalingUrl, o.room, "screen", async (m: ServerMessage) => {
    if (m.type === "joined" && m.peers === 0) o.onStatus?.("waiting-for-peer")
    if (m.type === "full") o.onStatus?.("room-full")
    if (m.type === "peer") o.onStatus?.("negotiating")
    if (m.type === "peer-left") o.onStatus?.("disconnected")
    if (m.type !== "signal") return
    if (m.data.kind === "offer") {
      await pc.setRemoteDescription({ type: "offer", sdp: m.data.sdp })
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      ;(await sig).sendSignal({ kind: "answer", sdp: answer.sdp! })
    } else await onIce(m.data)
  })
  onIce = wire(pc, sig, o.onStatus)
  sig.catch(() => o.onStatus?.("failed"))
  return { stream, close: () => { pc.close(); void sig.then((s) => s.close()) } }
}

/** Phone side: send the camera stream to the screen waiting in the room. */
export function sendPhoneStream(o: LinkOptions & { readonly stream: MediaStream; readonly maxBitrate?: number }): { close(): void } {
  const pc = new RTCPeerConnection(ICE)
  for (const track of o.stream.getVideoTracks()) {
    track.contentHint = "detail" // keep marker edges sharp rather than smooth motion
    const sender = pc.addTrack(track, o.stream)
    const p = sender.getParameters()
    p.encodings = [{ ...(p.encodings?.[0] ?? {}), maxBitrate: o.maxBitrate ?? 4_000_000 }]
    void sender.setParameters(p).catch(() => {})
  }
  o.onStatus?.("connecting")
  let onIce: (d: SignalData) => Promise<void> = async () => {}
  const offer = async () => {
    const d = await pc.createOffer()
    await pc.setLocalDescription(d)
    ;(await sig).sendSignal({ kind: "offer", sdp: d.sdp! })
  }
  const sig = joinRoom(o.signalingUrl, o.room, "camera", async (m) => {
    if (m.type === "joined" && m.peers === 0) o.onStatus?.("waiting-for-peer")
    if (m.type === "full") o.onStatus?.("room-full")
    if (m.type === "peer-left") o.onStatus?.("disconnected")
    if (m.type === "peer" && m.role === "screen") { o.onStatus?.("negotiating"); await offer() }
    if (m.type !== "signal") return
    if (m.data.kind === "answer") await pc.setRemoteDescription({ type: "answer", sdp: m.data.sdp })
    else await onIce(m.data)
  })
  onIce = wire(pc, sig, o.onStatus)
  sig.catch(() => o.onStatus?.("failed"))
  return { close: () => { pc.close(); void sig.then((s) => s.close()) } }
}
