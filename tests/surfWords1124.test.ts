import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { windSide } from '../src/core/coastFacing.ts'
import { CALM_GLASSY_WORDS, HARD_CHOP_KT, HARD_OFFSHORE_KT, surfCall, surfChop, surfQuality } from '../src/core/surfCall.ts'

/*
 * SURF WORDS (Batch SIMPLE-4, Section 4.2). 24 Nov 2026 at Virginia Beach the
 * pill said Fair, "Rideable", in a wind that blew the water out. The field
 * case is the archived forecast for Atlantic Park that afternoon: N to NNE
 * 13-14 kt, cross-shore on a beach facing 100°.
 */
const FACING = 100
const KT = 0.514444
const wx = JSON.parse(readFileSync(new URL('./data/wx-2026-11-21-24-vb/open-meteo-beach.json', import.meta.url), 'utf8')) as {
  payload: { hourly: { time: string[]; wind_speed_10m: number[]; wind_direction_10m: number[] } }
}
const h = wx.payload.hourly
const at = (iso: string) => {
  const i = h.time.indexOf(iso)
  return { kt: h.wind_speed_10m[i] / KT, from: h.wind_direction_10m[i] }
}

describe('24 Nov, 13:00Z, Atlantic Park: N 14 kt cross-shore', () => {
  const w = at('2026-11-24T13:00')
  const side = windSide(w.from, FACING)
  it('the fixture is the case: 14 kt or more, cross-shore, the chop rule fires', () => {
    expect(w.kt).toBeGreaterThanOrEqual(HARD_CHOP_KT)
    expect(side).toBe('cross-shore')
    expect(surfChop(w.kt, side)).toBe(true)
  })
  it.each([1.3, 2.5, 3.2, 5])('at %s ft the pill is "Poor · choppy", never Fair', (ft) => {
    const c = surfCall({ centerFt: ft, shape: 'Bumpy', side, chop: true, periodS: 7, windKt: w.kt }, 0)!
    expect(c.quality).toBe('Poor · choppy')
    expect(c.quality).not.toMatch(/Fair/)
  })
  it('under 14 kt the chop rule keeps its own words for a size worth riding', () => {
    expect(surfQuality(3, true, 'Bumpy', 7, { kt: 12, side: 'cross-shore' })).toBe('Fair · textured')
  })
})

describe('hard offshore knocks the quality one step (27 Nov)', () => {
  it('20 kt offshore: Fair becomes Poor-Fair; 19 kt does not', () => {
    expect(surfQuality(2.5, false, 'Clean', 10, { kt: HARD_OFFSHORE_KT, side: 'offshore' })).toBe('Poor-Fair')
    expect(surfQuality(2.5, false, 'Clean', 10, { kt: 19, side: 'offshore' })).toBe('Fair')
  })
  it('only offshore: 20 kt cross-offshore is the shape rule\'s, not this one', () => {
    expect(surfQuality(2.5, false, 'Clean', 10, { kt: 20, side: 'cross-offshore' })).toBe('Fair')
  })
  it('through the call', () => {
    expect(surfCall({ centerFt: 5, shape: 'Clean', side: 'offshore', chop: false, periodS: 10, windKt: 22 }, 0)!.quality).toBe('Fair')
  })
})

describe('under 5 kt the water is "Calm · glassy"', () => {
  it('4.9 kt: calm, whatever the side; 5 kt: not', () => {
    expect(surfCall({ centerFt: 2.5, shape: 'Clean', side: 'onshore', chop: false, periodS: 10, windKt: 4.9 }, 0)!.wind).toBe(CALM_GLASSY_WORDS)
    expect(surfCall({ centerFt: 2.5, shape: 'Clean', side: 'onshore', chop: false, periodS: 10, windKt: 5 }, 0)!.wind).not.toBe(CALM_GLASSY_WORDS)
  })
  it('size and quality stay apart: the number is the size, the pill is the quality', () => {
    const c = surfCall({ centerFt: 2.5, shape: 'Clean', side: 'offshore', chop: false, periodS: 10, windKt: 3 }, 0)!
    expect(c.words).toBe('2–3 ft')
    expect(c.quality).toBe('Fair')
  })
})
