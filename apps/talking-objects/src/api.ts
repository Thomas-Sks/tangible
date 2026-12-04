import { kitSchema, type Kit } from "./model.js"

/** Talking Objects backend (voice generation and the shared list of the paired phone). Set VITE_TALKING_API at build time. */
export const API = (import.meta.env.VITE_TALKING_API as string | undefined) ?? ""

export const LIST_ID = /^[a-f0-9]{32}$/

export type VoiceResult = { readonly audio: string } | { readonly error: "voice-not-configured" | "bad-code" | "voice-failed" | "offline" }

const helper = (code: string) => ({ "content-type": "application/json", "x-helper-code": code })
const fail = async (r: Response, what: string) => {
  const j = (await r.json().catch(() => ({}))) as { error?: string }
  return new Error(j.error === "bad-code" ? "Wrong helper code." : `${what} failed (${j.error ?? r.status}).`)
}

export async function generateVoice(text: string, code: string): Promise<VoiceResult> {
  if (!API) return { error: "voice-not-configured" }
  try {
    const r = await fetch(`${API}/voice`, { method: "POST", headers: helper(code), body: JSON.stringify({ text }) })
    const j = await r.json()
    return r.ok ? { audio: String(j.audio) } : { error: j.error ?? "voice-failed" }
  } catch { return { error: "offline" } }
}

/** Helper: creates the shared list for one phone and returns its id (128-bit, the phone's read secret). */
export async function createList(code: string): Promise<string> {
  const r = await fetch(`${API}/lists`, { method: "POST", headers: helper(code) })
  if (!r.ok) throw await fail(r, "Pairing")
  const id = String(((await r.json()) as { id: unknown }).id)
  if (!LIST_ID.test(id)) throw new Error("Pairing failed (bad id).")
  return id
}

/** Helper: replaces the whole list (products, layouts, audio). */
export async function pushList(id: string, kit: Kit, code: string): Promise<void> {
  const r = await fetch(`${API}/lists/${id}`, { method: "PUT", headers: helper(code), body: JSON.stringify(kit) })
  if (!r.ok) throw await fail(r, "Sync")
}

/** Helper: unpairs the phone (the list is deleted on the server). */
export async function deleteList(id: string, code: string): Promise<void> {
  const r = await fetch(`${API}/lists/${id}`, { method: "DELETE", headers: helper(code) })
  if (!r.ok && r.status !== 404) throw await fail(r, "Unpairing")
}

export type FetchResult = { readonly kind: "list"; readonly kit: Kit; readonly etag: string } | { readonly kind: "unchanged" } | { readonly kind: "gone" }

/** Phone: reads the list, validates it, never trusts its content. Throws when offline (keep the last list). */
export async function fetchList(id: string, etag?: string): Promise<FetchResult> {
  if (!LIST_ID.test(id)) return { kind: "gone" }
  const r = await fetch(`${API}/lists/${id}`, { headers: etag ? { "if-none-match": etag } : {}, cache: "no-store" })
  if (r.status === 304) return { kind: "unchanged" }
  if (r.status === 404) return { kind: "gone" }
  if (!r.ok) throw new Error(`fetch ${r.status}`)
  return { kind: "list", kit: kitSchema.parse(await r.json()), etag: r.headers.get("etag") ?? "" }
}

/** Voice status without generating anything: an empty text is rejected after the code and configuration checks. */
export async function voiceStatus(code: string): Promise<"ready" | "voice-not-configured" | "bad-code" | "offline"> {
  if (!API) return "voice-not-configured"
  try {
    const r = await fetch(`${API}/voice`, { method: "POST", headers: helper(code), body: JSON.stringify({ text: "" }) })
    const j = await r.json()
    return r.status === 400 && j.error === "bad-text" ? "ready" : j.error === "bad-code" ? "bad-code" : "voice-not-configured"
  } catch { return "offline" }
}
