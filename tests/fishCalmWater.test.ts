import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CALM_GUST_KT, calmWaterHour, FISH_WINDOW_MAX_H, fishWindow } from '../src/core/calmWater.ts'
import { bestRun } from '../src/core/homeDay.ts'

/*
 * FISH (Batch SIMPLE-4, Section 4.4). The field case: 22 Nov 2026 at Atlantic
 * Park, the archived forecast (tests/data/wx-2026-11-21-24-vb/open-meteo-beach.json).
 * 18:00-22:00Z the mean wind was 7-10 kt and the gusts 15-20 kt; the old rule
 * (the mean under 10 kt) called it calm water.
 */
const KT = 0.514444
const wx = JSON.parse(readFileSync(new URL('./data/wx-2026-11-21-24-vb/open-meteo-beach.json', import.meta.url), 'utf8')) as {
  payload: { hourly: { time: string[]; wind_speed_10m: number[]; wind_gusts_10m: number[] } }
}
const h = wx.payload.hourly
const hours = h.time
  .map((t, i) => ({ at: new Date(`${t}:00Z`), value: { mps: h.wind_speed_10m[i], gustMps: h.wind_gusts_10m[i] } }))
  .filter((x) => x.at.getTime() >= Date.parse('2026-11-22T18:00:00Z') && x.at.getTime() <= Date.parse('2026-11-22T22:00:00Z'))

describe('never "calm water" in 15 kt gusts', () => {
  it('the fixture is the case: every hour under 10 kt mean, gusts 15 kt or more', () => {
    expect(hours.length).toBe(5)
    for (const x of hours) {
      expect(x.value.mps / KT).toBeLessThan(10.01)
      expect(x.value.gustMps / KT).toBeGreaterThanOrEqual(CALM_GUST_KT)
    }
  })
  it('the old rule found a calm run there; the new one finds none', () => {
    expect(bestRun(hours, (v) => v.mps / KT < 10, 3)).not.toBeNull()
    expect(bestRun(hours, calmWaterHour, 3)).toBeNull()
  })
  it('light wind with light gusts is calm; an unknown mean is not', () => {
    expect(calmWaterHour({ mps: 3, gustMps: 5 })).toBe(true)
    expect(calmWaterHour({ mps: 3, gustMps: null })).toBe(true)
    expect(calmWaterHour({ mps: null, gustMps: 2 })).toBe(false)
  })
})

describe('no all-day windows', () => {
  const run = { from: new Date('2026-11-25T12:00:00Z'), to: new Date('2026-11-26T02:00:00Z') }
  it(`a 14 h calm run is cut to ${FISH_WINDOW_MAX_H} h round the tide's turn inside it`, () => {
    const w = fishWindow(run, new Date('2026-11-25T18:10:00Z'))
    expect((w.to.getTime() - w.from.getTime()) / 3_600_000).toBe(FISH_WINDOW_MAX_H)
    expect(w.from.getTime()).toBeLessThanOrEqual(Date.parse('2026-11-25T18:10:00Z'))
    expect(w.to.getTime()).toBeGreaterThanOrEqual(Date.parse('2026-11-25T18:10:00Z'))
  })
  it('a turn outside the run: its first hours; a turn at the edge stays inside the run', () => {
    expect(fishWindow(run, null)).toEqual({ from: run.from, to: new Date('2026-11-25T15:00:00Z') })
    const late = fishWindow(run, new Date('2026-11-26T01:50:00Z'))
    expect(late.to.getTime()).toBe(run.to.getTime())
  })
  it('a short run is left as it is', () => {
    const short = { from: new Date('2026-11-25T12:00:00Z'), to: new Date('2026-11-25T15:00:00Z') }
    expect(fishWindow(short, null)).toEqual(short)
  })
})
