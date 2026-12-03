/**
 * Pairing protocol between a phone (camera) and a screen, over a WebSocket relay.
 * The relay only forwards WebRTC offers, answers and ICE candidates; video goes directly from the phone to the screen.
 * Same protocol for the local dev relay (server/local-signaling.ts) and the AWS Lambda relay (infra/).
 */
export type Role = "camera" | "screen"
export type ClientMessage =
  | { readonly action: "join"; readonly room: string; readonly role: Role }
  | { readonly action: "signal"; readonly room: string; readonly data: SignalData }
export type ServerMessage =
  | { readonly type: "joined"; readonly peers: number }
  | { readonly type: "peer"; readonly role: Role }
  | { readonly type: "peer-left" }
  | { readonly type: "full" }
  | { readonly type: "signal"; readonly data: SignalData }
export type SignalData =
  | { readonly kind: "offer" | "answer"; readonly sdp: string }
  | { readonly kind: "ice"; readonly candidate: RTCIceCandidateInit }

export const ROOM_RE = /^[A-Z0-9]{4,16}$/

/** Random room code without ambiguous characters (0/O, 1/I). */
export function newRoomCode(length = 6): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")
}
