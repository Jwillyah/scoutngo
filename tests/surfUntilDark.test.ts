import { describe, expect, it } from 'vitest'
import { cleanLine, cleanMoment } from '../src/core/homeTiles.ts'
import { daylightAt, stretchWords, surfWindow } from '../src/lib/surfTapIn.ts'
import type { RangeHour } from '../src/lib/surfPageData.ts'

/*
 * Phone, Sat 5 Dec 2026, 2:49 PM, Virginia Beach: the Surf tile said "clean
 * 3p–5p" while the wind stayed light offshore all evening. 5p was not the end
 * of clean: sunset at the oceanfront is 4:48 PM, and the window is daylight
 * only, so the 5:30 hour (clean, with surf) dropped out in the dark. When the
 * sun, not the surf, ends the window, it says "until dark".
 */
const TZ = 'America/New_York'
const H = 3_600_000
const VB = { lat: 36.85, lon: -75.977 }
const daylight = daylightAt(VB)
/* Hours stamped at the half hour, as the one series is: 12:30 PM EST onward on 5 Dec. */
const hour = (k: number, o: Partial<RangeHour> = {}): RangeHour =>
  ({ at: new Date(Date.UTC(2026, 11, 5, 17, 30) + k * H), centerFt: 2, quality: 'Fair', clean: true, chop: false, shape: 'Clean', windKt: 6, side: 'offshore', periodS: 8, fromDeg: 292, ...o }) as RangeHour
/* 12:30 and 1:30 bumpy; clean from 2:30 PM through 9:30 PM. */
const evening = Array.from({ length: 10 }, (_, k) => hour(k, k < 2 ? { clean: false } : {}))
const at249 = new Date('2026-12-05T19:49:00Z')
const at330 = new Date('2026-12-05T20:30:00Z')

describe('the surf window that sunset ends says "until dark"', () => {
  it('5 Dec, clean all evening: the window runs to 5p because of the dark, and knows it', () => {
    const w = surfWindow(evening, at249, daylight)
    expect(w).not.toBeNull()
    expect(new Date(w!.to).toISOString()).toBe('2026-12-05T22:00:00.000Z')
    expect(w!.dark).toBe(true)
    expect(stretchWords(w!, at249, TZ)).toBe('2p–dark')
  })
  it('the tile: "clean 2p–dark" ahead, "clean until dark" while on', () => {
    const w = surfWindow(evening, at249, daylight)!
    const tile = { from: w.from.getTime(), to: w.to.getTime(), words: stretchWords(w, at330, TZ), dark: w.dark }
    expect(cleanLine({ ...tile, from: tile.from + 2 * H }, at249, TZ)).toBe('clean 2p–dark')
    expect(cleanLine(tile, at330, TZ)).toBe('clean until dark')
    expect(cleanMoment({ from: w.from, to: w.to, words: tile.words, size: null, dark: true }, at330, TZ)?.eyebrow).toBe('Clean now · until dark')
  })
  it('clean that ends in daylight still says its hour', () => {
    const short = evening.map((h, k) => (k >= 4 ? { ...h, clean: false } : h))
    const w = surfWindow(short, at249, daylight)!
    expect(w.dark).toBe(false)
    expect(stretchWords(w, at249, TZ)).toBe('2p–4p')
    expect(cleanLine({ from: w.from.getTime(), to: w.to.getTime(), words: 'x', dark: w.dark }, at330, TZ)).toBe('clean until 4p')
  })
  it('a window whose next hour is dark but not clean ends on its hour, not "dark"', () => {
    const shut = evening.map((h, k) => (k === 5 ? { ...h, clean: false } : h))
    const w = surfWindow(shut, at249, daylight)!
    expect(w.dark).toBe(false)
    expect(stretchWords(w, at249, TZ)).toBe('2p–5p')
  })
})
