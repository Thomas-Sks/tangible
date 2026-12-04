import { describe, expect, it } from 'vitest'
import { pages, type Frame } from './book'

const intr = { fx: 800, fy: 800, cx: 320, cy: 240, width: 640, height: 480 }
type M = Frame['markers'][number]
const quad = (s: number, squash = 1, ox = 0, jitter = 0, k = 0): M['corners'] => {
  const j = () => (jitter ? Math.sin(k * 12.9 + ox) * jitter : 0)
  const h = s / 2, v = (s / 2) * squash
  return [[320 - h + j(), 240 - v], [320 + h, 240 - v + j()], [320 + h + j(), 240 + v], [320 - h, 240 + v - j()]]
}
const mk = (n: number, face: (i: number) => number | null, opt: { s?: number; squash?: number; jitter?: number; extra?: M[] } = {}) =>
  Array.from({ length: n }, (_, i): Frame => {
    const id = face(i)
    const markers: M[] = [...(opt.extra ?? [])]
    if (id !== null) markers.push({ id, corners: quad(opt.s ?? 100, opt.squash ?? 1, 0, opt.jitter ?? 0, i) })
    return { t: i * 33, intrinsics: intr, markers }
  })

describe('pages', () => {
  it('no event for first face', () => expect(pages(mk(30, () => 3))).toEqual([]))
  it('flip A->B->A', () => {
    const r = pages(mk(120, i => (i < 30 ? 3 : i < 80 ? 4 : 3), { jitter: 0.4 }))
    expect(r.map(e => e.page)).toEqual([1, 0])
    expect(r[0].t).toBe(32 * 33)
  })
  it('flip with hand occlusion and missed frames', () => {
    const r = pages(mk(150, i => (i < 30 ? 3 : i < 62 ? null : i % 4 === 0 ? null : 4)))
    expect(r.map(e => e.page)).toEqual([1])
  })
  it('hidden then same face: no change', () => {
    expect(pages(mk(150, i => (i > 30 && i < 62 ? null : 3)))).toEqual([])
  })
  it('B first then A goes back to -1', () => {
    expect(pages(mk(60, i => (i < 20 ? 4 : 3))).map(e => e.page)).toEqual([-1])
  })
  it('single and double spurious frames ignored', () => {
    expect(pages(mk(60, i => (i === 30 ? 4 : 3)))).toEqual([])
    expect(pages(mk(60, i => (i === 30 || i === 32 ? 4 : 3)))).toEqual([])
  })
  it('grazing angle ignored', () => {
    expect(pages(mk(60, i => (i < 20 ? 3 : 4), { squash: 0.1 }).map((f, i) => (i < 20 ? { ...f, markers: [{ id: 3, corners: quad(100) }] } : f)))).toEqual([])
  })
  it('tiny / far marker ignored', () => {
    const fr = mk(60, i => (i < 20 ? 3 : 4)).map((f, i) => (i < 20 ? f : { ...f, markers: [{ id: 4, corners: quad(8) }] }))
    expect(pages(fr)).toEqual([])
  })
  it('stray marker ignored', () => {
    const extra: M[] = [{ id: 7, corners: quad(80, 1, 0) }, { id: 5, corners: quad(80) }]
    expect(pages(mk(60, () => 3, { extra }))).toEqual([])
    expect(pages(mk(60, i => (i < 20 ? 3 : 4), { extra })).map(e => e.page)).toEqual([1])
  })
  it('multiple flips in 20 s', () => {
    const r = pages(mk(600, i => 3 + (Math.floor(i / 60) % 2), { jitter: 0.3 }))
    expect(r.map(e => e.page)).toEqual([1, 0, 1, 0, 1, 0, 1, 0, 1])
  })
  it('empty input', () => expect(pages([])).toEqual([]))
})
