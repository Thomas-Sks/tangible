// Every sentence the app says, in one place. Only the helper's name and note are spoken about an object:
// the app never generates advice of its own (U7).
export const PHRASES = {
  announce: (label: string, note?: string | undefined) => (note ? `${label}. ${note}` : label),
  notRecognised: "Not recognised, hold it closer.",
  two: (labels: readonly string[]) => `${labels.length} items: ${labels.join(" and ")}. Show only one.`,
  unknown: "Unknown item.",
  paired: "Paired with your helper. Press Start listening, then pick up a product.",
  pairFailed: "This pairing code no longer works. Ask your helper to show it again.",
  unpaired: "This phone is no longer paired. Ask your helper to pair it again.",
  idle: "Listening.",
  cameraLost: "Camera lost. Trying again.",
  cameraBack: "Camera back.",
  disclaimer: "Talking Objects says the names your helper gave your things. It is an assistive tool, not a medical device: for medicines, when in doubt, ask a pharmacist.",
  started: "Ready. Pick up a product.",
  offline: "Paired, but the list could not be downloaded yet. It will update when the phone is online.",
  noKit: "No products yet. Ask your helper to pair this phone and add some.",
} as const
