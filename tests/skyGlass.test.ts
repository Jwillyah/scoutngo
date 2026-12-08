import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CARD_TINT, contrast, hexRgb, lightestPixel, MIN_CONTRAST, over, precipOfCode, SKY_GLASS_STATES, SKY_PALETTE, skyGlassScene, worstContrast, type SkyGlassIn } from '../src/core/skyGlass.ts'
import { STAR_OPACITY_MAX } from '../src/core/liveSky.ts'

/*
 * THE SKY ENGINE (Batch SIMPLE-7, Section 1, W1): the six states the batch
 * names keep every word at 4.5:1, on the sky and on a glass card, computed
 * from the lightest pixel each scene can draw; and the layers follow the
 * rules (stars only on a clear dry night, precip only while falling, fog
 * only when seen, the golden hour warm).
 */
const STATES = Object.keys(SKY_GLASS_STATES) as (keyof typeof SKY_GLASS_STATES)[]

describe('the six states keep the words readable (computed contrast)', () => {
  it('there are six, the ones the batch names', () => {
    expect(STATES).toEqual(['clear-day', 'overcast', 'rain', 'golden', 'clear-night', 'fog'])
  })
  for (const k of STATES) {
    it(`${k}: white and second-line type at ≥ 4.5:1 on the sky and on a card`, () => {
      const s = skyGlassScene(SKY_GLASS_STATES[k])
      const w = worstContrast(s)
      expect(w.sky).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(w.card).toBeGreaterThanOrEqual(MIN_CONTRAST)
    })
  }
  it('the check can fail: with no scrim, a clear day sky under a cloud is under 4.5:1', () => {
    const s = skyGlassScene(SKY_GLASS_STATES['clear-day'])
    expect(worstContrast({ ...s, scrim: 0 }).sky).toBeLessThan(MIN_CONTRAST)
  })
  it('the lightest pixel is lighter than every bare stop (it is the worst case, not a stop)', () => {
    const s = skyGlassScene(SKY_GLASS_STATES['clear-day'])
    const white = [255, 255, 255]
    for (const st of s.stops) expect(contrast(white, lightestPixel(s))).toBeLessThanOrEqual(contrast(white, hexRgb(st)))
  })
  it('holds over a sweep of the sun, the cover and the weather, not only the six', () => {
    let n = 0
    for (const alt of [-40, -12, -5, -1, 3, 7, 15, 40, 70])
      for (const cover of [0, 30, 60, 100])
        for (const code of [0, 3, 45, 53, 63, 73, 95]) {
          const s = skyGlassScene({ sun: { alt, az: 200 }, moon: { alt: 40, az: 150, fraction: 1 }, code, cover, fallingNow: null, fogSeen: code === 45, wind: { fromDeg: 200, mps: 8 } })
          const w = worstContrast(s)
          expect(Math.min(w.sky, w.card), `${alt}° ${cover}% code ${code}`).toBeGreaterThanOrEqual(MIN_CONTRAST)
          n += 1
        }
    expect(n).toBe(252)
  })
  it('the card is look D glass: rgb(20 24 60) at 0.28 (scripts/audit-style.mjs)', () => {
    expect(CARD_TINT).toEqual({ rgb: [20, 24, 60], alpha: 0.28 })
    expect(over([255, 255, 255], [0, 0, 0], 0.5).map(Math.round)).toEqual([128, 128, 128])
  })
})

describe('the layers follow the conditions', () => {
  const base: SkyGlassIn = { sun: { alt: 40, az: 180 }, moon: null, code: 0, cover: 0, fallingNow: null, fogSeen: false, wind: { fromDeg: 225, mps: 5 } }
  it('the band is the sun’s: night, blue hour, golden, day', () => {
    expect(skyGlassScene({ ...base, sun: { alt: -20, az: 0 } }).band).toBe('night')
    expect(skyGlassScene({ ...base, sun: { alt: -4.5, az: 0 } }).band).toBe('blue')
    expect(skyGlassScene({ ...base, sun: { alt: 2, az: 0 } }).band).toBe('golden')
    expect(skyGlassScene(base).band).toBe('day')
  })
  it('golden hour stays warm under cloud: toned down, never replaced by grey (S2.9)', () => {
    const g = skyGlassScene({ ...base, sun: { alt: 2, az: 240 }, code: 2, cover: 80 })
    const [r, , b] = hexRgb(g.stops[2])
    expect(r).toBeGreaterThan(b + 40)
  })
  it('stars only on a clear night, faint, never with rain, snow or fog (D1.4)', () => {
    const night = { ...base, sun: { alt: -30, az: 0 } }
    const clear = skyGlassScene(night)
    expect(clear.stars.count).toBeGreaterThan(0)
    expect(clear.stars.maxOpacity).toBeLessThanOrEqual(STAR_OPACITY_MAX)
    expect(skyGlassScene({ ...night, code: 61 }).stars.count).toBe(0)
    expect(skyGlassScene({ ...night, code: 73 }).stars.count).toBe(0)
    expect(skyGlassScene({ ...night, code: 45, fogSeen: true }).stars.count).toBe(0)
    expect(skyGlassScene({ ...night, cover: 90, code: 3 }).stars.count).toBe(0)
    expect(skyGlassScene(base).stars.count).toBe(0)
  })
  it('rain, drizzle or snow only while it is falling now', () => {
    expect(skyGlassScene({ ...base, code: 63, cover: 100 }).precip?.kind).toBe('rain')
    expect(skyGlassScene({ ...base, code: 53, cover: 100 }).precip?.kind).toBe('drizzle')
    expect(skyGlassScene({ ...base, code: 73, cover: 100 }).precip?.kind).toBe('snow')
    expect(skyGlassScene({ ...base, code: 63, cover: 100, fallingNow: false }).precip).toBeNull()
    expect(skyGlassScene({ ...base, code: 3, cover: 100 }).precip).toBeNull()
    expect(precipOfCode(45)).toBeNull()
  })
  it('a fog veil only when fog is seen (G8), never from the code alone', () => {
    expect(skyGlassScene({ ...base, code: 45, cover: 100 }).fog).toBeNull()
    expect(skyGlassScene({ ...base, code: 45, cover: 100, fogSeen: true }).fog).not.toBeNull()
  })
  it('the clouds follow the cover and drift where the wind blows to', () => {
    expect(skyGlassScene(base).clouds.count).toBe(0)
    expect(skyGlassScene({ ...base, cover: 50 }).clouds.count).toBeLessThan(skyGlassScene({ ...base, cover: 100 }).clouds.count)
    /* The frame faces south, as the glow's: from the E (to the W) drifts right; from the W (to the E) drifts left. */
    expect(skyGlassScene({ ...base, cover: 50, wind: { fromDeg: 90, mps: 5 } }).drift.dx).toBeGreaterThan(0)
    expect(skyGlassScene({ ...base, cover: 50, wind: { fromDeg: 270, mps: 5 } }).drift.dx).toBeLessThan(0)
    expect(Math.abs(skyGlassScene({ ...base, cover: 50, wind: { fromDeg: 90, mps: 12 } }).drift.dx)).toBeGreaterThan(Math.abs(skyGlassScene({ ...base, cover: 50, wind: { fromDeg: 90, mps: 3 } }).drift.dx))
    expect(skyGlassScene({ ...base, cover: 50 }).moving).toBe(true)
    expect(skyGlassScene(base).moving).toBe(false)
  })
  it('the sun’s glow sits on its real side: west of south on the right, east on the left', () => {
    expect(skyGlassScene({ ...base, sun: { alt: 5, az: 240 } }).glow?.x).toBeGreaterThan(0.5)
    expect(skyGlassScene({ ...base, sun: { alt: 5, az: 120 } }).glow?.x).toBeLessThan(0.5)
    expect(skyGlassScene({ ...base, sun: { alt: -30, az: 0 } }).glow).toBeNull()
  })
})

describe('every colour is a token', () => {
  it('each palette hex is declared in src/styles/tokens.css', () => {
    const tokens = readFileSync('src/styles/tokens.css', 'utf8').toLowerCase()
    const hexes = Object.values(SKY_PALETTE).flatMap((v) => (typeof v === 'string' ? [v] : [...v]))
    expect(hexes.length).toBe(25)
    for (const h of hexes) expect(tokens.includes(`: ${h};`) || tokens.includes(`: ${h}; `), h).toBe(true)
  })
})
