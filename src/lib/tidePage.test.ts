import { describe, expect, it } from 'vitest'
import { curveFromExtremes, type TideExtreme } from '../core/tide.ts'
import type { Hourly } from './tideSheetData.ts'
import type { TideInfo } from './useTide.ts'
import type { TideSheetData } from './useTideSheet.ts'
import { DEFAULT_UNITS } from './units.ts'
import { tidePageModel } from './tidePage.ts'

/* Page_Tide, as SIMPLE-5 addendum 3, D3 merged it: "Falling · 1.6 ft", "Low 0.8 ft at 5:48 PM · in 1 h 15 min". A fixture, not an observation. */
const NY = 'America/New_York'
const VB = { lat: 36.92, lon: -76.1 }
const LOW = Date.UTC(2026, 10, 19, 22, 48) // 5:48 PM EST
const EXTREMES: TideExtreme[] = [
  { at: new Date(LOW - 6.2 * 3_600_000), feet: 3.2, kind: 'high' },
  { at: new Date(LOW), feet: 0.8, kind: 'low' },
  { at: new Date(LOW + 6.2 * 3_600_000), feet: 3.4, kind: 'high' },
  { at: new Date(LOW + 12.4 * 3_600_000), feet: 0.9, kind: 'low' },
]
const TIDE = { status: 'ok', station: { id: '8639208', name: 'Lynnhaven', at: { lat: 36.9, lon: -76.1 }, state: 'VA' }, distanceKm: 2, distant: false, predictions: { extremes: EXTREMES, curve: curveFromExtremes(EXTREMES), curveSource: 'derived', provenance: { kind: 'live' } } } as Extract<TideInfo, { status: 'ok' }>
const NO_MONTH: TideSheetData = {
  facing: { value: null, savedAt: null, status: 'ready' },
  month: { value: null, savedAt: null, status: 'ready' },
  wind: { value: null, savedAt: null, status: 'ready' },
  marine: { value: null, savedAt: null, status: 'ready' },
  seaM: { value: null, savedAt: null, status: 'ready' },
  buoy: null,
  buoys: null,
  surf: false,
}
const NOW = new Date(LOW - 75 * 60_000) // 4:33 PM
const model = (data = NO_MONTH, now = NOW) => tidePageModel({ now, tide: TIDE, data, venue: VB, timeZone: NY, units: DEFAULT_UNITS })

describe('the Tide page, as the tap-in skeleton says it', () => {
  it('which way the water is going, and the next turn', () => {
    const m = model()
    expect(m.eyebrow).toBe('Now')
    expect(m.value).toMatch(/^Falling · \d+\.\d ft$/)
    expect(m.shared).toEqual({ key: 'tide', value: 'low 5:48 pm' })
  })
  it('the sub line: the next turn, its height, its time and how long until it', () => {
    expect(model().sub).toBe('Low 0.8 ft at 5:48 PM · in 1 h 15 min')
  })
  it('rising before a high', () => {
    const m = model(NO_MONTH, new Date(LOW + 3 * 3_600_000))
    expect(m.value).toMatch(/^Rising · /)
    expect(m.sub).toMatch(/^High 3\.4 ft at /)
  })
  it('the rows: next low, next high, range, mirror morning, station', () => {
    const r = model().rows
    expect(r.map((x) => x.label)).toEqual(['Next low', 'Next high', 'Range', 'Mirror morning', 'Station'])
    expect(r[1].detail).toBe('3.4 ft')
    expect(r[4]).toMatchObject({ value: 'Lynnhaven', detail: 'NOAA' })
  })
  it('the range is a dash when the day lacks a high and a low, and says neither spring nor neap without the station’s month', () => {
    const range = model().rows[2]
    expect(range.detail).toMatch(/^moon \d+%$/)
    expect(range.value).toMatch(/^(—|\d+\.\d ft)$/)
  })
  it('the mirror morning is a dash and "none forecast" when the wind forecast has none, never a made-up day', () => {
    expect(model().rows[3]).toMatchObject({ value: '—', detail: 'none forecast' })
  })
  it('a mirror morning, from the existing function: a low near sunrise and light wind', () => {
    /* The low at 7:43 AM on Wed 25 Nov (sunrise 6:56 AM there) with 1.5 m/s wind all month. */
    const low = new Date(Date.UTC(2026, 10, 25, 12, 43))
    const hours = Array.from({ length: 24 * 40 }, (_, i) => Date.UTC(2026, 10, 18) + i * 3_600_000)
    const wind: Hourly = { times: hours, values: { wind_speed_10m: hours.map(() => 1.5), wind_direction_10m: hours.map(() => 270) } }
    const data: TideSheetData = { ...NO_MONTH, month: { value: [{ at: low, feet: 0.2, kind: 'low' }], savedAt: null, status: 'ready' }, wind: { value: wind, savedAt: null, status: 'ready' } }
    const row = model(data).rows[3]
    expect(row.value).toBe('Wed Nov 25')
    /* SIMPLE-7b, item 4: the row reads "Wed Nov 25 · low 7:43 AM". */
    expect(row.detail).toBe('· low 7:43 AM')
  })
  it('every turn in the window is marked with its time and height', () => {
    expect(model().marks).toEqual([
      { at: new Date(LOW - 6.2 * 3_600_000), kind: 'high', label: '11:36a · 3.2 ft' },
      { at: new Date(LOW), kind: 'low', label: '5:48p · 0.8 ft' },
      { at: new Date(LOW + 6.2 * 3_600_000), kind: 'high', label: '12:00a · 3.4 ft' },
      { at: new Date(LOW + 12.4 * 3_600_000), kind: 'low', label: '6:12a · 0.9 ft' },
    ])
  })
  it('a finger on the curve says the height and the time under it', () => {
    expect(model().subAt(new Date(LOW))).toBe('0.8 ft at 5:48 PM')
  })
  it('never says safe, clear or legal', () => {
    const m = model()
    expect(JSON.stringify(m.rows) + m.sub + m.value).not.toMatch(/\b(safe|clear|legal)\b/i)
  })
})
