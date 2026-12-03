import type { SlotData } from "./data.js"
import type { Output } from "./announcer.js"
import { PHRASES } from "./phrases.js"

export type LabelStep =
  | { readonly step: "idle" }
  | { readonly step: "show" }
  | { readonly step: "name"; readonly slot: number; readonly existing: string | null }
  | { readonly step: "confirm"; readonly slot: number; readonly label: string; readonly note?: string }

/** Guided labelling (L1–L5). Saving only happens after an explicit confirmation. Pure: storage is injected. */
export class Labelling {
  state: LabelStep = { step: "idle" }
  constructor(
    private readonly out: Output,
    private readonly read: (slot: number) => SlotData | null,
    private readonly save: (slot: number, data: SlotData) => void,
    private readonly now: () => number,
    private readonly announceMin = 0.6,
  ) {}

  start(): void { this.state = { step: "show" }; this.out.say(PHRASES.label.show, { interrupt: true }) }

  /** L1/L2/L4: the first confident focus picks the box. */
  onFocus(slot: number, confidence: number): void {
    if (this.state.step !== "show" || confidence < this.announceMin) return
    const existing = this.read(slot)?.label ?? null
    this.state = { step: "name", slot, existing }
    this.out.say(existing ? PHRASES.label.existing(existing) : PHRASES.label.askName(slot), { interrupt: true })
  }

  /** L3: read back and wait for confirmation. Empty names are refused. */
  submit(label: string, note?: string): boolean {
    if (this.state.step !== "name") return false
    const l = label.trim().slice(0, 80), n = note?.trim().slice(0, 200)
    if (!l) return false
    this.state = { step: "confirm", slot: this.state.slot, label: l, ...(n ? { note: n } : {}) }
    this.out.say(PHRASES.label.readBack(l, n || undefined), { interrupt: true })
    return true
  }

  confirm(): boolean {
    if (this.state.step !== "confirm") return false
    const { slot, label, note } = this.state
    this.save(slot, { label, ...(note ? { note } : {}), createdAt: this.now() })
    this.out.say(PHRASES.label.saved(label), { interrupt: true })
    this.out.earcon("ok")
    this.state = { step: "idle" }
    return true
  }

  /** Back to typing the name (wrong read-back). */
  retry(): void {
    if (this.state.step === "confirm") { this.state = { step: "name", slot: this.state.slot, existing: this.read(this.state.slot)?.label ?? null }; this.out.say(PHRASES.label.askName(this.state.slot)) }
  }

  cancel(): void {
    if (this.state.step === "idle") return
    this.state = { step: "idle" }
    this.out.say(PHRASES.label.cancelled, { interrupt: true })
  }
}
