import type { Tangible } from "@tangible/core"
import type { ItemData } from "./data.js"

/** Everything this app does with core events. Output is injected so tests can observe it without a browser. */
export interface Output {
  show(text: string): void
}

export function wireHandlers(t: Tangible, out: Output): void {
  const label = (id: string) => (t.registry.objects.get(id)?.data as ItemData | undefined)?.label ?? id
  t.on("appear", (e) => out.show(`${label(e.object)} appeared`))
  t.on("near", (e) => out.show(`${label(e.a)} is near ${label(e.b)}`))
  // Never guess: the core says when it is not sure; decide here what to tell the user.
  t.on("uncertain", (e) => out.show(`Not sure about ${label(e.object)}`))
}
