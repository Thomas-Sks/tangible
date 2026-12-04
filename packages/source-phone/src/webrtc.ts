import { joinRoom, type Signaling } from "./signaling.js"
import type { ServerMessage, SignalData } from "./protocol.js"

/**
 * Default: one public STUN server. It is enough on most home and office networks, but not when peer-to-peer
 * is blocked (symmetric NAT, strict corporate or guest Wi-Fi, some mobile carriers): there the link ends in
 * "failed" unless a TURN relay is configured through `iceServers`. This package does not provide a TURN server.
 */
export const DEFAULT_ICE_SERVERS: readonly RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }]

const DEFAULT_CONNECT_TIMEOUT_MS = 20_000

export type LinkStatus = "connecting" | "waiting-for-peer" | "negotiating" | "connected" | "disconnected" | "room-full" | "failed"

export interface LinkOptions {
  readonly signalingUrl: string
  readonly room: string
  /** Every status change (never repeated twice in a row). `detail` explains "failed". */
  readonly onStatus?: (s: LinkStatus, detail?: string) => void
  /**
   * ICE servers for both peers. Default: a public STUN server. Pass a TURN server (with the credentials your
   * deployment issues, for example short-lived ones from your backend) to connect across networks that block
   * peer-to-peer. Both the phone and the screen should use the same list.
   */
  readonly iceServers?: readonly RTCIceServer[]
  /** Give up with "failed" if the link is not "connected" this long after a peer joined. Default 20 000 ms. */
  readonly connectTimeoutMs?: number
}

const rtcConfig = (o: LinkOptions): RTCConfiguration => ({ iceServers: [...(o.iceServers ?? DEFAULT_ICE_SERVERS)] })

type Report = (s: LinkStatus, detail?: string) => void

/** Status reporter: drops repeats, and fails the link when it does not connect in time. */
function reporter(o: LinkOptions): { report: Report; status(): LinkStatus | null; negotiating(): void; dispose(): void } {
  let last: LinkStatus | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let closed = false
  const clear = () => { if (timer !== undefined) { clearTimeout(timer); timer = undefined } }
  const report: Report = (s, detail) => {
    if (closed) return
    if (s === "connected" || s === "failed" || s === "disconnected" || s === "room-full") clear()
    if (s === last) return
    last = s
    o.onStatus?.(s, detail)
  }
  return {
    report,
    status: () => last,
    negotiating: () => {
      if (timer !== undefined || last === "connected") return
      timer = setTimeout(() => { timer = undefined; report("failed", "Could not connect in time. The network may block direct connections (a TURN server is needed).") }, o.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS)
    },
    dispose: () => { closed = true; clear() },
  }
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

/** The pairing relay is only needed to set the link up: losing it later does not drop a connected video. */
function lostRelay(st: { report: Report; status(): LinkStatus | null }): void {
  const s = st.status()
  if (s !== "connected" && s !== "failed" && s !== "disconnected" && s !== "room-full") st.report("failed", "The pairing service closed the connection before the link was established.")
}

/** A failing negotiation step (bad SDP, closed connection) is a failed link, not a silent one. */
function guarded(st: { report: Report }, fn: (m: ServerMessage) => Promise<void>): (m: ServerMessage) => Promise<void> {
  return async (m) => { try { await fn(m) } catch (e) { st.report("failed", `Negotiation failed: ${(e as Error).message}`) } }
}

function wire(pc: RTCPeerConnection, report: Report) {
  const update = (state: string) => {
    if (state === "connected" || state === "completed") report("connected")
    else if (state === "failed") report("failed", "Connection failed (ICE). The network may block direct connections (a TURN server is needed).")
    else if (state === "disconnected" || state === "closed") report("disconnected")
  }
  pc.onconnectionstatechange = () => update(pc.connectionState)
  // Older Safari has no connectionState: fall back on the ICE state.
  pc.oniceconnectionstatechange = () => { if (pc.connectionState === undefined) update(pc.iceConnectionState) }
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
  const pc = new RTCPeerConnection(rtcConfig(o))
  const st = reporter(o)
  pc.ondatachannel = (e) => { e.channel.onmessage = (m) => { try { o.onInfo?.(JSON.parse(String(m.data)) as PhoneInfo) } catch { /* ignore */ } } }
  pc.addTransceiver("video", { direction: "recvonly" })
  let resolveStream!: (s: MediaStream) => void
  const stream = new Promise<MediaStream>((r) => { resolveStream = r })
  pc.ontrack = (e) => resolveStream(e.streams[0] ?? new MediaStream([e.track]))
  st.report("connecting")
  let link: ReturnType<typeof wire> | null = null
  const sig = joinRoom(o.signalingUrl, o.room, "screen", guarded(st, async (m: ServerMessage) => {
    if (m.type === "joined" && m.peers === 0) st.report("waiting-for-peer")
    if (m.type === "full") st.report("room-full")
    if (m.type === "peer") { st.report("negotiating"); st.negotiating() }
    if (m.type === "peer-left") st.report("disconnected")
    if (m.type !== "signal") return
    if (m.data.kind === "offer") {
      await pc.setRemoteDescription({ type: "offer", sdp: m.data.sdp })
      await link?.flush()
      await pc.setLocalDescription(await pc.createAnswer())
      await gathered(pc)
      ;(await sig).sendSignal({ kind: "answer", sdp: pc.localDescription!.sdp })
    } else await link?.ice(m.data)
  }), () => lostRelay(st))
  link = wire(pc, st.report)
  sig.catch((e: Error) => st.report("failed", e.message))
  return { stream, close: () => { st.dispose(); pc.close(); void sig.then((s) => s.close(), () => {}) } }
}

/** Phone side: send the camera stream to the screen waiting in the room. */
export function sendPhoneStream(o: LinkOptions & { readonly stream: MediaStream; readonly maxBitrate?: number; readonly info?: PhoneInfo }): { close(): void; setInfo(i: PhoneInfo): void; replaceStream(s: MediaStream): Promise<void> } {
  const pc = new RTCPeerConnection(rtcConfig(o))
  const st = reporter(o)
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
  st.report("connecting")
  let link: ReturnType<typeof wire> | null = null
  const offer = async () => {
    await pc.setLocalDescription(await pc.createOffer())
    await gathered(pc)
    ;(await sig).sendSignal({ kind: "offer", sdp: pc.localDescription!.sdp })
  }
  const sig = joinRoom(o.signalingUrl, o.room, "camera", guarded(st, async (m) => {
    if (m.type === "joined" && m.peers === 0) st.report("waiting-for-peer")
    if (m.type === "full") st.report("room-full")
    if (m.type === "peer-left") st.report("disconnected")
    if (m.type === "peer" && m.role === "screen") { st.report("negotiating"); st.negotiating(); await offer() }
    if (m.type !== "signal") return
    if (m.data.kind === "answer") { await pc.setRemoteDescription({ type: "answer", sdp: m.data.sdp }); await link?.flush() }
    else await link?.ice(m.data)
  }), () => lostRelay(st))
  link = wire(pc, st.report)
  sig.catch((e: Error) => st.report("failed", e.message))
  return {
    close: () => { st.dispose(); pc.close(); void sig.then((s) => s.close(), () => {}) },
    setInfo: (i) => { info = i; if (meta.readyState === "open") meta.send(JSON.stringify(i)) },
    replaceStream: async (s) => {
      const track = s.getVideoTracks()[0]
      if (!track) return
      track.contentHint = "detail"
      await pc.getSenders().find((x) => x.track?.kind === "video")?.replaceTrack(track)
    },
  }
}
