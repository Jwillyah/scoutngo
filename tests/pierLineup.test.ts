import { describe, expect, it } from 'vitest'
import { destinationPoint, type LatLon } from '../src/core/geo.ts'
import { AT_BASE_FT, DEFAULT_FILTER, FT, FULL_LIT, findLineups, lineDay, lineupEvents, NEAR_SUN_MIN, passes, roundFt, standFor, sunWords, type LineupEvent } from '../src/core/pierLineup.ts'
import type { GroundTests, Pier } from '../src/core/planGround.ts'
import { zonedTimeToUtc } from '../src/core/timezone.ts'

/*
 * PLAN A SHOOT v2, 5 (plan2-56): the line-up's pieces. The replay against
 * the earlier table is tests/pierLineupReplay.test.ts.
 */
const TZ = 'America/New_York'
const FROM = zonedTimeToUtc('2026-12-20', '00:00', TZ)!
const BASE: LatLon = { lat: 36.8434, lon: -75.9727 }
const END = destinationPoint(BASE, 90, 200)
const PIER: Pier = { base: BASE, end: END, lengthM: 200 }
/* Sea east of the base, sand west of it, a block of buildings 60 m back from the water. */
const ground = (buildingFrom = 60): GroundTests => ({
  sea: (p) => p.lon > BASE.lon,
  sand: (p) => p.lon <= BASE.lon,
  building: (p) => p.lon < destinationPoint(BASE, 270, buildingFrom).lon,
  hasSand: true,
})

const ev = (over: Partial<LineupEvent>): LineupEvent => ({ date: '2026-12-23', at: new Date(0), azimuth: 55, lit: 0.99, sunRef: 'sunset', sunRefAt: new Date(0), fromSunMin: -30, ...over })

describe('the events: twelve months of the venue’s own days', () => {
  it('a year of moonrises, each with its bearing, how lit, and minutes from sunset; Wed 23 Dec 4:22p, 99.8%, 30 min before', () => {
    const all = lineupEvents({ at: END, timeZone: TZ, body: 'moon', event: 'rise', from: FROM })
    expect(all.length).toBeGreaterThan(330)
    const last = all[all.length - 1].date
    expect(last >= '2027-12-18' && last <= '2027-12-19').toBe(true)
    const wed = all.find((e) => e.date === '2026-12-23')!
    expect(Math.round(wed.azimuth)).toBe(55)
    expect(Math.round(wed.lit! * 1000) / 10).toBe(99.8)
    expect(wed.fromSunMin).toBe(-30)
    expect(sunWords(wed)).toBe('30 min before sunset')
  })
  it('the sun: rises and sets with no lit share and nothing to time against', () => {
    const sun = lineupEvents({ at: END, timeZone: TZ, body: 'sun', event: 'set', from: FROM, days: 3 })
    expect(sun.length).toBe(3)
    for (const e of sun) {
      expect(e.lit).toBeNull()
      expect(sunWords(e)).toBeNull()
      expect(passes(e, DEFAULT_FILTER)).toBe(true)
    }
  })
  it('a moonset is timed against sunrise', () => {
    const set = lineupEvents({ at: END, timeZone: TZ, body: 'moon', event: 'set', from: FROM, days: 5 })
    expect(set.every((e) => e.sunRef === 'sunrise')).toBe(true)
  })
})

describe('the filter: full only, near the sun', () => {
  it('over 90% lit and within an hour', () => {
    expect(FULL_LIT).toBe(0.9)
    expect(NEAR_SUN_MIN).toBe(60)
    expect(passes(ev({}), DEFAULT_FILTER)).toBe(true)
    expect(passes(ev({ lit: 0.9 }), DEFAULT_FILTER)).toBe(false)
    expect(passes(ev({ fromSunMin: 61 }), DEFAULT_FILTER)).toBe(false)
    expect(passes(ev({ fromSunMin: -60 }), DEFAULT_FILTER)).toBe(true)
    expect(passes(ev({ fromSunMin: null }), DEFAULT_FILTER)).toBe(false)
    expect(passes(ev({ lit: 0.5, fromSunMin: 300 }), { fullOnly: false, nearSun: false })).toBe(true)
  })
})

describe('where to stand: on the sand, never in the water or a building', () => {
  it('the moon at 55°: south of the pier on the sand, 200 m x tan(35°) along the beach', () => {
    const s = standFor(END, 55, ground(), PIER)
    expect(s.kind).toBe('beach')
    if (s.kind !== 'beach') return
    expect(s.ground).toBe('sand')
    expect(s.side).toBe('south')
    const want = (200 * Math.tan((35 * Math.PI) / 180)) / FT
    expect(Math.abs(s.offsetFt - want)).toBeLessThan(0.05 * want)
    expect(s.words).toBe(`Stand ≈ ${roundFt(s.offsetFt)} ft south`)
    const g = ground()
    expect(g.sea(s.at)).toBe(false)
    expect(g.building(s.at)).toBe(false)
  })
  it('the moon along the pier: at the pier base; the moon at 100°: north', () => {
    const along = standFor(END, 91, ground(), PIER)
    expect(along.kind === 'beach' && along.side === null && along.words === 'Stand at the pier base').toBe(true)
    expect(AT_BASE_FT).toBe(100)
    const north = standFor(END, 100, ground(), PIER)
    expect(north.kind === 'beach' ? north.side : null).toBe('north')
  })
  it('a set behind the pier end from the beach runs out to sea: no stand', () => {
    const s = standFor(END, 250, ground(), PIER)
    expect(s.kind).toBe('none')
  })
  it('buildings right at the water: no stand, never one in a building', () => {
    const s = standFor(END, 55, { ...ground(), building: (p) => p.lon <= BASE.lon }, PIER)
    expect(s.kind).toBe('none')
  })
  it('a land target: the nearest open ground behind it, 30 m off or more', () => {
    const tower = destinationPoint(BASE, 270, 20)
    const s = standFor(tower, 90, { ...ground(1000) }, null)
    expect(s.kind).toBe('beach')
    if (s.kind === 'beach') {
      expect(s.ground).toBe('open')
      expect(s.fromTargetM).toBeGreaterThanOrEqual(30)
      expect(s.words).toMatch(/^Stand ≈ \d+ ft west of it$/)
    }
  })
  it('findLineups lists only rows with a stand and counts the rest', () => {
    const set = findLineups({ target: END, pier: PIER, timeZone: TZ, body: 'moon', event: 'set', from: FROM, filter: { fullOnly: true, nearSun: false }, ground: ground() })
    /* A full moon sets in the west: behind a pier end out at sea only from the water. */
    expect(set.rows.length).toBe(0)
    expect(set.noStand).toBeGreaterThan(5)
    const rise = findLineups({ target: END, pier: PIER, timeZone: TZ, body: 'moon', event: 'rise', from: FROM, filter: DEFAULT_FILTER, ground: ground() })
    expect(rise.rows.length).toBeGreaterThan(10)
    expect(rise.rows.every((r) => r.lit! > 0.9 && Math.abs(r.fromSunMin!) <= 60)).toBe(true)
  })
})

describe('words', () => {
  it('days carry the year; feet go to the nearest 10', () => {
    expect(lineDay('2026-12-23')).toBe('Wed 23 Dec 2026')
    expect(lineDay('2027-04-19')).toBe('Mon 19 Apr 2027')
    expect(roundFt(864)).toBe('860')
    expect(roundFt(1296)).toBe('1,300')
    expect(sunWords({ fromSunMin: 0, sunRef: 'sunset' })).toBe('at sunset')
    expect(sunWords({ fromSunMin: 12, sunRef: 'sunrise' })).toBe('12 min after sunrise')
  })
})
