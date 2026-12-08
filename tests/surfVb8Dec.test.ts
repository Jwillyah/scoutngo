import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { angleApart } from '../src/core/coastFacing.ts'
import { spotStats } from '../src/core/spotSkill.ts'
import { cappedMiss, LEAN_CAP_FT } from '../src/core/surfNowcast.ts'
import { buoyParts, drivingPartLabel, swellOf, WIND_WAVES } from '../src/core/surfReads.ts'
import { buoySeaParts, chopShare, CHOP_SHORT_SHARE, partFaceFt, partShare, periodShare, PERIOD_LONG_S, seaFaceFt, seaSwellShare, swellWeight, WIND_SEA_MAX_S } from '../src/core/surfTransform.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { nearestBuoys, type BuoyReading } from '../src/lib/buoy.ts'
import { factorHere, jettyHere } from '../src/lib/beachFactorHere.ts'
import { swellRows } from '../src/lib/surfGlass.ts'
import { BRIEF_WIND_NAMES, MARINE_NAMES, parseHourly } from '../src/lib/tideSheetData.ts'
import { seaNow, surfNowFrom } from '../src/lib/useSurfNow.ts'
import type { SurfSea } from '../src/lib/useSurfSea.ts'

/*
 * VIRGINIA BEACH, TUE 8 DEC 7:56 AM (SIMPLE-7b, item 1: "Surf now OVER-calls").
 *
 *   ours       2–3 ft Poor · choppy · NE 11 kt onshore, swell line "1.0 ft 13 s ENE"
 *   Surfline   North End 1–2 ft Poor, knee to thigh; primary 3.2 ft 5 s from 39°,
 *              secondary 0.5 ft 12 s E and 0.9 ft 7 s SE
 *   buoys      44099 Cape Henry 5.6 ft 6 s NE; 44087 Thimble Shoal 2.0 ft 3 s
 *
 * WHAT THE FIXTURE IS (tests/data/surf-2026-12-08-vb/), fetched 12:43 PM the
 * same day with the identification header only:
 *   marine.json  Open-Meteo Marine at 36.90,-75.99 (North End, as marineUrl
 *                rounds it) with the app's MARINE_NAMES, past_days=1: the
 *                model's run over the morning as served at 12:43, NOT the copy
 *                the phone held at 7:56 (that run is not kept anywhere)
 *   wind.json    Open-Meteo's 10 m wind there, past_days=1 (NNE 10-12 kt
 *                11-13Z)
 *   44099, 44100, 44087 .txt/.spec   NDBC realtime2, 8 Dec 00:00-13:59Z
 * The phone's "5.6 ft 6 s" is 44099's 11:56Z (6:56 AM) reading, 1.7 m: the
 * newest NDBC had posted at 7:56. 44087's 2.0 ft 3 s is its 11:56-12:56Z.
 *
 * THE CAUSE (docs/batches/simple7-causes.md, "SIMPLE-7b"): every part of a
 * sea under 5 s broke at half its height (a floor in periodShare), so the
 * model's 0.8 m 3.3 s N wind chop was the biggest part at the beach; and the
 * buoys' 5.9-6.5 s N-NE windswell read 2.1-2.8 ft at the beach and leaned
 * the call up by the capped foot. At 1st Street Jetty that was 2.27 ft,
 * "2–3". Now the period share is one smooth curve (0.22 at 3.3 s, 0.43 at
 * 5 s), past the cap a buoy is followed only by its sea's swell share, and
 * the swell line is the part that drives the call.
 */
const DIR = 'tests/data/surf-2026-12-08-vb'
const num = (x: string | undefined) => (x === undefined || x === 'MM' ? null : Number(x))
const stamp = (f: string[]) => new Date(`${f[0]}-${f[1]}-${f[2]}T${f[3]}:${f[4]}:00Z`)
const rows = (b: string, ext: string) =>
  readFileSync(`${DIR}/${b}.${ext}`, 'utf8')
    .split('\n')
    .filter((l) => !l.startsWith('#') && l.trim() !== '')
    .map((l) => l.trim().split(/\s+/))

/** The buoy's latest reading at or before `t`, with its spectral split, as /api/buoy hands it over. */
function buoyAt(id: string, t: Date): Extract<BuoyReading, { status: 'ok' }> {
  const f = rows(id, 'txt')
    .filter((r) => stamp(r).getTime() <= t.getTime() && r[8] !== 'MM')
    .sort((a, b) => stamp(b).getTime() - stamp(a).getTime())[0]
  const s = rows(id, 'spec').find((g) => stamp(g).getTime() === stamp(f).getTime())
  const split = s === undefined ? null : { swellM: num(s[6]), swellS: num(s[7]), windWaveM: num(s[8]), windWaveS: num(s[9]), swellFrom: s[10] === 'MM' ? null : s[10], windWaveFrom: s[11] === 'MM' ? null : s[11] }
  return { status: 'ok', buoy: { id, name: id, at: { lat: 0, lon: 0 }, km: 0 }, at: stamp(f), waveM: Number(f[8]), periodS: num(f[9]), fromDeg: num(f[11]), split }
}

const marine = parseHourly(JSON.parse(readFileSync(`${DIR}/marine.json`, 'utf8')), MARINE_NAMES)!
const wind = parseHourly(JSON.parse(readFileSync(`${DIR}/wind.json`, 'utf8')), BRIEF_WIND_NAMES)!
const NONE = spotStats([], 0)
/* 7:56 AM EST; the newest readings posted then were 44099's and 44100's from about an hour before. */
const NOW = new Date('2026-12-08T12:56:00Z')
const POSTED = new Date('2026-12-08T11:56:00Z')
const B99 = buoyAt('44099', POSTED)
const B100 = buoyAt('44100', POSTED)
const B87 = buoyAt('44087', NOW)
const NORTH_END = SURF_SPOTS.find((s) => s.id === 'vb-north-end')!
const FIRST_ST = SURF_SPOTS.find((s) => s.id === 'vb-1st-street-jetty')!
const SANDBRIDGE = SURF_SPOTS.find((s) => s.id === 'sandbridge')!

/** The spot's sea as useSurfSea hands it over: the region's factor and the jetty's own, the nearest buoys on this water. */
function seaAt(spot: (typeof SURF_SPOTS)[number], withBuoy = true): SurfSea {
  const j = jettyHere(spot.at)
  return {
    status: 'ready',
    marine,
    wind,
    facing: spot.facing,
    facingState: 'ok',
    buoy: withBuoy ? B99 : null,
    buoys: withBuoy ? [B99, B100] : [],
    factor: factorHere(spot.at, []),
    shelter: j?.shelter ?? null,
    buoyAsked: true,
  }
}
const callAt = (spot: (typeof SURF_SPOTS)[number], withBuoy = true) => surfNowFrom(seaAt(spot, withBuoy), NONE, NOW, 'America/New_York')

describe('VB, 8 Dec 7:56 AM: the fixture is the morning it claims to be', () => {
  it("44099 read 5.6 ft at 6 s (6:56 AM), split 0.3 m 13.3 s ENE swell and 1.6 m 5.9 s NE wind waves; 44087 2.0 ft 3 s", () => {
    expect(B99.at.toISOString()).toBe('2026-12-08T11:56:00.000Z')
    expect((B99.waveM * 3.28084).toFixed(1)).toBe('5.6')
    expect(B99.periodS).toBe(6)
    expect(B99.split).toMatchObject({ swellM: 0.3, swellS: 13.3, swellFrom: 'ENE', windWaveM: 1.6, windWaveS: 5.9, windWaveFrom: 'NE' })
    expect(B100.split).toMatchObject({ windWaveM: 2, windWaveS: 6.5, windWaveFrom: 'NNE' })
    expect((B87.waveM * 3.28084).toFixed(1)).toBe('2.0')
    expect(B87.periodS).toBe(3)
  })

  it('44087 (Thimble Shoal, in the bay) is not on the oceanfront\'s water: the lean never reads it', () => {
    const near = nearestBuoys(NORTH_END.at, 3, NORTH_END.facing).map((b) => b.id)
    expect(near.slice(0, 2)).toEqual(['44099', '44100'])
    expect(near).not.toContain('44087')
  })
})

describe('SIMPLE-7b: breaking height scales with the period, one smooth curve', () => {
  it('no floor and no corner: it keeps falling under 5 s, rises smoothly to 1 at PERIOD_LONG_S', () => {
    expect(periodShare(3.3)).toBeCloseTo(0.22, 2)
    expect(periodShare(5)).toBeCloseTo(0.43, 2)
    expect(periodShare(6)).toBeCloseTo(0.57, 2)
    expect(periodShare(7.7)).toBeCloseTo(0.78, 2)
    expect(periodShare(PERIOD_LONG_S)).toBe(1)
    expect(periodShare(16)).toBe(1)
    /* Strictly rising, and its steps never jump: no threshold anywhere from 1 s to 11 s. */
    let last = periodShare(1)
    for (let t = 1.1; t <= PERIOD_LONG_S; t += 0.1) {
      const v = periodShare(t)
      expect(v).toBeGreaterThan(last)
      expect(v - last).toBeLessThan(0.02)
      last = v
    }
  })

  it("the model's 0.8 m 3.3 s N wind chop breaks at half what a 5 s sea of its height does", () => {
    const chop = { heightM: 0.8, periodS: 3.3, fromDeg: 16 }
    const five = { ...chop, periodS: 5 }
    expect(partFaceFt(chop, FIRST_ST.facing, 1)! / partFaceFt(five, FIRST_ST.facing, 1)!).toBeLessThan(0.55)
  })

  it("the chop rule keeps its own line: how rough a short chop makes the water is not how tall it breaks", () => {
    expect(chopShare(2.6)).toBe(CHOP_SHORT_SHARE)
    expect(chopShare(5)).toBe(CHOP_SHORT_SHARE)
    expect(chopShare(PERIOD_LONG_S)).toBe(1)
    expect(periodShare(2.6)).toBeLessThan(chopShare(2.6))
  })

  it('and with the angle to the beach: the same 5.9 s NE sea breaks smaller at North End (faces 100°) than at 1st St Jetty (80°)', () => {
    const ne = buoySeaParts(B99).find((p) => p.periodS === 5.9)!
    expect(angleApart(ne.fromDeg!, NORTH_END.facing)).toBe(55)
    expect(partShare(55)).toBeLessThan(partShare(35))
    expect(partFaceFt(ne, NORTH_END.facing, 1)!).toBeLessThan(partFaceFt(ne, FIRST_ST.facing, 1)!)
  })
})

describe('SIMPLE-7b: the buoy is followed past the cap only as far as its sea is swell', () => {
  it('swell weight is smooth in the period, a half at WIND_SEA_MAX_S', () => {
    expect(swellWeight(WIND_SEA_MAX_S)).toBeCloseTo(0.5, 6)
    expect(swellWeight(5.9)).toBeGreaterThan(0.4)
    expect(swellWeight(5.9)).toBeLessThan(0.5)
    expect(swellWeight(6.1)).toBeGreaterThan(0.5)
    expect(swellWeight(6.1)).toBeLessThan(0.6)
    expect(swellWeight(7.7)).toBeGreaterThan(0.95)
    expect(swellWeight(4)).toBeLessThan(0.05)
  })

  it("44099's sea at North End is mostly windswell; 7 Dec's 7.7 s SE sea at Sandbridge nearly all swell", () => {
    expect(seaSwellShare(buoySeaParts(B99), NORTH_END.facing, 1)!).toBeLessThan(0.6)
    const dec7 = [{ heightM: 0.1, periodS: 10.5, fromDeg: 90 }, { heightM: 1.5, periodS: 7.7, fromDeg: 135 }]
    expect(seaSwellShare(dec7, SANDBRIDGE.facing, 1)!).toBeGreaterThan(0.95)
  })

  it('a 6.1 s windswell that the 6 s line calls swell no longer earns the whole miss', () => {
    /* Two agreeing buoys, swell-led by the 6 s line, the forecast 1.8 ft short. */
    const share = seaSwellShare([{ heightM: 1.6, periodS: 6.1, fromDeg: 45 }], NORTH_END.facing, 1)!
    const followed = cappedMiss(1.8, [2.0, 2.2], true, share)
    expect(followed).toBeGreaterThan(LEAN_CAP_FT)
    expect(followed).toBeLessThan(1.5)
    /* A 7.7 s swell: nearly all of it (7 Dec). */
    expect(cappedMiss(1.8, [2.0, 2.2], true, 0.97)).toBeGreaterThan(1.75)
    /* No share known: as before, the whole miss. A wind sea, or buoys a foot apart: a foot. */
    expect(cappedMiss(1.8, [2.0, 2.2], true, null)).toBe(1.8)
    expect(cappedMiss(1.8, [2.0, 2.2], false, 1)).toBe(LEAN_CAP_FT)
    expect(cappedMiss(1.8, [1.0, 2.6], true, 1)).toBe(LEAN_CAP_FT)
    /* Down: unchanged, past the cap too. */
    expect(cappedMiss(-0.6, [0.5], true, 0.2)).toBe(-0.6)
    expect(cappedMiss(-1.5, [0.4], true, 0.2)).toBe(-1.5)
  })
})

describe('SIMPLE-7b: 7:56 AM is 1–2 ft (Surfline 1–2, knee to thigh), not 2–3', () => {
  for (const spot of [NORTH_END, FIRST_ST]) {
    it(`${spot.name}: 1–2 ft with both buoys`, () => {
      const read = callAt(spot)
      expect(read.week[0].call?.words).toBe('1–2 ft')
      expect(read.now!.centerFt).toBeGreaterThanOrEqual(1)
      expect(read.now!.centerFt).toBeLessThan(2)
    })
  }

  it('the buoys still lean it up from the model alone (0–1), by no more than the cap', () => {
    const alone = callAt(NORTH_END, false)
    const leaned = callAt(NORTH_END)
    expect(alone.week[0].call?.words).toBe('0–1 ft')
    expect(leaned.now!.leanFt).toBeGreaterThan(0.3)
    expect(leaned.now!.leanFt).toBeLessThanOrEqual(LEAN_CAP_FT)
  })
})

describe('SIMPLE-7b: the swell line is the part that drives the call', () => {
  it('8 Dec: the 5.2 ft 6 s NE windswell, not the 1.0 ft 13 s ENE swell', () => {
    const sea = seaAt(NORTH_END)
    const parts = seaNow(sea, NOW).parts
    const lead = swellOf(parts, NORTH_END.facing)!
    expect([lead.name, lead.ft.toFixed(1), Math.round(lead.periodS!), lead.fromDeg]).toEqual([WIND_WAVES, '5.2', 6, 45])
    expect(seaNow(sea, NOW).period?.words).toBe('6 s at 44099')
    expect(swellRows(parts, NORTH_END.facing)[0]).toBe(lead)
    /* The Surf page's row is named for what it is (src/components/SurfTapIn.tsx). */
    expect(drivingPartLabel(lead)).toBe('Wind sea')
    expect(drivingPartLabel(buoyParts({ swellM: 1, swellS: 12, swellFrom: 'E', windWaveM: null, windWaveS: null, windWaveFrom: null })[0])).toBe('Swell')
    expect(drivingPartLabel(null)).toBe('Swell')
  })

  it('a long-period swell that breaks bigger still leads (its face, not its name, decides)', () => {
    const parts = buoyParts({ swellM: 1.0, swellS: 12, swellFrom: 'E', windWaveM: 1.0, windWaveS: 4, windWaveFrom: 'NE' })
    expect(swellOf(parts, 100)!.periodS).toBe(12)
  })

  it('the face it is chosen by is the face the call uses', () => {
    const parts = buoySeaParts(B99)
    const faces = parts.map((p) => partFaceFt(p, NORTH_END.facing, 1)!)
    const biggest = parts[faces.indexOf(Math.max(...faces))]
    expect(biggest.periodS).toBe(5.9)
    expect(seaFaceFt(parts, NORTH_END.facing, 1)!).toBeGreaterThan(Math.max(...faces))
  })
})
