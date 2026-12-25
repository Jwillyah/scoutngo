import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { beachFactorAt } from '../src/core/beachFactor.ts'
import { factorHere } from '../src/lib/beachFactorHere.ts'
import { buoyFaceFt, spotStats } from '../src/core/spotSkill.ts'
import { ANCHOR_FADE_MS, anchorHolds, anchorLine } from '../src/core/surfAnchor.ts'
import { surfBand } from '../src/core/surfCall.ts'
import { HANDOFF_KM, pickHandoff } from '../src/core/surfHandoff.ts'
import { surfLeanWeight } from '../src/core/surfNowcast.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import type { BuoyReading } from '../src/lib/buoy.ts'
import { readingFromNdbc, recordSurfLean } from '../src/lib/recordSurfLean.ts'
import { buoyLean, rangeHourAt } from '../src/lib/surfPageData.ts'
import { buoyVsForecastNow } from '../src/lib/surfGlass.ts'
import { BRIEF_WIND_NAMES, MARINE_NAMES, parseHourly } from '../src/lib/tideSheetData.ts'
import { surfNowFrom } from '../src/lib/useSurfNow.ts'
import type { SurfSea } from '../src/lib/useSurfSea.ts'
import { parseSpec } from '../api/buoy.ts'

/*
 * THE NEXT HOURS ANCHORED TO THE BUOY (SIMPLE-8d-2i, 4). The fixture
 * (tests/data/surf-2026-12-24-vb/) is BUILT from the batch's numbers, not
 * fetched: a model sea whose headline alone is the phone's 6–8 ft at Croatan
 * at 12:50 PM EST on 24 Dec, and a Cape Henry reading of 10.5 ft at 11 s that
 * the one transform puts at about 5.0 ft at this beach, as the buoy card did.
 * 22 and 23 Dec are the quiet days before it.
 */
const DIR = 'tests/data/surf-2026-12-24-vb'
const FT = 3.28084
const TZ = 'America/New_York'
const marine = parseHourly(JSON.parse(readFileSync(`${DIR}/marine.json`, 'utf8')), MARINE_NAMES)!
const wind = parseHourly(JSON.parse(readFileSync(`${DIR}/wind.json`, 'utf8')), BRIEF_WIND_NAMES)!
const spot = SURF_SPOTS.find((s) => s.id === 'vb-croatan')!
const FACTOR = beachFactorAt(spot.at)
const NONE = spotStats([], 0)
type Ok = Extract<BuoyReading, { status: 'ok' }>
const PICK = { id: '44099', name: 'Cape Henry, VA (147)', at: { lat: 36.915, lon: -75.722 }, km: 20 } as Ok['buoy']
const readings = (JSON.parse(readFileSync(`${DIR}/buoys.json`, 'utf8')) as { readings: { day: string; at: string; waveM: number; periodS: number; fromDeg: number; split: Ok['split'] }[] }).readings
const buoyOf = (day: string): Ok => {
  const r = readings.find((x) => x.day === day)!
  return { status: 'ok', buoy: PICK, at: new Date(r.at), waveM: r.waveM, periodS: r.periodS, fromDeg: r.fromDeg, split: r.split }
}
const sea = (b: Ok | null, others: Ok[] = []): SurfSea => ({ status: 'ready', marine, wind, facing: spot.facing, facingState: 'ok', buoy: b, buoys: b === null ? [] : [b, ...others], factor: FACTOR, buoyAsked: true }) as SurfSea
const TODAY = new Date('2026-12-24T17:50:00Z')
const B = buoyOf('2026-12-24')
const HOUR = 3_600_000

describe('24 Dec 12:50 PM, Croatan: the fixture is the day the batch describes', () => {
  it('Cape Henry 10.5 ft at 11 s, about 5.0 ft at this beach; the model alone 6–8 ft', () => {
    expect((B.waveM * FT).toFixed(1)).toBe('10.5')
    expect(B.periodS).toBe(11)
    expect(buoyFaceFt(B, spot.facing, FACTOR)!.toFixed(1)).toBe('5.0')
    expect(surfNowFrom(sea(null), NONE, TODAY, TZ).week[0].call?.words).toBe('6–8 ft')
  })
})

describe('SIMPLE-8d-2i, 4: the next hours anchored to the buoy', () => {
  it('the headline is 4–6 ft (not 6–8), and the buoy verdict reads the anchored range', () => {
    const read = surfNowFrom(sea(B), NONE, TODAY, TZ)
    expect(read.week[0].call?.words).toBe('4–6 ft')
    const v = buoyVsForecastNow({ week: read.week, series: read.series, sea: { buoy: B, facing: spot.facing, factor: FACTOR } }, TODAY)
    expect(v?.word).toBe('matches the forecast')
    expect(v?.forecast).toBe('4–6 ft')
  })

  it('weight 1 at the reading, a half 6 h after, none from 12 h', () => {
    const lean = buoyLean(marine, wind, B, spot.facing, NONE, FACTOR, TODAY.getTime(), [B])!
    expect(lean.fadeMs).toBe(ANCHOR_FADE_MS)
    expect(lean.anchor?.called).toBe('Cape Henry buoy')
    const at = B.at.getTime()
    expect(surfLeanWeight(lean, at)).toBe(1)
    expect(surfLeanWeight(lean, at + 6 * HOUR)).toBeCloseTo(0.5, 6)
    expect(surfLeanWeight(lean, at + 12 * HOUR)).toBe(0)
    const read = surfNowFrom(sea(B), NONE, TODAY, TZ)
    const late = read.series.find((h) => h.at.getTime() - at > 12 * HOUR)!
    expect(late.leanFt).toBe(0)
  })

  it('"How we got this" names the buoy and its figure from the data (the page: src/components/surfAnchorHow.test.tsx)', () => {
    const lean = buoyLean(marine, wind, B, spot.facing, NONE, FACTOR, TODAY.getTime(), [B])
    expect(anchorLine(lean)).toBe('Next 6 h nudged to the Cape Henry buoy (5.0 ft at the beach)')
    expect(anchorLine(buoyLean(marine, wind, { ...B, periodS: 16 }, spot.facing, NONE, FACTOR, TODAY.getTime(), []))).toBeNull()
  })

  it('only a fresh buoy whose period is within 3 s of the forecast swell anchors', () => {
    const base = { ageMs: 0, buoyPeriodS: 11, forecastPeriodS: 10, swellLed: true, reach: 1, faceFt: 5, othersFt: [] }
    expect(anchorHolds(base)).toBe(true)
    expect(anchorHolds({ ...base, ageMs: 2 * HOUR })).toBe(false)
    expect(anchorHolds({ ...base, buoyPeriodS: 13 })).toBe(true)
    expect(anchorHolds({ ...base, buoyPeriodS: 13.5 })).toBe(false)
    expect(anchorHolds({ ...base, buoyPeriodS: null })).toBe(false)
    /* The truth replays' guards: a wind sea, a sea heading away, a buoy another fresh one contradicts. */
    expect(anchorHolds({ ...base, swellLed: false })).toBe(false)
    expect(anchorHolds({ ...base, reach: 0.2 })).toBe(false)
    expect(anchorHolds({ ...base, othersFt: [6.5] })).toBe(false)
    expect(anchorHolds({ ...base, othersFt: [5.8] })).toBe(true)
    /* Through the read: a 2.5 h old reading or a 16 s one leaves no anchor. */
    const stale = buoyLean(marine, wind, B, spot.facing, NONE, FACTOR, B.at.getTime() + 2.5 * HOUR, [B])
    expect(stale?.anchor).toBeUndefined()
    expect(buoyLean(marine, wind, { ...B, periodS: 16 }, spot.facing, NONE, FACTOR, TODAY.getTime(), [])?.anchor).toBeUndefined()
  })

  it('the record freezes the anchored range: the buoy read from NDBC text gives the same lean', () => {
    const txt = ['#YY  MM DD hh mm WDIR WSPD GST  WVHT   DPD   APD MWD', '#yr  mo dy hr mn degT m/s  m/s     m   sec   sec degT', '2026 12 24 17 26  MM   MM   MM   3.2    11   6.6 100', '2026 12 24 16 56  MM   MM   MM   3.1    11   6.7 100'].join('\n')
    const spec = parseSpec(['#YY  MM DD hh mm WVHT  SwH  SwP  WWH  WWP SwD WWD  STEEPNESS  APD MWD', '#yr  mo dy hr mn    m    m  sec    m  sec  -  degT     -      sec degT', '2026 12 24 17 26  3.2  1.6 11.1  2.6  6.2   E   S    AVERAGE  6.6 100'].join('\n'))!
    const r = readingFromNdbc(PICK, txt, spec)!
    expect(r.at.toISOString()).toBe('2026-12-24T17:26:00.000Z')
    expect(r.split).toEqual(B.split)
    /* A split from another reading is not this one's. */
    expect(readingFromNdbc(PICK, txt, { ...spec, at: '2026-12-24T16:56:00Z' })?.split).toBeNull()
    const lean = recordSurfLean(marine, wind, PICK, txt, spec, spot.facing, NONE, FACTOR, TODAY)
    expect(lean).toEqual(buoyLean(marine, wind, r, spot.facing, NONE, FACTOR, TODAY.getTime()))
    const t = new Date('2026-12-24T18:30:00Z')
    const anchored = rangeHourAt(marine, wind, t, spot.facing, NONE, FACTOR, lean)!
    const raw = rangeHourAt(marine, wind, t, spot.facing, NONE, FACTOR)!
    expect(lean?.anchor?.faceFt.toFixed(1)).toBe('5.0')
    expect(anchored.centerFt).toBeLessThan(raw.centerFt)
    expect(recordSurfLean(marine, wind, PICK, null, null, spot.facing, NONE, FACTOR, TODAY)).toBeNull()
  })
})

/* 14 Dec, Kitty Hawk at 10 AM: the model's handoff cell (the truth replay's, tests/surfTruthReplay.test.ts) and 44086's own reading then. */
describe('replay: 14 Dec Kitty Hawk moves up toward 5–6', () => {
  it('10 AM: the model 3–4 ft, anchored to 44086 4–6 ft (the beach had 5–7)', () => {
    const r = JSON.parse(readFileSync('tests/data/surf-2026-12-replay/kittyhawk.json', 'utf8')) as { spot: [number, number]; facing: number; times: string[]; cells: { km: number; lat: number; lon: number; hours: Record<string, (number | null)[]> }[] }
    const cells = r.cells.filter((c) => (HANDOFF_KM as readonly number[]).includes(c.km))
    const cell = cells[pickHandoff(cells as never)!.index]
    const m = parseHourly({ hourly: { time: r.times, ...cell.hours } }, MARINE_NAMES)!
    const rows = (JSON.parse(readFileSync('tests/data/surf-2026-12-replay/44086-2026-12-14.json', 'utf8')) as { rows: { utc: string; WVHT: number; SwH: number; SwP: number; WWH: number; WWP: number; SwD: string; WWD: string; MWD: number }[] }).rows
    const row = rows.find((x) => x.utc === '2026-12-14T15:00')!
    /* The file is NDBC's spectral summary, which carries no DPD: the dominant period is the bigger part's. */
    const dpd = row.WWH >= row.SwH ? row.WWP : row.SwP
    const b: Ok = { status: 'ok', buoy: { id: '44086', name: 'Nags Head, NC (243)', at: { lat: 36.0, lon: -75.45 }, km: 30 } as Ok['buoy'], at: new Date('2026-12-14T15:00:00Z'), waveM: row.WVHT, periodS: dpd, fromDeg: row.MWD, split: { swellM: row.SwH, swellS: row.SwP, swellFrom: row.SwD, windWaveM: row.WWH, windWaveS: row.WWP, windWaveFrom: row.WWD } }
    const factor = factorHere({ lat: r.spot[0], lon: r.spot[1] }, [])
    const t = new Date('2026-12-14T15:00:00Z')
    const model = rangeHourAt(m, null, t, r.facing, NONE, factor)!
    const lean = buoyLean(m, null, b, r.facing, NONE, factor, t.getTime() + 20 * 60_000)
    const anchored = rangeHourAt(m, null, t, r.facing, NONE, factor, lean)!
    expect(surfBand(model.centerFt)).toEqual([3, 4])
    expect(lean?.anchor).toBeDefined()
    expect(surfBand(anchored.centerFt)).toEqual([4, 6])
  })
})

describe('replay: 22–23 Dec quiet days unchanged within one step', () => {
  for (const [day, now] of [
    ['2026-12-23', '2026-12-23T17:24:00Z'],
    ['2026-12-22', '2026-12-22T18:00:00Z'],
  ] as const) {
    it(day, () => {
      const N = new Date(now)
      const without = surfNowFrom(sea(null), NONE, N, TZ).now!.centerFt
      const withB = surfNowFrom(sea(buoyOf(day)), NONE, N, TZ).now!.centerFt
      const [a] = surfBand(without)
      const [b] = surfBand(withB)
      expect(Math.abs(a - b)).toBeLessThanOrEqual(1)
    })
  }
})
