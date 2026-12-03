import type { Sfx } from "./sfx.js"

/** Procedural ghoul face (SVG, no image files). */
const FACE = `<svg viewBox="0 0 400 500" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="skin" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="#d8d2c4"/><stop offset="0.55" stop-color="#8f877a"/><stop offset="1" stop-color="#1b1515"/></radialGradient>
    <radialGradient id="eye" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff6c8"/><stop offset="0.25" stop-color="#ff3b1f"/><stop offset="0.7" stop-color="#3a0000"/><stop offset="1" stop-color="#000"/></radialGradient>
    <radialGradient id="mouth" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#000"/><stop offset="0.8" stop-color="#1a0000"/><stop offset="1" stop-color="#4a0000"/></radialGradient>
    <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="14"/></filter>
  </defs>
  <g filter="url(#rough)">
    <path d="M200 20 C320 20 370 120 360 230 C352 330 300 470 200 480 C100 470 48 330 40 230 C30 120 80 20 200 20Z" fill="url(#skin)"/>
    <path d="M70 120 Q200 60 330 120" stroke="#2a2020" stroke-width="10" fill="none" opacity="0.5"/>
    <ellipse cx="135" cy="200" rx="58" ry="66" fill="#050303"/>
    <ellipse cx="265" cy="200" rx="58" ry="66" fill="#050303"/>
    <circle class="pupil" cx="138" cy="205" r="22" fill="url(#eye)"/>
    <circle class="pupil" cx="262" cy="205" r="22" fill="url(#eye)"/>
    <path d="M190 260 L200 300 L210 260 Z" fill="#1a1010"/>
    <path d="M95 330 Q200 300 305 330 Q290 460 200 465 Q110 460 95 330Z" fill="url(#mouth)"/>
    <path d="M105 334 L120 372 L135 330 L150 380 L165 326 L180 384 L195 324 L210 386 L225 324 L240 382 L255 326 L270 378 L285 330 L298 368 L305 333" fill="#e9e2cf" stroke="#3a2b20" stroke-width="2"/>
    <path d="M125 452 L140 420 L155 455 L172 418 L190 460 L208 418 L226 460 L244 420 L262 455 L278 422 L292 448" fill="#d9d0ba" stroke="#3a2b20" stroke-width="2"/>
    <path d="M60 260 Q90 300 80 360 M340 260 Q310 300 320 360" stroke="#3b0000" stroke-width="5" fill="none" opacity="0.7"/>
  </g>
</svg>`

/**
 * The ending is a surprise, so it is not announced in the menu. Opt-out for sensitive players: open the game with
 * `?calm=1` (documented in the README). Reduced-motion users always get the calm version.
 */
export const jumpscareEnabled = (): boolean => new URLSearchParams(location.search).get("calm") !== "1"

/**
 * Winner jumpscare: a face rushes at the screen with a scream, one red flash (no strobing), then fades.
 * Reduced-motion users get the face without the rush, shake or flash. Can be switched off with ?calm=1.
 */
export function jumpscare(sfx: Sfx, reducedMotion: boolean): Promise<void> {
  if (!jumpscareEnabled()) return Promise.resolve()
  const el = document.createElement("div")
  el.className = `jumpscare${reducedMotion ? " calm" : ""}`
  el.setAttribute("role", "img")
  el.setAttribute("aria-label", "A screaming ghoul face")
  el.innerHTML = `<div class="flash"></div><div class="face">${FACE}</div>`
  document.body.append(el)
  sfx.play("scream")
  if (!reducedMotion) document.body.classList.add("shake")
  return new Promise((resolve) => {
    setTimeout(() => { document.body.classList.remove("shake"); el.classList.add("out") }, 1300)
    setTimeout(() => { el.remove(); resolve() }, 1900)
  })
}
