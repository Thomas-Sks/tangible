// Phone page: opens the rear camera and streams it to the screen that showed the QR code.
import "@fontsource/creepster"
import "./style.css"
import { ROOM_RE, sendPhoneStream, type LinkStatus } from "@tangible/source-phone"
import { SIGNALING_URL } from "./config.js"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const room = (new URLSearchParams(location.search).get("room") ?? "").toUpperCase()
const status = $("status")
$("room").textContent = room || "missing"

const TEXT: Record<LinkStatus, string> = {
  connecting: "Connecting…", "waiting-for-peer": "Waiting for the game screen…", negotiating: "Connecting to the game screen…",
  connected: "Connected! Point the camera at the cards.", disconnected: "Disconnected. Scan the QR code again.", "room-full": "This room is already in use.", failed: "Connection failed. Are both devices on the same Wi-Fi?",
}

let facing: "environment" | "user" = "environment"
let stream: MediaStream | null = null
let link: ReturnType<typeof sendPhoneStream> | null = null
const preview = $<HTMLVideoElement>("preview")

const open = (f: typeof facing) => navigator.mediaDevices.getUserMedia({
  audio: false, video: { facingMode: { ideal: f }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
})

$("go").addEventListener("click", async () => {
  if (!ROOM_RE.test(room)) { status.textContent = "Missing room code: scan the QR code on the game screen."; return }
  try {
    stream = await open(facing)
    preview.srcObject = stream
    $("go").hidden = true
    $("switch").hidden = false
    // Keep the screen on while streaming (supported on recent iOS and Android).
    await (navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<unknown> } }).wakeLock?.request("screen").catch(() => {})
    link = sendPhoneStream({ signalingUrl: SIGNALING_URL, room, stream, info: { facing }, onStatus: (s) => { status.textContent = TEXT[s] } })
  } catch (e) {
    status.textContent = `Camera not available: ${(e as Error).message}`
  }
})

$("switch").addEventListener("click", async () => {
  facing = facing === "environment" ? "user" : "environment"
  try {
    const next = await open(facing)
    await link?.replaceStream(next)
    stream?.getTracks().forEach((t) => t.stop())
    stream = next
    preview.srcObject = next
    preview.classList.toggle("mirrored", facing === "user")
    link?.setInfo({ facing })
    $("switch").textContent = facing === "user" ? "Switch to rear camera" : "Switch to front camera"
  } catch (e) {
    status.textContent = `Cannot switch camera: ${(e as Error).message}`
  }
})
