import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_ICE_SERVERS, receivePhoneStream, sendPhoneStream, type LinkStatus } from "./index.js"

class FakePC {
  static last: FakePC
  static configs: RTCConfiguration[] = []
  connectionState = "new"
  iceConnectionState = "new"
  iceGatheringState = "complete"
  remoteDescription: unknown = null
  localDescription = { sdp: "x" }
  onconnectionstatechange: (() => void) | null = null
  oniceconnectionstatechange: (() => void) | null = null
  ondatachannel = null
  ontrack = null
  constructor(cfg: RTCConfiguration) { FakePC.configs.push(cfg); FakePC.last = this }
  addTransceiver() {}
  createDataChannel() { return { readyState: "closed", send() {} } }
  addTrack() { return { getParameters: () => ({}), setParameters: async () => {} } }
  async createOffer() { return { type: "offer", sdp: "x" } }
  async createAnswer() { return { type: "answer", sdp: "x" } }
  async setLocalDescription() {}
  async setRemoteDescription() {}
  addEventListener() {}
  removeEventListener() {}
  close() { this.connectionState = "closed" }
  set(state: string) { this.connectionState = state; this.onconnectionstatechange?.() }
}

class FakeWS {
  static last: FakeWS
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  sent: unknown[] = []
  constructor(public url: string) { FakeWS.last = this; queueMicrotask(() => this.onopen?.()) }
  send(d: string) { this.sent.push(JSON.parse(d)) }
  close() { this.onclose?.() }
  deliver(m: unknown) { this.onmessage?.({ data: JSON.stringify(m) }) }
}

const flush = () => new Promise((r) => setTimeout(r, 0))
const track = { contentHint: "", kind: "video" }
const stream = { getVideoTracks: () => [track] } as unknown as MediaStream

describe("phone link status and ICE", () => {
  let seen: [LinkStatus, string | undefined][]
  const onStatus = (s: LinkStatus, d?: string) => { seen.push([s, d]) }
  beforeEach(() => {
    seen = []; FakePC.configs = []
    vi.stubGlobal("RTCPeerConnection", FakePC)
    vi.stubGlobal("WebSocket", FakeWS)
    vi.stubGlobal("MediaStream", class {})
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it("uses the default STUN server, or the configured iceServers (TURN) on both sides", () => {
    receivePhoneStream({ signalingUrl: "ws://x", room: "ABCD" })
    sendPhoneStream({ signalingUrl: "ws://x", room: "ABCD", stream })
    expect(FakePC.configs[0]!.iceServers).toEqual(DEFAULT_ICE_SERVERS)
    expect(FakePC.configs[1]!.iceServers).toEqual(DEFAULT_ICE_SERVERS)
    const turn = [{ urls: "turn:t.example:3478", username: "u", credential: "c" }]
    receivePhoneStream({ signalingUrl: "ws://x", room: "ABCD", iceServers: turn })
    sendPhoneStream({ signalingUrl: "ws://x", room: "ABCD", stream, iceServers: turn })
    expect(FakePC.configs[2]!.iceServers).toEqual(turn)
    expect(FakePC.configs[3]!.iceServers).toEqual(turn)
  })

  it("reports connecting, connected, disconnected and failed (with a detail), without repeats", async () => {
    sendPhoneStream({ signalingUrl: "ws://x", room: "ABCD", stream, onStatus })
    await flush()
    FakePC.last.set("connected"); FakePC.last.set("connected")
    FakePC.last.set("disconnected")
    FakePC.last.set("failed")
    expect(seen.map(([s]) => s)).toEqual(["connecting", "connected", "disconnected", "failed"])
    expect(seen.at(-1)![1]).toMatch(/TURN/)
  })

  it("falls back on iceConnectionState when connectionState is missing", async () => {
    receivePhoneStream({ signalingUrl: "ws://x", room: "ABCD", onStatus })
    const pc = FakePC.last as unknown as { connectionState: unknown; iceConnectionState: string; oniceconnectionstatechange: () => void }
    pc.connectionState = undefined
    pc.iceConnectionState = "failed"; pc.oniceconnectionstatechange()
    expect(seen.at(-1)![0]).toBe("failed")
  })

  it("fails when the link does not connect within the timeout after a peer joined", async () => {
    vi.useFakeTimers()
    receivePhoneStream({ signalingUrl: "ws://x", room: "ABCD", onStatus, connectTimeoutMs: 5000 })
    await vi.advanceTimersByTimeAsync(0)
    FakeWS.last.deliver({ type: "peer", role: "camera" })
    await vi.advanceTimersByTimeAsync(4000)
    expect(seen.at(-1)![0]).toBe("negotiating")
    await vi.advanceTimersByTimeAsync(1500)
    expect(seen.at(-1)![0]).toBe("failed")
  })

  it("does not time out once connected", async () => {
    vi.useFakeTimers()
    receivePhoneStream({ signalingUrl: "ws://x", room: "ABCD", onStatus, connectTimeoutMs: 5000 })
    await vi.advanceTimersByTimeAsync(0)
    FakeWS.last.deliver({ type: "peer", role: "camera" })
    FakePC.last.set("connected")
    await vi.advanceTimersByTimeAsync(10_000)
    expect(seen.at(-1)![0]).toBe("connected")
  })

  it("fails when the relay closes before the link is up, but not after, and not after close()", async () => {
    sendPhoneStream({ signalingUrl: "ws://x", room: "ABCD", stream, onStatus })
    await flush()
    FakeWS.last.deliver({ type: "peer", role: "screen" })
    FakeWS.last.close()
    expect(seen.at(-1)![0]).toBe("failed")
    seen = []
    const link = sendPhoneStream({ signalingUrl: "ws://x", room: "ABCD", stream, onStatus })
    await flush()
    FakePC.last.set("connected")
    FakeWS.last.close()
    expect(seen.map(([s]) => s)).toEqual(["connecting", "connected"])
    seen = []
    const l2 = sendPhoneStream({ signalingUrl: "ws://x", room: "ABCD", stream, onStatus })
    await flush()
    l2.close()
    await flush()
    expect(seen.map(([s]) => s)).toEqual(["connecting"])
    void link
  })

  it("reports an unreachable relay as failed with the reason", async () => {
    vi.stubGlobal("WebSocket", class { onerror: (() => void) | null = null; constructor() { queueMicrotask(() => this.onerror?.()) } })
    receivePhoneStream({ signalingUrl: "ws://nope", room: "ABCD", onStatus })
    await flush()
    expect(seen.at(-1)).toEqual(["failed", "Cannot reach the pairing service at ws://nope"])
  })
})
