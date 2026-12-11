import { describe, expect, it } from 'vitest'
import { forecastRangeWord } from '../src/core/buoyHeadline.ts'
import { cleanMoment } from '../src/core/homeTiles.ts'
import { buoyFaceFt, spotStats } from '../src/core/spotSkill.ts'
import { buoyCalled } from '../src/core/stationNames.ts'
import { POOR_FAIR_MIN_FT, surfCall, surfQuality } from '../src/core/surfCall.ts'
import { surfQualityStep } from '../src/core/surfWeekRows.ts'
import { goodWindows } from '../src/core/tideDay.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import type { RangeHour } from '../src/lib/surfPageData.ts'
import { buoyAgainst, summaryWords, windTileWords } from '../src/lib/surfGlass.ts'
import { daylightAt, surfRuns, surfWindow, WINDOW_MIN_STEP } from '../src/lib/surfTapIn.ts'
import { callOf, seaNow, surfNowFrom, type SurfDay } from '../src/lib/useSurfNow.ts'
import { loadSurfMorning } from './surfMorning.ts'

/*
 * SIMPLE-8b, 1.12: A FLAT DAY READ AS A FLAT DAY (fresh-install test, Thu 10
 * Dec 8:47-9:02 AM, Virginia Beach). Surfline: 1–2 ft knee to thigh, Very
 * poor; the cams near flat and glassy. Ours: "Poor–fair", a yellow "Clean now
 * · until 12 PM · 1–2 ft" card on the home, the Tide page's "clean surf
 * 8a–12p" band and "Surf" good window, "Calm · offshore" on the wind tile and
 * "Tuesday is the pick: 3–4 ft, Fair" beside "low confidence".
 *
 * No sea was kept on 10 Dec; the morning before (tests/data/surf-mornings/
 * 2026-12-09-0907-vb-north-end, Surfline Flat, ours 1–2 ft Poor–Fair at 13 s)
 * is the same kind of day and holds the rules here on real inputs.
 */
const TZ = 'America/New_York'
const NORTH_END = SURF_SPOTS.find((s) => s.id === 'vb-north-end')!
const MORNING = loadSurfMorning('tests/data/surf-mornings/2026-12-09-0907-vb-north-end')
const AT = new Date('2026-12-09T13:32:00Z')
const NONE = spotStats([], AT.getTime())
const read = surfNowFrom(MORNING.seaAt(NORTH_END, { at: AT }), NONE, AT, TZ)

describe('quality: under 2 ft the best is Poor', () => {
  it('10 Dec: 1–2 ft, 10 s, glassy, is Poor, not Poor–fair (Surfline Very poor)', () => {
    const c = surfCall({ centerFt: 1.5, shape: 'Clean', side: 'offshore', chop: false, periodS: 10, windKt: 3, drivingS: 10 }, 0)!
    expect(c.words).toBe('1–2 ft')
    expect(c.quality).toBe('Poor')
    expect(surfQualityStep(c.quality)).toBeLessThanOrEqual(2)
  })

  it('a long period does not lift a small sea: 1.9 ft at 13 s, clean offshore, is still Poor', () => {
    /* SIMPLE-8c, 6: under a foot it is Very poor (tests/surfDayParts.test.ts); from 1 ft to 2, Poor. */
    for (const ft of [1, 1.5, 1.62, 1.99]) for (const s of [8, 10, 13, 16]) expect(surfQuality(ft, false, 'Clean', s, { kt: 6, side: 'offshore' }, s)).toBe('Poor')
  })

  it('from 2 ft the old steps: Fair clean, Poor-Fair bumpy, Good from 4', () => {
    expect(POOR_FAIR_MIN_FT).toBe(2)
    expect(surfQuality(2, false, 'Clean', 10)).toBe('Fair')
    expect(surfQuality(2.5, false, 'Bumpy', 10)).toBe('Poor-Fair')
    expect(surfQuality(4.5, false, 'Clean', 12)).toBe('Good')
  })

  it('9 Dec North End (Surfline Flat): the header 1–2 ft at 13 s now reads Poor; it read Poor-Fair', () => {
    expect(read.now!.centerFt.toFixed(2)).toBe('1.62')
    expect(read.week[0].call!.words).toBe('1–2 ft')
    expect(read.week[0].call!.quality).toBe('Poor')
    expect(read.now!.quality).toBe('Poor')
  })
})

/* An hour of the one series, as much of it as the window reads. */
const hour = (iso: string, centerFt: number, clean = true): RangeHour => {
  const at = new Date(iso)
  const c = surfCall({ centerFt, shape: clean ? 'Clean' : 'Bumpy', side: 'offshore', chop: false, periodS: 10, windKt: 4, drivingS: 10 }, 0)!
  return { at, centerFt, clean, quality: c.quality } as RangeHour
}
const DAY = () => true

describe('no clean window on a flat day: the home card, the Tide band, its Surf window', () => {
  it('clean hours of 1–2 ft make no window; the same hours at 2–3 ft do', () => {
    const flat = ['2026-12-10T13:30:00Z', '2026-12-10T14:30:00Z', '2026-12-10T15:30:00Z'].map((t) => hour(t, 1.5))
    const fun = ['2026-12-10T13:30:00Z', '2026-12-10T14:30:00Z', '2026-12-10T15:30:00Z'].map((t) => hour(t, 2.5))
    expect(surfRuns(flat, DAY)).toEqual([])
    expect(surfRuns(fun, DAY)).toHaveLength(1)
    expect(surfQualityStep(fun[0].quality)).toBeGreaterThanOrEqual(WINDOW_MIN_STEP)
  })

  it('9 Dec North End: the old rule (clean, 1 ft or more, in daylight) found a window; now none, so no "Clean now" card', () => {
    const daylight = daylightAt(NORTH_END.at)
    expect(read.series.some((h) => h.clean && h.centerFt >= 1 && daylight(h.at))).toBe(true)
    const w = surfWindow(read.series, AT, daylight)
    expect(w).toBeNull()
    expect(cleanMoment(null, AT, TZ)).toBeNull()
  })

  it('the Tide page: no Surf good window when the runs are empty, one when they are not', () => {
    const base = { date: '2026-12-10', now: new Date('2026-12-10T13:00:00Z'), extremes: [], levelAt: () => null, lat: 36.85, lon: -75.97, timeZone: TZ, height: (f: number | null) => `${f} ft` }
    const flat = ['2026-12-10T13:30:00Z', '2026-12-10T14:30:00Z'].map((t) => hour(t, 1.5))
    const fun = ['2026-12-10T13:30:00Z', '2026-12-10T14:30:00Z'].map((t) => hour(t, 2.5))
    expect(goodWindows({ ...base, surf: surfRuns(flat, DAY) }).map((x) => x.kind)).not.toContain('surf')
    expect(goodWindows({ ...base, surf: surfRuns(fun, DAY) }).map((x) => x.kind)).toContain('surf')
  })

  it('a Fair window still makes the card', () => {
    const fun = ['2026-12-10T13:30:00Z', '2026-12-10T14:30:00Z'].map((t) => hour(t, 2.5))
    const w = surfRuns(fun, DAY)[0]
    expect(cleanMoment({ ...w, words: '8a–10a', size: '2–3 ft' }, new Date('2026-12-10T13:10:00Z'), TZ)?.eyebrow).toMatch(/^Clean now · until/)
  })
})

describe('the wind tile: calm claims no side', () => {
  /* SIMPLE-8c, 6: the speed said once, in the lead ("Calm · 3 kt W"; it was "Calm · light W" over "3 kt W"). */
  it('under 5 kt: "Calm · 3 kt W", no "offshore" after it', () => {
    const w = windTileWords(3, '3 kt W', 'offshore', null, 100, 270)
    expect(w.lead).toBe('Calm · 3 kt W')
    expect(w.side).toBeNull()
    expect(`${w.lead}${w.side === null ? '' : ` · ${w.side}`}`).not.toMatch(/offshore|onshore|cross/)
  })
  it('a calm with no direction is "Calm"; from 5 kt the side follows the speed as before', () => {
    expect(windTileWords(2, '2 kt', null, null, 100, null).lead).toBe('Calm · 2 kt')
    expect(windTileWords(2, null, null, null, 100, null).lead).toBe('Calm')
    expect(windTileWords(7, '7 kt W', 'offshore', null, 100, 270)).toEqual({ lead: null, side: 'offshore', small: 'no onshore turn in 24 h' })
  })
})

describe('a pick the forecast is not sure of is a maybe', () => {
  const day = (date: string, words: string, quality: string, confidence: 'firm' | 'guess', centerFt: number): SurfDay =>
    ({ date, hour: { centerFt } as RangeHour, call: { words, quality, confidence, lowFt: 0, highFt: 0 }, readings: [] }) as unknown as SurfDay
  const now = new Date('2026-12-10T14:00:00Z')
  const week = [day('2026-12-10', '1–2 ft', 'Poor', 'firm', 1.5), day('2026-12-11', '1–2 ft', 'Poor', 'firm', 1.5), day('2026-12-12', '1–2 ft', 'Poor', 'firm', 1.5), day('2026-12-13', '1–2 ft', 'Poor', 'guess', 1.5), day('2026-12-14', '1–2 ft', 'Poor', 'guess', 1.5), day('2026-12-15', '3–4 ft', 'Fair', 'guess', 3.5)]
  it('10 Dec: Tuesday, a guess day under a swell watch: "Maybe Tuesday: 3–4 ft, Fair."', () => {
    expect(summaryWords(null, null, week, now, TZ, '2026-12-15').pick).toBe('Maybe Tuesday: 3–4 ft, Fair.')
    expect(summaryWords(null, null, week, now, TZ).pick).toBe('Maybe Tuesday: 3–4 ft, Fair.')
  })
  it('a firm day not under the watch is still the pick', () => {
    const firm = week.map((d, i) => (i === 1 ? day('2026-12-11', '3–4 ft', 'Fair', 'firm', 3.5) : d))
    expect(summaryWords(null, null, firm, now, TZ, '2026-12-15').pick).toBe('Tomorrow is the pick: 3–4 ft, Fair.')
    expect(summaryWords(null, null, firm, now, TZ, '2026-12-11').pick).toBe('Maybe Tomorrow: 3–4 ft, Fair.')
  })
})

describe('1.11: the period line names the buoy, never its number', () => {
  it('"10 s · Cape Henry buoy"', () => {
    const b = MORNING.buoyAt('44099', AT)
    const sea = { ...MORNING.seaAt(NORTH_END, { at: AT }), buoy: b }
    const words = seaNow(sea, AT).period?.words ?? ''
    expect(words).toMatch(/^\d+ s · Cape Henry buoy$/)
    expect(words).not.toMatch(/44099/)
  })
  it('a buoy with no name is "Buoy 44099"', () => {
    expect(buoyCalled('Cape Henry', '44099')).toBe('Cape Henry buoy')
    expect(buoyCalled('', '44099')).toBe('Buoy 44099')
    expect(buoyCalled('44099', '44099')).toBe('Buoy 44099')
    expect(buoyCalled('Buoy 44099', '44099')).toBe('Buoy 44099')
  })
})

/*
 * THE BUOY AGAINST THE HEADER (10 Dec: "≈ 1.5 ft at this beach · bigger than
 * forecast" under 1–2 ft). 44099 posts at :26 and :56. A :56 reading found the
 * series hour at :30 BEFORE it (26 min off), and the live buoy leans the
 * forecast only from 15 min before its reading (src/core/surfNowcast.ts
 * surfLeanWeight): that hour was the raw model's, while the header printed the
 * leaned hour now. The 1.2 test only had a :26 reading (5:26 PM), which finds
 * a leaned hour, so it never saw this. 9 Dec at 7:10 AM, the 6:56 reading:
 */
describe('1.2 again: the buoy word is set against the range the header prints', () => {
  const at = new Date('2026-12-09T12:10:00Z')
  const sea = MORNING.seaAt(NORTH_END, { at })
  const r = surfNowFrom(sea, spotStats([], at.getTime()), at, TZ)
  const b = sea.buoy
  if (b === null || b.status !== 'ok') throw new Error('no buoy in the kept morning')
  const face = buoyFaceFt(b, sea.facing, sea.factor ?? undefined)!
  const head = r.week[0].call!
  it('the cause: the :56 reading found the hour before it, which the lean does not reach', () => {
    expect(b.at.toISOString()).toBe('2026-12-09T11:56:00.000Z')
    const there = r.series.find((h) => Math.abs(h.at.getTime() - b.at.getTime()) <= 1_800_000)!
    expect(there.at.toISOString()).toBe('2026-12-09T11:30:00.000Z')
    expect(there.leanFt).toBe(0)
    expect(r.now!.leanFt).toBeGreaterThan(0)
    const old = callOf(there, 0)!
    expect(forecastRangeWord(face, old.lowFt, old.highFt)).not.toBe(forecastRangeWord(face, head.lowFt, head.highFt))
  })
  it('now: against the header\'s own range, so a reading inside it matches', () => {
    const a = buoyAgainst(r.week, r.series, b.at, at)!
    expect([a.lowFt, a.highFt]).toEqual([head.lowFt, head.highFt])
    const f = Math.round(face * 10) / 10
    expect(forecastRangeWord(face, a.lowFt, a.highFt)).toBe(f > head.highFt ? 'bigger than forecast' : f < head.lowFt ? 'smaller than forecast' : 'matches the forecast')
  })
  it('10 Dec as said: 1.5 ft under a 1–2 ft header matches', () => {
    expect(forecastRangeWord(1.5, 1, 2)).toBe('matches the forecast')
  })
  it('an old reading (past the lean\'s two hours) is set against its own hour, as before', () => {
    const later = new Date(b.at.getTime() + 3 * 3_600_000)
    const there = r.series.find((h) => Math.abs(h.at.getTime() - b.at.getTime()) <= 1_800_000)!
    const own = callOf(there, 0)!
    expect(buoyAgainst(r.week, r.series, b.at, later)).toEqual({ lowFt: own.lowFt, highFt: own.highFt })
  })
})
