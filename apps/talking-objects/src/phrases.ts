// Every sentence the app says, in one place. Only the user's own label and note are spoken about a box:
// the app never generates dosage, frequency or medical advice (V7).
export const PHRASES = {
  announce: (label: string, note?: string) => (note ? `${label}. ${note}` : label),
  notRecognised: "Not recognised, bring the box closer.",
  tooFar: "Bring the box closer.",
  two: (labels: readonly string[]) => `${labels.length} boxes: ${labels.join(" and ")}. Show only one.`,
  unlabelled: "Unlabelled box. Double tap Label to name it.",
  idle: "Listening.",
  cameraLost: "Camera lost. Trying again.",
  cameraBack: "Camera back.",
  disclaimer: "Talking Objects reads the names you gave your boxes. It is an assistive tool, not a medical device. When in doubt, ask a pharmacist.",
  started: "Ready. Pick up a box.",
  label: {
    show: "Hold the box in front of you.",
    askName: (slot: number) => `Box ${slot + 1} found. Type its name, then confirm.`,
    existing: (label: string) => `This box is already called ${label}. Type a new name to replace it.`,
    readBack: (label: string, note?: string) => `${label}${note ? `, note: ${note}` : ""}. Confirm?`,
    saved: (label: string) => `Saved. This box is now ${label}.`,
    cancelled: "Labelling cancelled.",
    deleted: (label: string) => `${label} deleted.`,
  },
} as const
