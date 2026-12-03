import { kitSchema, type Kit } from "./model.js"

/** Talking Objects backend (voice generation and one-time kits). Set VITE_TALKING_API at build time. */
export const API = (import.meta.env.VITE_TALKING_API as string | undefined) ?? ""

export type VoiceResult = { readonly audio: string } | { readonly error: "voice-not-configured" | "bad-code" | "voice-failed" | "offline" }

export async function generateVoice(text: string, code: string): Promise<VoiceResult> {
  if (!API) return { error: "voice-not-configured" }
  try {
    const r = await fetch(`${API}/voice`, { method: "POST", headers: { "content-type": "application/json", "x-assistant-code": code }, body: JSON.stringify({ text }) })
    const j = await r.json()
    return r.ok ? { audio: String(j.audio) } : { error: j.error ?? "voice-failed" }
  } catch { return { error: "offline" } }
}

export async function uploadKit(kit: Kit, code: string): Promise<string> {
  const r = await fetch(`${API}/kits`, { method: "POST", headers: { "content-type": "application/json", "x-assistant-code": code }, body: JSON.stringify(kit) })
  const j = await r.json()
  if (!r.ok) throw new Error(j.error === "bad-code" ? "Wrong assistant code." : `Upload failed (${j.error ?? r.status}).`)
  return String(j.id)
}

/** Downloads a kit once and validates it; never trusts its content. */
export async function fetchKit(id: string): Promise<Kit> {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error("bad-id")
  const r = await fetch(`${API}/kits/${id}`)
  if (!r.ok) throw new Error(r.status === 410 ? "expired" : "not-found")
  return kitSchema.parse(await r.json())
}

/** Voice status without generating anything: an empty text is rejected after the code and configuration checks. */
export async function voiceStatus(code: string): Promise<"ready" | "voice-not-configured" | "bad-code" | "offline"> {
  if (!API) return "voice-not-configured"
  try {
    const r = await fetch(`${API}/voice`, { method: "POST", headers: { "content-type": "application/json", "x-assistant-code": code }, body: JSON.stringify({ text: "" }) })
    const j = await r.json()
    return r.status === 400 && j.error === "bad-text" ? "ready" : j.error === "bad-code" ? "bad-code" : "voice-not-configured"
  } catch { return "offline" }
}
