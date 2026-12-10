import { describe, expect, it } from 'vitest'
import { feelsLike, heatIndexF, windChillF } from '../src/core/feelsLike.ts'
import { feelsNow, tempNow } from '../src/core/tempNow.ts'

/*
 * SIMPLE-8b, 1.7: FEELS LIKE BY THE NWS'S RULES. 9 Dec at 12:09 PM in Virginia
 * Beach the page said 46° at 51° air with a 5 kt wind (Open-Meteo's apparent
 * temperature moved by the station's miss); Apple said 52°, and the NWS says
 * 51°: no wind chill above 50 °F.
 */
const fToC = (f: number) => ((f - 32) * 5) / 9
const cToF = (c: number) => (c * 9) / 5 + 32
const KT = 0.514444
const MPH = 0.44704

describe('feels like, NWS', () => {
  it('51 °F air with 5 kt: the air itself, 51° (no wind chill above 50 °F)', () => {
    const f = feelsLike(fToC(51), 5 * KT, 70)!
    expect(f.by).toBe('air')
    expect(Math.round(cToF(f.c))).toBe(51)
  })
  it('the old rule for the same air (an illustration, not the 9 Dec forecast\'s own numbers): a forecast apparent temperature 5° under its air, moved to the station\'s 51°, said 46°', () => {
    const old = feelsNow(fToC(44.6), fToC(49.6), tempNow([{ id: 'KNTU', name: 'Oceana', km: 6, latest: { at: new Date('2026-12-09T16:56:00Z'), tempC: fToC(51) }, past: [] }], fToC(49.6), new Date('2026-12-09T17:09:00Z')))!
    expect(Math.round(cToF(old))).toBe(46)
  })
  it('40 °F with 10 mph: the NWS chart\'s 34°', () => {
    expect(Math.round(windChillF(40, 10)!)).toBe(34)
    const f = feelsLike(fToC(40), 10 * MPH, 50)!
    expect(f.by).toBe('wind chill')
    expect(Math.round(cToF(f.c))).toBe(34)
  })
  it('more NWS chart values: 30 °F at 15 mph is 19°, 0 °F at 20 mph is −22°', () => {
    expect(Math.round(windChillF(30, 15)!)).toBe(19)
    expect(Math.round(windChillF(0, 20)!)).toBe(-22)
  })
  it('wind chill only at or below 50 °F and with 3 mph or more', () => {
    expect(windChillF(50.5, 20)).toBeNull()
    expect(windChillF(40, 2.9)).toBeNull()
    expect(feelsLike(fToC(40), 2 * MPH, 50)?.by).toBe('air')
    expect(feelsLike(fToC(40), null, 50)?.by).toBe('air')
  })
  it('90 °F at 60% humidity: the NWS chart\'s 100°', () => {
    expect(Math.round(heatIndexF(90, 60)!)).toBe(100)
    const f = feelsLike(fToC(90), 3, 60)!
    expect(f.by).toBe('heat index')
    expect(Math.round(cToF(f.c))).toBe(100)
  })
  it('more chart values, with the NWS adjustments: 100 °F at 40% is 109°; 86 °F at 90% is 105° and 84 °F at 90% is 98° (the damp one added); 100 °F at 10% is 94° (the dry one taken off the regression\'s 94.75)', () => {
    expect(Math.round(heatIndexF(100, 40)!)).toBe(109)
    expect(Math.round(heatIndexF(86, 90)!)).toBe(105)
    expect(Math.round(heatIndexF(84, 90)!)).toBe(98)
    expect(Math.round(heatIndexF(100, 10)!)).toBe(94)
  })
  it('80 °F and dry: the NWS\'s simple formula, which may say a little under the air (79.6°)', () => {
    expect(heatIndexF(80, 40)).toBeCloseTo(79.58, 2)
  })
  it('heat index only at 80 °F and above; no humidity known, the air', () => {
    expect(heatIndexF(79.9, 90)).toBeNull()
    expect(feelsLike(fToC(75), 1, 90)?.by).toBe('air')
    expect(feelsLike(fToC(90), 1, null)?.by).toBe('air')
  })
  it('no air, nothing', () => {
    expect(feelsLike(null, 5, 50)).toBeNull()
  })
})
