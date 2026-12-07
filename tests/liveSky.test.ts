import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { liveSkyOf, LIVE_SKY_STATES, MOON_BAND, STAR_MAX, type LiveSkyIn } from '../src/core/liveSky.ts'

/*
 * THE LIVE SKY (Batch LIVE, Section 7): eight states from the sky word's own
 * inputs; stars by the clear share and the darkness; the moon where it is;
 * drawn in code, under 30 KB all told, no photos.
 */
const base: LiveSkyIn = { sunDeg: 40, code: 0, cover: { low: 0, mid: 0, high: 0 }, word: 'Clear', moon: null }
const state = (o: Partial<LiveSkyIn>) => liveSkyOf({ ...base, ...o }).state

describe('eight states', () => {
  it('each from its inputs', () => {
    expect(state({})).toBe('clear-day')
    expect(state({ cover: { low: 45, mid: 10, high: 0 }, word: 'Partly cloudy' })).toBe('cloudy')
    expect(state({ word: 'Overcast', code: 3 })).toBe('overcast')
    expect(state({ code: 63, cover: { low: 90, mid: 80, high: 0 }, word: null })).toBe('rain')
    expect(state({ code: 45, word: 'Fog' })).toBe('fog')
    expect(state({ sunDeg: 4 })).toBe('golden')
    expect(state({ sunDeg: -25 })).toBe('night-clear')
    expect(state({ sunDeg: -25, word: 'Mostly cloudy', cover: { low: 80, mid: 0, high: 0 } })).toBe('night-cloudy')
    expect(LIVE_SKY_STATES).toHaveLength(8)
  })
  it('the sky word wins: the station\'s "Mostly cloudy" over a model\'s clear layers', () => {
    expect(state({ word: 'Mostly cloudy', cover: { low: 0, mid: 0, high: 0 } })).toBe('cloudy')
  })
  it('clouds as many as the cover', () => {
    expect(liveSkyOf({ ...base, cover: { low: 30, mid: 0, high: 0 }, word: 'Partly cloudy' }).clouds).toBeLessThan(liveSkyOf({ ...base, cover: { low: 75, mid: 0, high: 0 }, word: 'Mostly cloudy' }).clouds)
  })
})

describe('the night', () => {
  it('stars: the clear share times the darkness; a bright moon up takes some', () => {
    expect(liveSkyOf({ ...base, sunDeg: -30 }).stars).toBe(STAR_MAX)
    expect(liveSkyOf({ ...base, sunDeg: -9 }).stars).toBeLessThan(STAR_MAX / 2)
    const moonUp = liveSkyOf({ ...base, sunDeg: -30, moon: { alt: 40, az: 180, fraction: 1, waxing: false } })
    expect(moonUp.stars).toBeLessThan(STAR_MAX)
    expect(liveSkyOf({ ...base, sunDeg: -30, word: 'Mostly cloudy', cover: { low: 80, mid: 0, high: 0 } }).stars).toBe(0)
  })
  it('the moon where it is: east on the left, higher up the page when higher', () => {
    const east = liveSkyOf({ ...base, sunDeg: -30, moon: { alt: 20, az: 100, fraction: 0.5, waxing: true } }).moon!
    const west = liveSkyOf({ ...base, sunDeg: -30, moon: { alt: 60, az: 260, fraction: 0.5, waxing: true } }).moon!
    expect(east.x).toBeLessThan(0.5)
    expect(west.x).toBeGreaterThan(0.5)
    expect(west.y).toBeLessThan(east.y)
    /* In the band above the cards, never behind their words. */
    expect(east.y).toBeLessThanOrEqual(MOON_BAND[1])
    expect(liveSkyOf({ ...base, sunDeg: -30, moon: { alt: -5, az: 100, fraction: 0.5, waxing: true } }).moon).toBeNull()
  })
})

describe('drawn in code', () => {
  const files = ['src/core/liveSky.ts', 'src/components/LiveSky.tsx', 'src/lib/useLiveSky.ts', 'src/lib/liveSkySetting.ts', 'src/styles/live-sky.css']
  it('under 30 KB all told, no photos, a drift that stops under Reduce Motion, home only by default', () => {
    expect(files.reduce((n, f) => n + statSync(f).size, 0)).toBeLessThanOrEqual(30 * 1024)
    for (const f of files) expect(readFileSync(f, 'utf8')).not.toMatch(/\.(jpe?g|png|webp)\b|<img/)
    expect(readFileSync('src/styles/live-sky.css', 'utf8')).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\.lsky__drift\s*\{\s*animation: none/)
    expect(readFileSync('src/lib/liveSkySetting.ts', 'utf8')).toMatch(/return v === 'all' \|\| v === 'off' \? v : 'home'/)
  })
})

describe('Batch CORE, Section 4.6: the moon inside the safe area, never crisp behind a deck', () => {
  it('9% down at the least and 14% in from each side: at 390 x 844 its edges stay off the bars and on the screen', () => {
    for (const az of [60, 100, 180, 260, 300]) {
      const m = liveSkyOf({ ...base, sunDeg: -30, moon: { alt: 80, az, fraction: 0.6, waxing: true } }).moon!
      /* Radius 5 of the 100 x 200 frame, scaled 4.22 to fill 844 px; 47 px is the home-screen app's top inset. */
      expect(m.y * 844 - 5 * 4.22).toBeGreaterThanOrEqual(47)
      expect(m.x * 422 - 16 + 5 * 4.22).toBeLessThanOrEqual(390)
      expect(m.x * 422 - 16 - 5 * 4.22).toBeGreaterThanOrEqual(0)
    }
  })
  it('a mostly cloudy night hides it; thinner cloud dims it', () => {
    const moon = { alt: 40, az: 180, fraction: 0.9, waxing: false }
    expect(liveSkyOf({ ...base, sunDeg: -30, word: 'Overcast', cover: { low: 100, mid: 0, high: 0 }, moon }).moon).toBeNull()
    expect(liveSkyOf({ ...base, sunDeg: -30, word: null, cover: { low: 75, mid: 0, high: 0 }, moon }).moon).toBeNull()
    const clear = liveSkyOf({ ...base, sunDeg: -30, word: null, cover: { low: 0, mid: 0, high: 0 }, moon }).moon!
    const thin = liveSkyOf({ ...base, sunDeg: -30, word: null, cover: { low: 40, mid: 0, high: 0 }, moon }).moon!
    expect(thin.opacity).toBeLessThan(clear.opacity)
  })
})

/* SIMPLE-5 addendum 3, D1.4: the night's stars read as snow; never brighter than 20%, only in the top strip, none in rain. */
describe('the stars are faint', () => {
  it('every star 0.08 to 0.2', async () => {
    const { starOpacity, STAR_OPACITY_MAX, STAR_BAND } = await import('../src/core/liveSky.ts')
    expect(STAR_OPACITY_MAX).toBe(0.2)
    expect(STAR_BAND).toBe(0.2)
    for (const r of [0, 0.3, 0.7, 1, 2]) expect(starOpacity(r)).toBeLessThanOrEqual(0.2)
    expect(starOpacity(0)).toBe(0.08)
  })
  it('the drawing uses it, and a rainy sky has no stars', async () => {
    const { readFileSync } = await import('node:fs')
    expect(readFileSync('src/components/LiveSky.tsx', 'utf8')).toMatch(/className="lsky__star" style=\{\{ opacity: starOpacity\(s\.r\) \}\}/)
    const { liveSkyOf } = await import('../src/core/liveSky.ts')
    expect(liveSkyOf({ sunDeg: -20, code: 61, cover: { low: 10, mid: 10, high: 10 }, word: null, moon: null } as never).stars).toBe(0)
  })
})

