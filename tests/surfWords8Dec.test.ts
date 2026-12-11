import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { forecastRangeWord, forecastWord } from '../src/core/buoyHeadline.ts'
import { surfCams, type CamEntry } from '../src/core/camPick.ts'
import { camRows } from '../src/core/camRows.ts'
import { distanceMeters } from '../src/core/geo.ts'
import { buoyFaceFt, spotStats } from '../src/core/spotSkill.ts'
import { SHORT_DRIVE_CAP_S, shortDrive, surfQuality } from '../src/core/surfCall.ts'
import { surfQualityStep } from '../src/core/surfWeekRows.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { TAB_LINE, tabAtScroll, windTileWords, windTurn } from '../src/lib/surfGlass.ts'
import { callOf, surfNowFrom } from '../src/lib/useSurfNow.ts'
import { leanHourly } from '../src/lib/windNow.ts'
import { loadSurfMorning } from './surfMorning.ts'

/*
 * SIMPLE-8, 1.2 and 1.3: THE SURF PAGE'S WORDS AGREE WITH THEMSELVES
 * (phone check, Tue 8 Dec 3:42-5:48 PM, Virginia Beach). The mornings kept
 * that evening (tests/data/surf-mornings/2026-12-08-1828-*, scripts/
 * keep-surf-morning.mjs at 6:28 PM: the forecast as served then, the buoys'
 * files as posted) read at the phone's own minutes, 3:42 PM at 1st Street
 * Jetty and 5:45 PM at Sandbridge.
 */
const NONE = spotStats([], 0)
const TZ = 'America/New_York'
const FIRST_ST = SURF_SPOTS.find((s) => s.id === 'vb-1st-street-jetty')!
const SANDBRIDGE = SURF_SPOTS.find((s) => s.id === 'sandbridge')!
const AT_FIRST_ST = new Date('2026-12-08T20:42:00Z')
const AT_SANDBRIDGE = new Date('2026-12-08T22:45:00Z')
const FIRST_ST_DAY = loadSurfMorning('tests/data/surf-mornings/2026-12-08-1828-vb-1st-street-jetty')
const SANDBRIDGE_DAY = loadSurfMorning('tests/data/surf-mornings/2026-12-08-1828-sandbridge')

describe('1.2: the buoy against the forecast range for the same hour', () => {
  it('8 Dec: 2.4 ft inside "2–3" matches (it said "bigger"); 1.6 ft under "2–3" is smaller (it said "matches")', () => {
    expect(forecastRangeWord(2.4, 2, 3)).toBe('matches the forecast')
    expect(forecastRangeWord(1.6, 2, 3)).toBe('smaller than forecast')
    expect(forecastRangeWord(3.4, 2, 3)).toBe('bigger than forecast')
  })

  it('the old word set the buoy against the hour\'s centre, half a foot either way: both of those came out wrong', () => {
    /* A centre of 2.0 ft prints "2–3": 2.4 is 0.4 over it, "in line"; a centre of 2.9 also prints "2–3", and 2.4 is "in line" there too. */
    expect(forecastWord(1.6, 2.0)).toBeNull()
    /* The old page wrote null as "matches the forecast" (src/components/SurfGlass.tsx): 1.6 under "2–3", said to match. */
    expect(forecastWord(1.6, 2.05) ?? 'matches the forecast').toBe('matches the forecast')
    /* And a centre under 1.9 with a header of 2–3 an hour on: 2.4 said "bigger". */
    expect(forecastWord(2.4, 1.85)).toBe('bigger than forecast')
  })

  it('the ends belong to the range, the face read as printed (a tenth)', () => {
    expect(forecastRangeWord(2.0, 2, 3)).toBe('matches the forecast')
    expect(forecastRangeWord(3.0, 2, 3)).toBe('matches the forecast')
    expect(forecastRangeWord(3.04, 2, 3)).toBe('matches the forecast')
    expect(forecastRangeWord(3.06, 2, 3)).toBe('bigger than forecast')
    expect(forecastRangeWord(1.96, 2, 3)).toBe('matches the forecast')
    expect(forecastRangeWord(1.94, 2, 3)).toBe('smaller than forecast')
    expect(forecastRangeWord(0, 0, 1)).toBe('matches the forecast')
    expect(forecastRangeWord(5.5, 4, 6)).toBe('matches the forecast')
  })

  it('nothing known, no word', () => {
    expect(forecastRangeWord(null, 2, 3)).toBeNull()
    expect(forecastRangeWord(2.4, null, 3)).toBeNull()
    expect(forecastRangeWord(Number.NaN, 2, 3)).toBeNull()
    expect(forecastRangeWord(2.4, 3, 2)).toBeNull()
  })

  for (const [name, day, spot, at] of [
    ['1st St Jetty 3:42 PM', FIRST_ST_DAY, FIRST_ST, AT_FIRST_ST],
    ['Sandbridge 5:45 PM', SANDBRIDGE_DAY, SANDBRIDGE, AT_SANDBRIDGE],
  ] as const) {
    it(`${name}: the word is the range's, never against itself`, () => {
      const sea = day.seaAt(spot, { at })
      const read = surfNowFrom(sea, NONE, at, TZ)
      const buoy = sea.buoy!
      if (buoy.status !== 'ok') throw new Error('no buoy')
      const face = buoyFaceFt(buoy, sea.facing, sea.factor)!
      const there = read.series.find((h) => Math.abs(h.at.getTime() - buoy.at.getTime()) <= 1_800_000)!
      const c = callOf(there, 0)!
      const word = forecastRangeWord(face, c.lowFt, c.highFt)
      const f = Math.round(face * 10) / 10
      expect(word).toBe(f > c.highFt ? 'bigger than forecast' : f < c.lowFt ? 'smaller than forecast' : 'matches the forecast')
    })
  }

  it('Sandbridge 5:45 PM, the kept forecast: 44099 at 5:26 PM ≈ 1.6 ft at the beach, the hour 2–3 ft (centre 2.05): it said "matches", now "smaller"', () => {
    const sea = SANDBRIDGE_DAY.seaAt(SANDBRIDGE, { at: AT_SANDBRIDGE })
    const read = surfNowFrom(sea, NONE, AT_SANDBRIDGE, TZ)
    const buoy = sea.buoy!
    if (buoy.status !== 'ok') throw new Error('no buoy')
    const face = buoyFaceFt(buoy, sea.facing, sea.factor)!
    const there = read.series.find((h) => Math.abs(h.at.getTime() - buoy.at.getTime()) <= 1_800_000)!
    expect(face.toFixed(1)).toBe('1.6')
    expect(callOf(there, 0)!.words).toBe('2–3 ft')
    expect(read.week[0].call!.words).toBe('2–3 ft')
    expect(forecastWord(face, there.centerFt) ?? 'matches the forecast').toBe('matches the forecast')
    expect(forecastRangeWord(face, 2, 3)).toBe('smaller than forecast')
  })
})

describe('1.2: a short sea is never Fair (cap at Poor-Fair at 7 s or less)', () => {
  for (const [name, day, spot, at] of [
    ['1st St Jetty 3:42 PM (Surfline Poor)', FIRST_ST_DAY, FIRST_ST, AT_FIRST_ST],
    ['Sandbridge 5:45 PM (6 s ENE wind sea)', SANDBRIDGE_DAY, SANDBRIDGE, AT_SANDBRIDGE],
  ] as const) {
    it(`${name}: at most Poor–fair, the part that drives it 7 s or less`, () => {
      const read = surfNowFrom(day.seaAt(spot, { at }), NONE, at, TZ)
      const h = read.now!
      expect(h.drivingS).not.toBeNull()
      expect(Math.round(h.drivingS!)).toBeLessThanOrEqual(SHORT_DRIVE_CAP_S)
      const step = surfQualityStep(read.week[0].call!.quality)!
      expect(step).toBeLessThanOrEqual(3)
      /* The hour bars read the same hour's quality. */
      expect(surfQualityStep(h.quality)!).toBeLessThanOrEqual(3)
    })
  }

  it('the cap: Fair, Good and the chop words\' Fair come down to Poor-Fair; Poor and under stay', () => {
    expect(surfQuality(2.5, false, 'Clean', 13, { kt: 7, side: 'cross-shore' }, 6)).toBe('Poor-Fair')
    expect(surfQuality(2.5, false, 'Clean', 13, { kt: 7, side: 'cross-shore' }, null)).toBe('Fair')
    expect(surfQuality(4.5, false, 'Clean', 8, { kt: 3, side: 'offshore' }, 7)).toBe('Poor-Fair')
    expect(surfQuality(3, true, 'Bumpy', 6, { kt: 11, side: 'onshore' }, 6)).toBe('Poor-Fair')
    expect(surfQuality(3, true, 'Bumpy', 6, { kt: 11, side: 'onshore' }, 10)).toBe('Fair · textured')
    /* SIMPLE-8b, 1.12: under 2 ft, Poor at best, before any cap. */
    expect(surfQuality(1.5, false, 'Clean', 6, null, 6)).toBe('Poor')
    /* SIMPLE-8c, 6: under a foot, Very poor. */
    expect(surfQuality(0.5, false, 'Clean', 6, null, 6)).toBe('Very poor')
    expect(surfQuality(1.5, true, 'Bumpy', 5, { kt: 12, side: 'onshore' }, 5)).toBe('Poor · choppy')
  })

  it('7 s as the page prints it: 7.4 s is capped, 7.5 s and up is not; none known, no cap', () => {
    expect(shortDrive(7.4)).toBe(true)
    expect(shortDrive(7)).toBe(true)
    expect(shortDrive(7.5)).toBe(false)
    expect(shortDrive(null)).toBe(false)
    expect(shortDrive(0)).toBe(false)
  })

  it('a clean 9 s swell or longer is untouched, in any wind', () => {
    for (const s of [9, 11, 14]) {
      expect(surfQuality(2.5, false, 'Clean', s, { kt: 3, side: 'offshore' }, s)).toBe('Fair')
      expect(surfQuality(4.5, false, 'Clean', s, { kt: 8, side: 'cross-offshore' }, s)).toBe('Good')
      expect(surfQuality(2.5, false, 'Bumpy', s, { kt: 8, side: 'cross-shore' }, s)).toBe('Poor-Fair')
    }
  })
})

describe('1.2: the Surf page\'s wind tile under 5 kt says Calm, never "the side not known"', () => {
  it('the cause: under 3 kt the station-leaned wind has no direction, so the surf read\'s hour has no side', () => {
    const sea0 = SANDBRIDGE_DAY.seaAt(SANDBRIDGE, { at: AT_SANDBRIDGE })
    for (const kt of [0, 2.7]) {
      const obs = { at: new Date(AT_SANDBRIDGE.getTime() - 10 * 60_000), mps: kt * 0.514444, fromDeg: kt === 0 ? null : 340, gustMps: null }
      const sea = { ...sea0, wind: leanHourly(sea0.wind, obs, AT_SANDBRIDGE) }
      const read = surfNowFrom(sea, NONE, AT_SANDBRIDGE, TZ)
      expect(sea.facing).toBe(SANDBRIDGE.facing)
      expect(read.now!.windKt!).toBeLessThan(3)
      expect(windTurn(read.series, AT_SANDBRIDGE, TZ).side).toBeNull()
      /* The tile now (SIMPLE-8c, 6): Calm, the speed said once in the lead; "Calm" alone under half a knot. */
      const words = windTileWords(read.now!.windKt, `${Math.round(read.now!.windKt!)} kt`, null, null, sea.facing)
      expect(words.lead).toBe(read.now!.windKt! < 0.5 ? 'Calm' : `Calm · ${Math.round(kt)} kt`)
      expect(words.small).toBe(read.now!.windKt! < 0.5 ? 'under 5 kt' : '')
    }
  })

  it('3 to 5 kt: Calm, the side after it when the read has one', () => {
    /* SIMPLE-8c, 6: the speed said once, in the lead. */
    expect(windTileWords(4, '4 kt NNW', 'cross-shore', null, 80)).toEqual({ lead: 'Calm · 4 kt NNW', side: null, small: '' })
    expect(windTileWords(4.9, '5 kt NNW', 'offshore', 'onshore by 6 PM', 80)).toEqual({ lead: 'Calm · 5 kt NNW', side: null, small: 'onshore by 6 PM' })
  })

  it('from 5 kt the side is the beach\'s, and with none the line says which is missing', () => {
    expect(windTileWords(7, '7 kt NNW', 'cross-shore', null, 80)).toEqual({ lead: null, side: 'cross-shore', small: 'no onshore turn in 24 h' })
    expect(windTileWords(7, '7 kt ENE', 'onshore', null, 80)).toEqual({ lead: null, side: 'onshore', small: 'onshore now' })
    expect(windTileWords(7, '7 kt', null, null, null).small).toBe('the beach’s facing not known')
    expect(windTileWords(7, '7 kt', null, null, 80).small).toBe('the forecast gave no direction')
    expect(windTileWords(null, null, null, null, 80)).toEqual({ lead: null, side: null, small: 'the forecast did not say' })
    for (const kt of [0, 2, 3, 4.9, 5, 9, 20]) for (const side of [null, 'offshore']) for (const facing of [null, 80]) expect(windTileWords(kt, `${kt} kt`, side, null, facing).small).not.toMatch(/side not known/)
  })
})

describe('1.3: the lit tab follows the scroll', () => {
  const H = 700
  const places = (surf: number, week: number, cams: number) => [
    { tab: 'Surf' as const, top: surf },
    { tab: 'Week' as const, top: week },
    { tab: 'Cams' as const, top: cams },
  ]
  it('at the top, Surf; Week once its card reaches the line; Cams once its card does', () => {
    expect(tabAtScroll(places(60, 900, 2200), H, false)).toBe('Surf')
    expect(tabAtScroll(places(-600, H * TAB_LINE - 1, 1400), H, false)).toBe('Week')
    expect(tabAtScroll(places(-1800, -900, 10), H, false)).toBe('Cams')
  })
  it('8 Dec 3:43 PM: after Cams, scrolled back up to the Surf view, Surf is lit (it stayed Cams)', () => {
    expect(tabAtScroll(places(60, 900, 2200), H, false)).toBe('Surf')
    expect(tabAtScroll(places(-200, 400, 1700), H, false)).toBe('Surf')
  })
  it('at the end of the scroll a card that cannot rise to the line still wins once on screen', () => {
    expect(tabAtScroll(places(-1500, -700, 450), H, true)).toBe('Cams')
    expect(tabAtScroll(places(-1500, -700, 450), H, false)).toBe('Week')
  })
  it('no places, no tab', () => {
    expect(tabAtScroll([], H, false)).toBeNull()
  })
})

describe('1.3: cam distances from the spot, not the phone', () => {
  const all = JSON.parse(readFileSync(new URL('../src/data/cams.json', import.meta.url), 'utf8')) as CamEntry[]
  /* 11 mi up the coast from Sandbridge, about where the phone's place was. */
  const PHONE = { lat: 36.85, lon: -75.98 }
  it('8 Dec: Sandbridge\'s own cam is under a mile from Sandbridge; from the phone it was about 11 mi', () => {
    expect(distanceMeters(PHONE, SANDBRIDGE.at) / 1609.344).toBeGreaterThan(8)
    const fromPhone = camRows(surfCams(PHONE, all), null, AT_SANDBRIDGE, true, null).find((r) => r.id === 'va-sandbridge')
    const fromSpot = camRows(surfCams(SANDBRIDGE.at, all), null, AT_SANDBRIDGE, true, null)
    expect(Number.parseFloat(fromPhone?.distance ?? '0')).toBeGreaterThan(8)
    expect(fromSpot[0].id).toMatch(/^va-sandbridge/)
    expect(Number.parseFloat(fromSpot[0].distance)).toBeLessThan(1)
  })
  it('the starred cam first, then nearest the spot first', () => {
    const list = surfCams(SANDBRIDGE.at, all)
    const far = list[list.length - 1]
    const rows = camRows(list, far.cam.id, AT_SANDBRIDGE, true, null)
    expect(rows[0]).toMatchObject({ id: far.cam.id, star: true })
    const rest = list.filter((c) => c.cam.id !== far.cam.id).map((c) => c.km)
    expect(rest).toEqual([...rest].sort((a, b) => a - b))
    expect(rows.slice(1).map((r) => r.id)).toEqual(list.filter((c) => c.cam.id !== far.cam.id).map((c) => c.cam.id))
  })
})
