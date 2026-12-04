import { kitSchema, type Kit } from "./model.js"

/** Talking Objects backend (voice generation and the shared list of the paired phone). Set VITE_TALKING_API at build time.
 * No login: each helper desk gets its own session (list id + write key) the first time it needs one. */
export const API = (import.meta.env.VITE_TALKING_API as string | undefined) ?? ""

export const LIST_ID = /^[a-f0-9]{32}$/

export interface Session { readonly id: string; readonly key: string }
export type VoiceResult = { readonly audio: string } | { readonly error: "voice-not-configured" | "daily-limit" | "bad-session" | "voice-failed" | "offline" }

const writer = (s: Session) => ({ "content-type": "application/json", "x-list-id": s.id, "x-list-key": s.key })
const fail = async (r: Response, what: string) => {
  const j = (await r.json().catch(() => ({}))) as { error?: string }
  return new Error(`${what} failed (${j.error ?? r.status}).`)
}

export async function generateVoice(text: string, session: Session): Promise<VoiceResult> {
  if (!API) return { error: "voice-not-configured" }
  try {
    const r = await fetch(`${API}/voice`, { method: "POST", headers: writer(session), body: JSON.stringify({ text }) })
    const j = await r.json()
    return r.ok ? { audio: String(j.audio) } : { error: j.error ?? "voice-failed" }
  } catch { return { error: "offline" } }
}

/** Helper: creates this desk's session: the list id (128-bit, the phone's read secret) and its write key. */
export async function createSession(): Promise<Session> {
  const r = await fetch(`${API}/lists`, { method: "POST" })
  if (!r.ok) throw await fail(r, "Session")
  const j = (await r.json()) as { id: unknown; key: unknown }
  const s = { id: String(j.id), key: String(j.key) }
  if (!LIST_ID.test(s.id) || !LIST_ID.test(s.key)) throw new Error("Session failed (bad id).")
  return s
}

/** Helper: replaces the whole list (products, layouts, audio). */
export async function pushList(s: Session, kit: Kit): Promise<void> {
  const r = await fetch(`${API}/lists/${s.id}`, { method: "PUT", headers: writer(s), body: JSON.stringify(kit) })
  if (!r.ok) throw await fail(r, "Sync")
}

/** Helper: unpairs the phone (the list is deleted on the server). */
export async function deleteList(s: Session): Promise<void> {
  const r = await fetch(`${API}/lists/${s.id}`, { method: "DELETE", headers: writer(s) })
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

/** Voice status without generating anything: an empty text is rejected right after the configuration check. */
export async function voiceStatus(): Promise<"ready" | "voice-not-configured" | "offline"> {
  if (!API) return "voice-not-configured"
  try {
    const r = await fetch(`${API}/voice`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "" }) })
    const j = await r.json()
    return r.status === 400 && j.error === "bad-text" ? "ready" : "voice-not-configured"
  } catch { return "offline" }
}
