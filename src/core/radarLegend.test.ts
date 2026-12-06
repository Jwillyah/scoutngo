import { describe, expect, it } from 'vitest'
import { radarLegendTicks, rainChanceWords, rainRateMmH } from './radarLegend.ts'
import { LIGHT_DBZ, LIGHT_MMH, MODERATE_DBZ, MODERATE_MMH } from './rainNow.ts'

describe('the radar legend (B3.5)', () => {
  it('Marshall-Palmer, agreeing with the rain bands rainNow.ts uses', () => {
    /* rainNow.ts rounds its band edges to whole dBZ: 30 for 2.5 mm/h (2.7), 38 for 7.6 (8.6). */
    expect(Math.abs(rainRateMmH(LIGHT_DBZ) - LIGHT_MMH)).toBeLessThan(0.3)
    expect(Math.abs(rainRateMmH(MODERATE_DBZ) - MODERATE_MMH)).toBeLessThan(1.1)
    expect(rainRateMmH(40)).toBeCloseTo(11.5, 1)
  })
  it('ticks in mm/h, light to extreme, along the bar', () => {
    const l = radarLegendTicks(false)
    expect(l.unit).toBe('mm/h')
    expect(l.ticks.map((t) => t.text)).toEqual(['0.6', '2.7', '12', '49', '205'])
    expect(l.ticks[0].x).toBe(0)
    expect(l.ticks.at(-1)?.x).toBe(1)
  })
  it('in in/h for a phone in US units', () => {
    const l = radarLegendTicks(true)
    expect(l.unit).toBe('in/h')
    expect(l.ticks.map((t) => t.text)).toEqual(['0.03', '0.1', '0.5', '1.9', '8.1'])
  })
})

describe('the forecast chance beside the radar (SIMPLE-4 leftover: "Rain up to 0%")', () => {
  it('says whose number it is', () => {
    expect(rainChanceWords(0)).toBe('Forecast chance here: 0%')
    expect(rainChanceWords(40)).toBe('Forecast chance here: 40%')
    expect(rainChanceWords(null)).toBe('Forecast chance here: —')
  })
  it('never reads as the radar', () => {
    for (const v of [0, 10, 90, null]) expect(rainChanceWords(v)).not.toMatch(/^Rain up to/)
  })
})
