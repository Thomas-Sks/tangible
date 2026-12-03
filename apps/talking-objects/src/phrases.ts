// Every sentence the app says, in one place. Only the user's own label and note are spoken about a box:
// the app never generates dosage, frequency or medical advice (V7).
export const PHRASES = {
  announce: (label: string, note?: string | undefined) => (note ? `${label}. ${note}` : label),
  notRecognised: "Not recognised, hold it closer.",
  two: (labels: readonly string[]) => `${labels.length} items: ${labels.join(" and ")}. Show only one.`,
  unknown: "Unknown item.",
  kitReceived: (n: number) => `${n} ${n === 1 ? "product" : "products"} received. Press Start listening, then pick one up.`,
  kitFailed: "This link has expired or was already used. Ask your assistant for a new code.",
  idle: "Listening.",
  cameraLost: "Camera lost. Trying again.",
  cameraBack: "Camera back.",
  disclaimer: "Talking Objects reads the names your assistant gave your products. It is an assistive tool, not a medical device. When in doubt, ask a pharmacist.",
  started: "Ready. Pick up a product.",
  noKit: "No products yet. Ask your assistant to send them with a code.",
} as const
