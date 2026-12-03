import { joinRoom, type Signaling } from "./signaling.js"
import type { ServerMessage, SignalData } from "./protocol.js"

const ICE: RTCConfiguration = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }

export type LinkStatus = "connecting" | "waiting-for-peer" | "negotiating" | "connected" | "disconnected" | "room-full" | "failed"

export interface LinkOptions {
  readonly signalingUrl: string
  readonly room: string
  readonly onStatus?: (s: LinkStatus) => void
}

/**
 * Wait until ICE gathering is complete (or `ms` elapsed) so all candidates travel inside the SDP.
 * One offer and one answer instead of dozens of trickled candidates: the relay stays far below Lambda
 * concurrency limits (10 on new AWS accounts) and message order no longer matters.
 */
function gathered(pc: RTCPeerConnection, ms = 3000): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => { if (pc.iceGatheringState === "complete") { pc.removeEventListener("icegatheringstatechange", done); resolve() } }
    pc.addEventListener("icegatheringstatechange", done)
    setTimeout(resolve, ms)
  })
}

function wire(pc: RTCPeerConnection, sig: Promise<Signaling>, onStatus?: (s: LinkStatus) => void) {
  void sig
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "connected") onStatus?.("connected")
    if (pc.connectionState === "failed") onStatus?.("failed")
    if (pc.connectionState === "disconnected" || pc.connectionState === "closed") onStatus?.("disconnected")
  }
  // The relay may deliver messages out of order (one Lambda call per message), so ICE candidates can arrive
  // before the offer or answer. Keep them until the remote description is set.
  const pending: RTCIceCandidateInit[] = []
  return {
    ice: async (d: SignalData) => {
      if (d.kind !== "ice") return
      if (pc.remoteDescription) await pc.addIceCandidate(d.candidate).catch(() => {})
      else pending.push(d.candidate)
    },
    flush: async () => { for (const c of pending.splice(0)) await pc.addIceCandidate(c).catch(() => {}) },
  }
}

/**
 * Screen side: wait for a phone to join the room and return its video stream.
 * Resolves once the first video track arrives.
 */
/** What the phone reports about its camera, over a WebRTC data channel (no relay traffic). */
export interface PhoneInfo { readonly facing: "environment" | "user" }

export function receivePhoneStream(o: LinkOptions & { readonly onInfo?: (i: PhoneInfo) => void }): { stream: Promise<MediaStream>; close(): void } {
  const pc = new RTCPeerConnection(ICE)
  pc.ondatachannel = (e) => { e.channel.onmessage = (m) => { try { o.onInfo?.(JSON.parse(String(m.data)) as PhoneInfo) } catch { /* ignore */ } } }
  pc.addTransceiver("video", { direction: "recvonly" })
  let resolveStream!: (s: MediaStream) => void
  const stream = new Promise<MediaStream>((r) => { resolveStream = r })
  pc.ontrack = (e) => resolveStream(e.streams[0] ?? new MediaStream([e.track]))
  o.onStatus?.("connecting")
  let link: ReturnType<typeof wire> | null = null
  const sig = joinRoom(o.signalingUrl, o.room, "screen", async (m: ServerMessage) => {
    if (m.type === "joined" && m.peers === 0) o.onStatus?.("waiting-for-peer")
    if (m.type === "full") o.onStatus?.("room-full")
    if (m.type === "peer") o.onStatus?.("negotiating")
    if (m.type === "peer-left") o.onStatus?.("disconnected")
    if (m.type !== "signal") return
    if (m.data.kind === "offer") {
      await pc.setRemoteDescription({ type: "offer", sdp: m.data.sdp })
      await link?.flush()
      await pc.setLocalDescription(await pc.createAnswer())
      await gathered(pc)
      ;(await sig).sendSignal({ kind: "answer", sdp: pc.localDescription!.sdp })
    } else await link?.ice(m.data)
  })
  link = wire(pc, sig, o.onStatus)
  sig.catch(() => o.onStatus?.("failed"))
  return { stream, close: () => { pc.close(); void sig.then((s) => s.close()) } }
}

/** Phone side: send the camera stream to the screen waiting in the room. */
export function sendPhoneStream(o: LinkOptions & { readonly stream: MediaStream; readonly maxBitrate?: number; readonly info?: PhoneInfo }): { close(): void; setInfo(i: PhoneInfo): void; replaceStream(s: MediaStream): Promise<void> } {
  const pc = new RTCPeerConnection(ICE)
  const meta = pc.createDataChannel("meta")
  let info = o.info ?? { facing: "environment" }
  meta.onopen = () => meta.send(JSON.stringify(info))
  for (const track of o.stream.getVideoTracks()) {
    track.contentHint = "detail" // keep marker edges sharp rather than smooth motion
    const sender = pc.addTrack(track, o.stream)
    const p = sender.getParameters()
    p.encodings = [{ ...(p.encodings?.[0] ?? {}), maxBitrate: o.maxBitrate ?? 4_000_000 }]
    void sender.setParameters(p).catch(() => {})
  }
  o.onStatus?.("connecting")
  let link: ReturnType<typeof wire> | null = null
  const offer = async () => {
    await pc.setLocalDescription(await pc.createOffer())
    await gathered(pc)
    ;(await sig).sendSignal({ kind: "offer", sdp: pc.localDescription!.sdp })
  }
  const sig = joinRoom(o.signalingUrl, o.room, "camera", async (m) => {
    if (m.type === "joined" && m.peers === 0) o.onStatus?.("waiting-for-peer")
    if (m.type === "full") o.onStatus?.("room-full")
    if (m.type === "peer-left") o.onStatus?.("disconnected")
    if (m.type === "peer" && m.role === "screen") { o.onStatus?.("negotiating"); await offer() }
    if (m.type !== "signal") return
    if (m.data.kind === "answer") { await pc.setRemoteDescription({ type: "answer", sdp: m.data.sdp }); await link?.flush() }
    else await link?.ice(m.data)
  })
  link = wire(pc, sig, o.onStatus)
  sig.catch(() => o.onStatus?.("failed"))
  return {
    close: () => { pc.close(); void sig.then((s) => s.close()) },
    setInfo: (i) => { info = i; if (meta.readyState === "open") meta.send(JSON.stringify(i)) },
    replaceStream: async (s) => {
      const track = s.getVideoTracks()[0]
      if (!track) return
      track.contentHint = "detail"
      await pc.getSenders().find((x) => x.track?.kind === "video")?.replaceTrack(track)
    },
  }
}
