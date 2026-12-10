import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { curveFromExtremes, levelAt, type TideExtreme } from '../src/core/tide.ts'
import { dayMoment, daytimeTurns, daylightLows, goodWindows, GOOD_WINDOWS_MAX, lightWords, sunEventsIn, sunsetOn, turnsAhead, dayWindow, REFLECT_MIN } from '../src/core/tideDay.ts'
import { MOUTH_READS_KM, tideStationOrder } from '../src/core/tideWater.ts'
import { formatShortSpan, formatShortClock } from '../src/core/timezone.ts'
import { tideHeight } from '../src/core/tideWindow.ts'
import { parseStations } from '../src/lib/noaa.ts'
import { joinDays } from '../src/lib/useTideWeek.ts'

/*
 * SIMPLE-8, 4.10 and 4.11: the Tide page C's words, worked out in code.
 * The tide is NOAA's own prediction for Cape Henry (8638999) on Wed 9 Dec
 * 2026, as the page read it at 8:19 AM (board tide_C2.png): L 1:26a 0.17,
 * H 7:51a 3.55, L 2:22p 0.18, H 8:08p 2.59, then L 2:00a 0.2 on the 10th.
 */
const NY = 'America/New_York'
const VB = { lat: 36.85, lon: -75.98 }
const est = (d: number, h: number, m: number) => new Date(Date.UTC(2026, 11, d, h + 5, m))
const T: TideExtreme[] = [
  { at: est(9, 1, 26), feet: 0.17, kind: 'low' },
  { at: est(9, 7, 51), feet: 3.55, kind: 'high' },
  { at: est(9, 14, 22), feet: 0.18, kind: 'low' },
  { at: est(9, 20, 8), feet: 2.59, kind: 'high' },
  { at: est(10, 2, 0), feet: 0.2, kind: 'low' },
  { at: est(10, 8, 45), feet: 3.4, kind: 'high' },
  { at: est(10, 14, 59), feet: 0.2, kind: 'low' },
  { at: est(10, 21, 0), feet: 2.6, kind: 'high' },
]
const CURVE = curveFromExtremes(T)
const NOW = est(9, 8, 19)
const SURF = [{ from: est(9, 7, 0), to: est(9, 12, 0) }]
const height = (f: number | null) => tideHeight(f, 'ft')
const windows = (over: Partial<Parameters<typeof goodWindows>[0]> = {}) =>
  goodWindows({ date: '2026-12-09', now: NOW, extremes: T, levelAt: (t) => levelAt(CURVE, t), surf: SURF, lat: VB.lat, lon: VB.lon, timeZone: NY, height, ...over })

describe('the light a turn comes in', () => {
  it('the 2:22 PM low is in full light; 7 AM is before sunrise twilight; midnight is dark', () => {
    expect(lightWords(est(9, 14, 22), VB.lat, VB.lon)).toBe('in full light')
    expect(lightWords(est(9, 6, 50), VB.lat, VB.lon)).toBe('in twilight')
    expect(lightWords(est(9, 0, 0), VB.lat, VB.lon)).toBe('in the dark')
  })
  it('half an hour before sunset is golden hour; sunset that day is 4:4x PM', () => {
    const set = sunsetOn('2026-12-09', VB.lat, VB.lon, NY)
    expect(set).not.toBeNull()
    expect(formatShortClock(set as Date, NY)).toMatch(/^4:4\dp$/)
    expect(lightWords(new Date((set as Date).getTime() - 20 * 60_000), VB.lat, VB.lon)).toBe('in golden hour')
  })
})

describe('Good windows today (4.10)', () => {
  it('8:19 AM: the surf window, the reflections around the 2:22 PM low, and sunset with the tide then, in time order', () => {
    const w = windows()
    expect(w.map((x) => x.kind)).toEqual(['surf', 'reflections', 'sunset'])
    expect(w.map((x) => x.icon)).toEqual(['wave', 'aperture', 'sunset'])
    expect(formatShortSpan(w[0].from, w[0].to, NY)).toBe('7a–12p')
    expect(w[0].line).toBe('Clean, tide falling')
    expect(formatShortSpan(w[1].from, w[1].to, NY)).toBe('1:37–3:07p')
    expect(w[1].to.getTime() - w[1].from.getTime()).toBe(2 * REFLECT_MIN * 60_000)
    expect(w[1].line).toMatch(/^Wet sand, sun low in the S(W)?$/)
    expect(w[2].title).toBe('Sunset')
    expect(w[2].line).toMatch(/^Tide rising, \d\.\d ft$/)
  })
  it('a row that does not apply is left out: no surf beach, no surf row', () => {
    expect(windows({ surf: [] }).map((x) => x.kind)).toEqual(['reflections', 'sunset'])
  })
  it('a window that is over is left out: after sunset nothing is left today, and the card is empty', () => {
    expect(windows({ now: est(9, 17, 30) })).toEqual([])
  })
  it('never more than three rows', () => {
    expect(windows().length).toBeLessThanOrEqual(GOOD_WINDOWS_MAX)
  })
  it('a low in the dark gives no reflections row', () => {
    const night: TideExtreme[] = [
      { at: est(9, 3, 0), feet: 0.1, kind: 'low' },
      { at: est(9, 9, 10), feet: 3.5, kind: 'high' },
      { at: est(9, 21, 30), feet: 3.1, kind: 'high' },
      { at: est(9, 15, 20), feet: 3.0, kind: 'high' },
    ]
    expect(windows({ extremes: night, surf: [] }).some((x) => x.kind === 'reflections')).toBe(false)
  })
  it('never says safe or clear', () => {
    expect(JSON.stringify(windows())).not.toMatch(/\b(safe|clear)\b/i)
  })
})

describe('the high/low list: the next three from now, across midnight', () => {
  it('at 8:19 AM: low 2:22 PM, high 8:08 PM, low 2:00 AM', () => {
    expect(turnsAhead(T, NOW, 3).map((e) => `${e.kind} ${formatShortClock(e.at, NY)}`)).toEqual(['low 2:22p', 'high 8:08p', 'low 2:00a'])
  })
  it('a turn in two tables is listed once', () => {
    expect(turnsAhead([...T, ...T], NOW, 3)).toHaveLength(3)
  })
})

describe('a day on the 7-day page', () => {
  it('the corner: the first two turns in daylight', () => {
    expect(daytimeTurns(T, '2026-12-09', NY, VB.lat, VB.lon).map((e) => formatShortClock(e.at, NY))).toEqual(['7:51a', '2:22p'])
  })
  it('the gold dots: the lows in daylight only (not the 1:26 AM one)', () => {
    expect(daylightLows(T, '2026-12-09', NY, VB.lat, VB.lon).map((e) => formatShortClock(e.at, NY))).toEqual(['2:22p'])
  })
  it('a mirror morning is the day’s moment: "Calm low 5:45a, pre-dawn"', () => {
    const m = dayMoment({ date: '2026-12-14', extremes: [{ at: est(14, 5, 45), feet: 0.3, kind: 'low' }], mirrorLow: est(14, 5, 45), lat: VB.lat, lon: VB.lon, timeZone: NY })
    expect(m).toMatchObject({ kind: 'mirror', icon: 'horizon', before: 'Calm low', after: ', pre-dawn' })
  })
  it('a low within 45 min of sunset: "Low at sunset"', () => {
    const m = dayMoment({ date: '2026-12-12', extremes: [{ at: est(12, 16, 40), feet: 0.3, kind: 'low' }, { at: est(12, 10, 9), feet: 3.2, kind: 'high' }], mirrorLow: null, lat: VB.lat, lon: VB.lon, timeZone: NY })
    expect(m).toMatchObject({ kind: 'low-at-sun', icon: 'sunset', before: 'Low at sunset' })
  })
  it('a daylight low in full light (3:36 PM on the board is still full light by the app’s bands: golden is the sun under 6°)', () => {
    const full = dayMoment({ date: '2026-12-10', extremes: T, mirrorLow: null, lat: VB.lat, lon: VB.lon, timeZone: NY })
    expect(full).toMatchObject({ kind: 'daylight-low', icon: 'aperture', before: 'Low', after: ' in full light' })
    expect(formatShortClock((full as { at: Date }).at, NY)).toBe('2:59p')
  })
  it('no low in daylight, a high in it: "High 10:59a · surf push"', () => {
    const m = dayMoment({ date: '2026-12-13', extremes: [{ at: est(13, 10, 59), feet: 3.1, kind: 'high' }, { at: est(13, 17, 50), feet: 0.4, kind: 'low' }, { at: est(13, 4, 40), feet: 0.4, kind: 'low' }], mirrorLow: null, lat: VB.lat, lon: VB.lon, timeZone: NY })
    expect(m).toMatchObject({ kind: 'high-push', icon: 'wave', before: 'High', after: ' · surf push' })
  })
  it('the day’s window is midnight to midnight, and its sun ticks are one sunrise and one sunset', () => {
    const w = dayWindow('2026-12-10', NY)
    expect(w?.from.toISOString()).toBe('2026-12-10T05:00:00.000Z')
    expect(sunEventsIn((w as { from: Date }).from, (w as { to: Date }).to, VB.lat, VB.lon, NY).map((s) => s.kind)).toEqual(['sunrise', 'sunset'])
  })
})

describe('the week from the one request: each day kept, joined once', () => {
  it('overlapping days give each turn and each sample once', () => {
    const day = { extremes: T.slice(0, 5), curve: CURVE.slice(0, 50), curveSource: 'derived' as const, provenance: { kind: 'live' as const } }
    const next = { ...day, extremes: T.slice(3), curve: CURVE.slice(30) }
    const w = joinDays([day, next, null])
    expect(w.extremes).toHaveLength(T.length)
    expect(w.curve).toHaveLength(CURVE.length)
    expect(w.days).toBe(2)
    expect(w.saved).toBe(false)
  })
})

describe('4.11: the Oceanfront’s station', () => {
  /* NOAA's list trimmed to Hampton Roads and Virginia Beach (tests/data/tide-stations-hampton-roads.json, 8 Dec). */
  const STATIONS = parseStations(JSON.parse(readFileSync('tests/data/tide-stations-hampton-roads.json', 'utf8')))
  it('North End (36.8985, -75.9873) reads Virginia Beach (8639168), not Cape Henry at the bay’s mouth, 3.9 km off', () => {
    const order = tideStationOrder({ lat: 36.8985, lon: -75.9873 }, STATIONS, 3)
    expect(order[0].station.id).toBe('8639168')
    expect(order.map((c) => c.station.id)).toContain('8638999')
  })
  it('the pier and 1st Street keep their own: Virginia Beach and the Rudee Inlet entrance', () => {
    expect(tideStationOrder({ lat: 36.8436, lon: -75.9713 }, STATIONS, 3)[0].station.id).toBe('8639168')
    expect(tideStationOrder({ lat: 36.8318, lon: -75.9678 }, STATIONS, 3)[0].station.id).toBe('8639208')
  })
  it(`a spot at the cape itself, within ${MOUTH_READS_KM} km, still reads Cape Henry`, () => {
    expect(tideStationOrder({ lat: 36.926, lon: -76.01 }, STATIONS, 3)[0].station.id).toBe('8638999')
  })
})

describe('the page’s stylesheet', () => {
  /* Read as a file: vitest resolves CSS imports to '' (scripts/audit-colors.mjs). */
  const css = readFileSync('src/styles/tide-day.css', 'utf8')
  it('colours only from tokens: no hex in it; the chip tint and the gold are tokens', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(css).toContain('var(--line-icon-chip)')
    expect(css).toContain('var(--tide-day-low)')
  })
})
