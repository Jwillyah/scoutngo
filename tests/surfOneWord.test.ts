import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { windSideAt } from '../src/core/homeDay.ts'
import { chopAt, OFFSHORE_NO_CHOP_KT, seaChop } from '../src/core/surfCall.ts'
import { runsAhead } from '../src/core/surfRange.ts'
import { beachFactorAt } from '../src/core/beachFactor.ts'
import { spotStats } from '../src/core/spotSkill.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { rangeHourAt, type RangeHour, type SurfObs } from '../src/lib/surfPageData.ts'
import { surfRuns, surfWindow } from '../src/lib/surfTapIn.ts'
import { BRIEF_WIND_NAMES, MARINE_NAMES, parseHourly } from '../src/lib/tideSheetData.ts'

/*
 * CONTRADICTIONS BETWEEN SURF WORDS (SIMPLE-7, S2.5; 7 Dec, Sandbridge):
 *
 *   "Choppy · cross-offshore" on the Surf page while the home said "offshore"
 *   "clean 8a–9a" on the chart beside "Best 10a–12p"
 *   11 kt offshore labelled "choppy"
 *
 * One surf object feeds every place; offshore at 15 kt or less is never
 * choppy; the best window is one of the clean stretches lit.
 */
const spot = SURF_SPOTS.find((s) => s.id === 'sandbridge')!
const FACING = spot.facing

describe('S2.5: offshore at 15 kt or less is never choppy', () => {
  it('7 Dec 10:42 AM: SW 220° at 11 kt on a beach facing 73° is offshore, and not choppy even with a wind sea on top', () => {
    /* 220° is 147° off the facing: offshore by the side every screen says, but 33° off straight offshore, outside seaChop's 30°. */
    expect(seaChop(11, 220, FACING, true)).toBe(true)
    expect(chopAt(11, 220, FACING, true)).toBe(false)
    expect(chopAt(OFFSHORE_NO_CHOP_KT, 220, FACING, true)).toBe(false)
  })
  it('over 15 kt, or from any other side, the chop rules stand as before', () => {
    expect(chopAt(OFFSHORE_NO_CHOP_KT + 1, 220, FACING, true)).toBe(true)
    /* Cross-shore (N 0° at a beach facing 73°): 11 kt chops it. */
    expect(chopAt(11, 0, FACING, null)).toBe(true)
    expect(chopAt(null, 220, FACING, true)).toBe(false)
  })
  it("the fixture's day: the hour the Surf page called \"Poor · choppy\" under the SW wind is not choppy", () => {
    const DIR = 'tests/data/surf-2026-12-07-sandbridge'
    const marine = parseHourly(JSON.parse(readFileSync(`${DIR}/marine.json`, 'utf8')), MARINE_NAMES)!
    const wind = parseHourly(JSON.parse(readFileSync(`${DIR}/wind.json`, 'utf8')), BRIEF_WIND_NAMES)!
    const at = new Date('2026-12-07T15:30:00Z')
    /* The station's SW 11 kt at 10:30 AM and a wind sea on top that dominates (the case the old rule fired on). */
    const obs: SurfObs = {
      station: { at: new Date('2026-12-07T15:30:00Z'), mps: 11 * 0.514444, fromDeg: 220, gustMps: null },
      buoy: { at: at.getTime(), parts: [{ heightM: 1.2, periodS: 4.5, fromDeg: 135, kind: 'wind' }, { heightM: 0.1, periodS: 10.5, fromDeg: 90, kind: 'swell' }] },
    }
    const h = rangeHourAt(marine, wind, at, FACING, spotStats([], 0), beachFactorAt(spot.at), null, null, obs)!
    expect(h.windSeaDominant).toBe(true)
    expect(h.side).toBe('Offshore')
    expect(h.chop).toBe(false)
    expect(h.quality).not.toMatch(/choppy/)
  })
})

describe('S2.5: the best window sits inside the clean stretches lit', () => {
  const H = 3_600_000
  /* 7 Dec, local: clean with surf 8–9 AM, not 9–10, clean again 10 AM–12 PM; now 9:20 AM EST. */
  const base = Date.parse('2026-12-07T13:30:00Z')
  const series = Array.from({ length: 6 }, (_, k) => ({ at: new Date(base + k * H), centerFt: 2, quality: 'Fair', clean: k !== 1 }) as RangeHour)
  const now = new Date('2026-12-07T14:20:00Z')
  const daylight = () => true

  it('before: the bars (from an hour before now) lit 8a–9a, already over, beside Best 10a–12p', () => {
    const all = surfRuns(series, daylight)
    expect(all.map((r) => [r.from.toISOString(), r.to.toISOString()])).toEqual([
      ['2026-12-07T13:00:00.000Z', '2026-12-07T14:00:00.000Z'],
      ['2026-12-07T15:00:00.000Z', '2026-12-07T19:00:00.000Z'],
    ])
    expect(surfWindow(series, now, daylight)?.from.toISOString()).toBe('2026-12-07T15:00:00.000Z')
  })

  it('now: only stretches still to come are lit, and Best is the first of them', () => {
    const lit = runsAhead(surfRuns(series, daylight), now.getTime())
    const best = surfWindow(series, now, daylight)!
    expect(lit.length).toBe(1)
    expect(lit[0].from.getTime()).toBe(best.from.getTime())
    expect(lit[0].to.getTime()).toBe(best.to.getTime())
    for (const r of lit) expect(r.to.getTime()).toBeGreaterThan(now.getTime())
  })
})

describe('S2.5: one side word on a surf beach', () => {
  it("the home's Wind tile says the surf read's side on the spot's own beach", () => {
    /* The minute's wind at 205° reads cross-offshore against a 100° facing; the surf hour said offshore. */
    expect(windSideAt(205, 100, null)).toBe('cross-offshore')
    expect(windSideAt(205, 100, null, 'offshore')).toBe('offshore')
  })
  it('inland, or off the surf beach, the beach rule stands', () => {
    expect(windSideAt(220, null, { km: 5, facing: FACING, name: 'Sandbridge' }, 'cross-offshore')).toBe('offshore at Sandbridge')
    expect(windSideAt(220, null, null, 'offshore')).toBe(null)
  })
})
