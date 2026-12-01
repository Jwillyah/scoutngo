import { describe, expect, it } from 'vitest'
// @ts-expect-error a .mjs script without types
import { glassDiff, glassVerdict, MIN_OPEN, REGION_SHARE } from '../scripts/windGlass.mjs'

/* Batch SIMPLE-4, Section 2.1: the audits count what the wind layer changed on the glass, over the open map only (scripts/windGlass.mjs). */
const picture = (w: number, h: number, paint: (x: number, y: number) => [number, number, number]) => {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) data.set([...paint(x, y), 255], (y * w + x) * 4)
  return { width: w, height: h, data }
}
const W = 120
const H = 240
const map = picture(W, H, (x, y) => [60 + (x % 7), 90 + (y % 5), 70])
/* The open map: under a 30 px top bar, over a sheet from 120 px down; the wind's colour only shows there. */
const OPEN = { top: 30, bottom: 120 }
const wind = picture(W, H, (x, y) => (y >= 30 && y < 120 ? [43 + (x % 7), 179 + (y % 5), 160] : [60 + (x % 7), 90 + (y % 5), 70]))

describe('glassDiff', () => {
  it('a colour over the whole open map changes every open region', () => {
    const g = glassDiff(wind, map, OPEN)
    expect(g.regions).toBe(24)
    expect(g.painted).toBe(24)
    expect(glassVerdict(g)).toBe('ok')
  })
  it('measured over the whole screen, the sheet would count against a layer that is drawing (the 30 Nov gate: 17 of 24, last row 0)', () => {
    const g = glassDiff(wind, map, { top: 0, bottom: H })
    expect(g.painted).toBeLessThan(Math.ceil(g.regions * 0.75))
  })
  it('a region mostly under the readout card is left out, not counted against the layer', () => {
    const card = { l: 60, t: 30, r: 120, b: 60 }
    const covered = picture(W, H, (x, y) => (y >= 30 && y < 120 && !(x >= 60 && y < 60) ? [43, 179, 160] : [60 + (x % 7), 90 + (y % 5), 70]))
    const g = glassDiff(covered, map, { ...OPEN, exclude: [card] })
    expect(g.regions).toBe(21)
    expect(g.shares.filter((s: number | null) => s === null)).toHaveLength(3)
    expect(g.painted).toBe(21)
  })
  it('nothing drawn is nothing changed: a layer that draws nothing fails', () => {
    const g = glassDiff(map, map, OPEN)
    expect(g.regions).toBe(24)
    expect(g.painted).toBe(0)
    expect(glassVerdict(g)).toMatch(/changed 0 of 24/)
  })
  it('too little open map is "could not look", never a pass', () => {
    const g = glassDiff(wind, map, { ...OPEN, exclude: [{ l: 0, t: 0, r: W, b: 130 }] })
    expect(g.regions).toBeLessThan(MIN_OPEN)
    expect(glassVerdict(g)).toMatch(/could not look/)
  })
  it('thin streaks alone are not a colour field', () => {
    const streaks = picture(W, H, (x, y) => (y % 8 === 0 ? [255, 255, 255] : [60 + (x % 7), 90 + (y % 5), 70]))
    const g = glassDiff(streaks, map, OPEN)
    expect(Math.max(...g.shares)).toBeLessThan(REGION_SHARE)
    expect(g.painted).toBe(0)
  })
  it('refuses two pictures of different sizes', () => {
    expect(() => glassDiff(map, picture(10, 10, () => [0, 0, 0]))).toThrow(/differ in size/)
  })
})
