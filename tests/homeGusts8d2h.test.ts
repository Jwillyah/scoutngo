import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { chartSpan } from '../src/core/windCharts.ts'
import { hourRows } from '../src/core/windPage.ts'
import { gustWords, oneWindPage, windAt } from '../src/lib/windNow.ts'
import { BRIEF_WIND_NAMES, hourlyAt, parseHourly, type Hourly } from '../src/lib/tideSheetData.ts'

/*
 * SIMPLE-8d-2h, 3: the Home's gusts are the current hour's, the same selector
 * as the Wind page's hourly row (windAt, station-leaned), never a peak. On 23
 * Dec State A said "gusts 37 kt" (the forecast alone, before the station was
 * in, src/components/TileHome.tsx stationIn) and State B "gusts 22 kt".
 */
const KT = 1.943844
const fix = (f: string): unknown => JSON.parse(readFileSync(`tests/data/wind-2026-12-09-vb/${f}`, 'utf8'))
const WX: Hourly = parseHourly(fix('wind.json'), BRIEF_WIND_NAMES) as Hourly
const NOW = new Date('2026-12-09T13:32:00Z')
const kt = (mps: number | null | undefined) => (mps == null ? null : Math.round(mps * KT))

describe('the Home gusts figure is the Wind page\'s now row', () => {
  const span = chartSpan(NOW)
  const STATION = { at: new Date(NOW.getTime() - 20 * 60_000), mps: 12 / KT, fromDeg: 200, gustMps: 22 / KT }
  it('with and without the station: the home\'s words, the page\'s shared wind and its first row say one gust', () => {
    for (const obs of [null, STATION]) {
      const home = windAt(WX, NOW, obs, NOW)
      const { picked, shared } = oneWindPage(WX, null, null, span, obs, NOW)
      expect(kt(home?.gustMps), `obs ${obs === null ? 'none' : 'in'}`).toBe(kt(shared?.gustMps))
      expect(kt(hourRows(picked.hours, span, NOW, shared)[0]?.gustMps)).toBe(kt(home?.gustMps))
      expect(gustWords(home, 'kt')).toBe(`gusts ${kt(shared?.gustMps)} kt`)
    }
    /* The station's 22 kt leans the hour toward it: nearer 22 than the forecast alone. */
    const leaned = kt(windAt(WX, NOW, STATION, NOW)?.gustMps) as number
    const alone = kt(windAt(WX, NOW, null, NOW)?.gustMps) as number
    expect(Math.abs(leaned - 22)).toBeLessThan(Math.abs(alone - 22))
  })
  it('the figure is this hour\'s, not the day\'s peak', () => {
    const later = Array.from({ length: 12 }, (_, k) => hourlyAt(WX, 'wind_gusts_10m', new Date(NOW.getTime() + k * 3_600_000))).filter((v): v is number => v !== null)
    const peak = Math.max(...later)
    const home = windAt(WX, NOW, null, NOW)?.gustMps ?? null
    expect(home).not.toBeNull()
    if (kt(peak) !== kt(home)) expect(gustWords(windAt(WX, NOW, null, NOW), 'kt')).not.toBe(`gusts ${kt(peak)} kt`)
    /* The words never call a figure a peak: no "to", no "tonight" unless it is one (none on the home). */
    expect(gustWords(windAt(WX, NOW, null, NOW), 'kt')).toMatch(/^gusts \d+ kt$/)
  })
})
