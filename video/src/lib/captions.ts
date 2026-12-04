// Captions: word timings from the script (no voice yet) or from a transcript,
// then grouped into short pages that respect reading limits.
import type { Caption } from '@remotion/captions';
import type { Placed } from './timeline';

/** Spreads each scene's `say` over the scene, weighting words by length. */
export function scriptCaptions(placed: Placed[], fps: number): Caption[] {
  const out: Caption[] = [];
  for (const p of placed) {
    const words = (p.spec.say ?? '').split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const startMs = ((p.start + 6) / fps) * 1000; // after the incoming transition
    const endMs = ((p.start + p.frames - 10) / fps) * 1000;
    const weights = words.map((w) => w.length + 3);
    const total = weights.reduce((a, b) => a + b, 0);
    let t = startMs;
    words.forEach((w, i) => {
      const d = ((endMs - startMs) * weights[i]) / total;
      out.push({ text: (i ? ' ' : '') + w, startMs: t, endMs: t + d, timestampMs: t + d / 2, confidence: 1 });
      t += d;
    });
  }
  return out;
}

export interface CaptionPage { startMs: number; endMs: number; tokens: { text: string; fromMs: number; toMs: number }[] }

/**
 * Groups word captions into pages of at most `maxChars` characters, breaking
 * after punctuation when possible and on pauses longer than 600 ms.
 */
export function paginate(captions: Caption[], maxChars: number): CaptionPage[] {
  const pages: CaptionPage[] = [];
  let cur = null as CaptionPage | null;
  let len = 0;
  const words = captions.filter((c) => c.text.trim());
  words.forEach((c, i) => {
    const word = c.text.trim();
    const gap = cur ? c.startMs - cur.endMs : 0;
    const prev = cur?.tokens.at(-1)?.text ?? '';
    // Rest of the sentence after this word: keep a short tail with its page.
    const tail = restOfSentence(words, i);
    const fits = len + 1 + word.length <= maxChars;
    const tailFits = len + 1 + tail <= maxChars * 1.3 && tail - word.length <= 12;
    const softBreak = /[,;:]$/.test(prev) && len >= maxChars * 0.5;
    if (!cur || gap > 600 || /[.!?]$/.test(prev) || (!fits && !tailFits) || (softBreak && !tailFits)) {
      cur = { startMs: c.startMs, endMs: c.endMs, tokens: [] };
      pages.push(cur);
      len = 0;
    }
    cur.tokens.push({ text: word, fromMs: c.startMs, toMs: c.endMs });
    cur.endMs = c.endMs;
    len += (len ? 1 : 0) + word.length;
  });
  // Keep each page on screen at least 0.8 s when the next one allows it.
  pages.forEach((p, i) => {
    const next = pages[i + 1]?.startMs ?? Infinity;
    p.endMs = Math.min(Math.max(p.endMs, p.startMs + 800), next);
  });
  return pages;
}

/** Characters from word i to the end of its sentence (or the next pause). */
function restOfSentence(words: Caption[], i: number): number {
  let n = 0;
  for (let j = i; j < words.length; j++) {
    if (j > i && words[j].startMs - words[j - 1].endMs > 600) break;
    const w = words[j].text.trim();
    n += (j > i ? 1 : 0) + w.length;
    if (/[.!?]$/.test(w)) break;
  }
  return n;
}
