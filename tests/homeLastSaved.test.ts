import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { droneScale, droneTileWords } from '../src/core/droneTile.ts'
import { leadWords, rainMoment } from '../src/core/homeTiles.ts'
import { choosePart, clearHomeSnapshots, keepsLive, SAVED_MAX_MS } from '../src/lib/homeSnapshot.ts'

/*
 * Batch SIMPLE-7, S2.6, the home's tiles as the phone showed them on 7 Dec:
 * the Drone tile said "28 kt" over "28 kt at 400 ft" and its chart had no
 * scale; the rain card said "RAIN IN 6 M"; on cellular the Weather tile said
 * "The hours didn't load" and "— · H— L—", and the other tiles grey bars,
 * while this phone held the morning's numbers. The drawn checks are
 * src/components/homeLastSaved.test.tsx.
 */
const HOUR = 3_600_000
/* 2:30 PM EST, 7 Dec. */
const NOW = new Date('2026-12-07T19:30:00Z')

afterEach(() => clearHomeSnapshots())

describe('S2.6 the Drone tile says the speed once', () => {
  it('no drone: "28 kt" over "at 400 ft", never "28 kt" over "28 kt at 400 ft"', () => {
    expect(droneTileWords('28 kt', null, null, null)).toEqual({ value: '28 kt', line: 'at 400 ft' })
  })
  it('a drone with a limit: the word, then the speed once with the limit', () => {
    expect(droneTileWords('28 kt', 'Too windy', null, '20')).toEqual({ value: 'Too windy', line: '28 kt at 400 ft · limit 20' })
  })
  it('POLISH-3 6: exactly at the limit, as shown, is "at the limit", never "Too windy"; over it is', () => {
    expect(droneTileWords('23 kt', 'Too windy', null, '23')).toEqual({ value: 'Breezy', line: '23 kt at 400 ft · at the limit' })
    expect(droneTileWords('24 kt', 'Too windy', null, '23')).toEqual({ value: 'Too windy', line: '24 kt at 400 ft · limit 23' })
    /* Under the limit but past droneTag's 85% step: the line shows a speed under the limit, so not "Too windy". */
    expect(droneTileWords('21 kt', 'Too windy', null, '23')).toEqual({ value: 'Breezy', line: '21 kt at 400 ft · limit 23' })
    /* At the limit with an FAA blocker: the blocker leads, not "Too windy". */
    expect(droneTileWords('23 kt', 'Too windy', '0 ft zone', '23')).toEqual({ value: 'FAA approval', line: 'needed · 0 ft zone' })
  })
  it('a blocker leads; no forecast, no number', () => {
    expect(droneTileWords('28 kt', null, '0 ft zone', null)).toEqual({ value: 'FAA approval', line: 'needed · 0 ft zone' })
    expect(droneTileWords(null, null, null, '20')).toEqual({ value: null, line: null })
  })
  it('too windy and an FAA blocker: both shown, too windy leads (SIMPLE-8d-1d, 7)', () => {
    expect(droneTileWords('28 kt', 'Too windy', '0 ft zone', '20')).toEqual({ value: 'Too windy', line: 'FAA approval also needed' })
    /* Under the limit the blocker is the worst, and leads as before. */
    expect(droneTileWords('12 kt', 'Breezy', '0 ft zone', '20')).toEqual({ value: 'FAA approval', line: 'needed · 0 ft zone' })
  })
  it('the TileHome builds its line through droneTileWords (one place for the words)', () => {
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(src).toMatch(/droneTileWords\(dSpeed, dTag, blocker\?\.why \?\? null,/)
    expect(src).not.toMatch(/`\$\{dSpeed\} at 400 ft/)
  })
})

describe('S2.6 the Drone chart: a y-scale, the limit inside it, and none of it empty for a line that is not there', () => {
  it('the top is the next 5 above the most of the hours and the limit', () => {
    expect(droneScale([12, 28, 22], null, 'kt')).toEqual({ top: 30, label: '30 kt' })
    expect(droneScale([4, 6, null], null, 'kt')).toEqual({ top: 10, label: '10 kt' })
    expect(droneScale([4, 6], 20, 'mph')).toEqual({ top: 25, label: '25 mph' })
    expect(droneScale([25], 25, 'kt').top).toBe(30)
    expect(droneScale([null, null], null, 'kt').top).toBe(5)
  })
})

describe('S2.6 the rain card: "Rain in 6 min", said as written', () => {
  it('minutes are "min"', () => {
    expect(leadWords(6 * 60_000)).toBe('6 min')
    expect(rainMoment({ state: 'starting', startsAt: new Date(NOW.getTime() + 6 * 60_000), intensity: null }, NOW, 'America/New_York')?.eyebrow).toBe('Rain in 6 min')
  })
  it('the eyebrow is not set in capitals', () => {
    const css = readFileSync('src/styles/home-tiles.css', 'utf8')
    const rule = /\.hmoment__eyebrow \{[^}]*\}/.exec(css)?.[0] ?? ''
    expect(rule).toContain('font-weight')
    expect(rule).not.toMatch(/uppercase/)
  })
})

describe('S2.6 the last saved numbers, never a skeleton over them (S0: one line at the top says the rest)', () => {
  type W = { tempC: number | null; cond: string | null; hiC: number | null; loC: number | null; strip: { kind: 'hour'; at: number; dayBreak: boolean; icon: null; tC: number; rainPct: null; sun: null }[] | null; fog: null; rain: null; rainHours: null }
  const weather: W = { tempC: 12, cond: 'Partly cloudy', hiC: 14, loC: 6, strip: Array.from({ length: 30 }, (_, k) => ({ kind: 'hour' as const, at: Math.floor(NOW.getTime() / HOUR) * HOUR + (k - 8) * HOUR, dayBreak: false, icon: null, tC: 10, rainPct: null, sun: null })), fog: null, rain: null, rainHours: null }
  const empty: W = { tempC: null, cond: null, hiC: null, loC: null, strip: null, fog: null, rain: null, rainHours: null }
  const isEmpty = (d: W) => d.tempC === null && d.hiC === null && (d.strip == null || d.strip.length === 0)
  const sameDay = (_d: unknown, t: number, at: number) => new Date(t - 5 * HOUR).toISOString().slice(0, 10) === new Date(at - 5 * HOUR).toISOString().slice(0, 10)

  it('an answer with nothing in it does not cover the numbers held from this morning', () => {
    const held = { data: weather as W, at: NOW.getTime() - 8 * HOUR }
    const shown = choosePart<W>(empty, true, held, true, NOW.getTime(), sameDay, null, { empty: isEmpty, maxMs: 24 * HOUR })
    expect(shown?.data).toBe(weather)
    expect(shown?.at).toBe(held.at)
    /* A real answer replaces them. */
    const fresh = { ...weather, tempC: 13 }
    expect(choosePart<W>(fresh, true, held, true, NOW.getTime(), sameDay, null, { empty: isEmpty, maxMs: 24 * HOUR })?.data).toBe(fresh)
    /* Nothing held: the empty answer is shown as it is (a dash, said). */
    expect(choosePart<W>(empty, true, undefined, true, NOW.getTime(), sameDay, null, { empty: isEmpty, maxMs: 24 * HOUR })?.data).toBe(empty)
    /* Yesterday's are not today's high and low. */
    const yesterday = { data: weather as W, at: NOW.getTime() - 16 * HOUR }
    expect(choosePart<W>(empty, true, yesterday, true, NOW.getTime(), sameDay, null, { empty: isEmpty, maxMs: 24 * HOUR })?.data).toBe(empty)
  })

  it('an empty answer is never kept over them', () => {
    expect(keepsLive({ live: empty, settled: true, empty: isEmpty })).toBe(false)
    expect(keepsLive({ live: weather, settled: true, empty: isEmpty })).toBe(true)
    expect(keepsLive({ live: weather, settled: false, empty: isEmpty })).toBe(false)
  })

  it('the 6 h rule stays for parts without their own (the check can tell the two apart)', () => {
    expect(SAVED_MAX_MS).toBe(6 * HOUR)
    expect(choosePart(weather, false, { data: weather, at: NOW.getTime() - 8 * HOUR }, false, NOW.getTime())).toBeNull()
  })


  it('the TileHome gives weather, wind, drone and surf the last-saved rule', () => {
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    for (const k of ['weather', 'surf', 'wind', 'drone']) expect(src).toMatch(new RegExp(`\\b${k}: \\{ live: ${k}Part, [^\\n]*\\.\\.\\.lastSaved<\\w+>\\(`))
  })
})

/* SIMPLE-8d-2h, 1: one home, not two (the drawn checks: src/components/homeOneState.test.tsx). */
describe('one home: the station-reading parts wait for the station', () => {
  it('waiting: the held value stays until the station is in, the forecast-only answer is never kept; nothing held, it is drawn', () => {
    const held = { data: { tempC: 20 }, at: NOW.getTime() - 20 * 60_000 }
    const forecastOnly = { tempC: 18.3 }
    expect(choosePart(forecastOnly, true, held, false, NOW.getTime(), undefined, null, { waiting: true })?.data).toBe(held.data)
    expect(choosePart(forecastOnly, true, undefined, false, NOW.getTime(), undefined, null, { waiting: true })?.data).toBe(forecastOnly)
    expect(choosePart(forecastOnly, true, held, false, NOW.getTime(), undefined, null, { waiting: false })?.data).toBe(forecastOnly)
    expect(keepsLive({ live: forecastOnly, settled: true, waiting: true })).toBe(false)
    expect(keepsLive({ live: forecastOnly, settled: true, waiting: false })).toBe(true)
  })
  it('every part that reads the station is waiting until it answers (State A was the forecast alone)', () => {
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(src).toMatch(/const stationIn = !online \|\| stationObsAnswered\(venue\)/)
    for (const k of ['weather', 'surf', 'wind', 'fish', 'drone']) expect(src).toMatch(new RegExp(`\\b${k}: \\{ live: ${k}Part, settled: [^,]*, waiting: !stationIn,`))
  })
})
