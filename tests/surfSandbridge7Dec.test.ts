import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { beachFactorAt } from '../src/core/beachFactor.ts'
import { spotStats } from '../src/core/spotSkill.ts'
import { cappedMiss, LEAN_CAP_FT } from '../src/core/surfNowcast.ts'
import { buoyParts, forecastParts, SHORT_SWELL, swellOf, WIND_WAVES } from '../src/core/surfReads.ts'
import { buoySeaParts, forecastSeaParts, partFaceFt, seaFaceFt, WIND_SEA_MAX_S } from '../src/core/surfTransform.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import type { BuoyReading } from '../src/lib/buoy.ts'
import { buoySplit } from '../src/lib/buoyWords.ts'
import { BRIEF_WIND_NAMES, hourlyAt, MARINE_NAMES, parseHourly } from '../src/lib/tideSheetData.ts'
import { seaNow, surfNowFrom } from '../src/lib/useSurfNow.ts'
import type { SurfSea } from '../src/lib/useSurfSea.ts'

/*
 * SANDBRIDGE, MON 7 DEC (SIMPLE-7, S2.2: "the surf call is too small").
 *
 *   ours       1–2 ft Poor, "swell 0.3 ft 11 s E"
 *   Surfline   2–3 ft Poor–Fair, primary swell 3.9 ft 7 s SSE
 *   44099      4.9 ft 8 s SE
 *
 * The fixture (tests/data/surf-2026-12-07-sandbridge/) is what the app asks,
 * fetched the same evening: Open-Meteo Marine at 36.72,-75.93 with the app's
 * MARINE_NAMES and past_days=1 (the model's own run over the day, as the app
 * receives it; not the exact copy the phone held at 8 AM), the forecast's
 * wind there, and NDBC's realtime2 files for 44099 and 44100 for the day.
 * Sandbridge is our surf spot (src/data/surfSpots.ts), facing 73°.
 *
 * What it showed (the causes doc, $S/causes/surfacc.md):
 *   - the forecast had the sea at 5 s (swell 0.52 m 5.2 s SE, wind waves
 *     0.6 m 2.8 s): 0.7 ft at the beach;
 *   - 44099 had 1.5 m at 7.7 s SE, split by NDBC as "wind waves": 2.2 ft at
 *     the beach, every part counted (the height never left it out);
 *   - the buoy's lean was capped at LEAN_CAP_FT because it disagreed with
 *     the forecast by more than a foot: 0.7 + 1.0 = 1.7, "1–2 ft";
 *   - its 7.7 s sea was named "Wind waves", so the headline read the 0.3 ft
 *     10.5 s swell, and the chop rule counted it as the wind's own sea under
 *     a SW wind blowing off the beach.
 *
 * Tue 8 Dec is not a fixture: Surfline itself moved from 3–4 to 0–1 that day.
 */
const DIR = 'tests/data/surf-2026-12-07-sandbridge'
const num = (x: string | undefined) => (x === undefined || x === 'MM' ? null : Number(x))
const stamp = (f: string[]) => new Date(`${f[0]}-${f[1]}-${f[2]}T${f[3]}:${f[4]}:00Z`)
const rows = (b: string, ext: string) =>
  readFileSync(`${DIR}/${b}.${ext}`, 'utf8')
    .split('\n')
    .filter((l) => !l.startsWith('#') && l.trim() !== '')
    .map((l) => l.trim().split(/\s+/))
const POINTS: Record<string, number> = { E: 90, ENE: 67.5, ESE: 112.5, SE: 135, SSE: 157.5 }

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
const spot = SURF_SPOTS.find((s) => s.id === 'sandbridge')!
const FACING = spot.facing
const FACTOR = beachFactorAt(spot.at)
const NONE = spotStats([], 0)
/* 8:50 AM EST: 44099's 8:26 reading (4.9 ft, 8 s, SE) and 44100's 8:30, both fresh. */
const NOW = new Date('2026-12-07T13:50:00Z')
const B99 = buoyAt('44099', NOW)
const B100 = buoyAt('44100', NOW)

function sea(withBuoy: boolean): SurfSea {
  return { status: 'ready', marine, wind, facing: FACING, facingState: 'ok', buoy: withBuoy ? B99 : null, buoys: withBuoy ? [B99, B100] : [], factor: FACTOR, buoyAsked: true }
}

describe('Sandbridge, 7 Dec: the fixture is the day it claims to be', () => {
  it('44099 read 4.9 ft at 8 s, its sea split 0.1 m 10.5 s E swell and 1.5 m 7.7 s SE "wind waves"', () => {
    expect(B99.at.toISOString()).toBe('2026-12-07T13:26:00.000Z')
    expect((B99.waveM * 3.28084).toFixed(1)).toBe('4.9')
    expect(B99.periodS).toBe(8)
    expect(B99.split).toMatchObject({ swellM: 0.1, swellS: 10.5, swellFrom: 'E', windWaveM: 1.5, windWaveS: 7.7, windWaveFrom: 'SE' })
    expect(B100.split).toMatchObject({ windWaveM: 1.6, windWaveFrom: 'SE' })
    expect(FACING).toBe(73)
  })
})

describe('S2.2: the height from every part 6 s and longer aimed at the beach', () => {
  it("the buoy's 7.7 s SE part is in its face at the beach, and carries nearly all of it", () => {
    const parts = buoySeaParts(B99)
    const all = seaFaceFt(parts, FACING, FACTOR)!
    const sePart = parts.find((p) => p.periodS === 7.7)!
    expect(sePart.fromDeg).toBe(POINTS.SE)
    const se = partFaceFt(sePart, FACING, FACTOR)!
    expect(se).toBeGreaterThan(2)
    expect(se / all).toBeGreaterThan(0.95)
  })

  it("every forecast part of WIND_SEA_MAX_S or longer that faces the beach counts in the face", () => {
    const at = new Date('2026-12-07T13:30:00Z')
    const parts = forecastSeaParts((n) => hourlyAt(marine, n, at))
    const long = parts.filter((p) => (p.periodS ?? 0) >= WIND_SEA_MAX_S)
    expect(long.length).toBeGreaterThan(0)
    for (const p of long) expect(partFaceFt(p, FACING, FACTOR)!).toBeGreaterThan(0)
    const without = seaFaceFt(parts.filter((p) => !long.includes(p)), FACING, FACTOR)!
    expect(seaFaceFt(parts, FACING, FACTOR)!).toBeGreaterThan(without)
  })
})

describe('S2.2: a buoy more than a foot off the forecast corrects it', () => {
  it('buoys that agree on a swell are followed the whole way, not held to a foot', () => {
    expect(cappedMiss(1.5, [2.2, 2.3], true)).toBe(1.5)
    expect(cappedMiss(-1.5, [0.4], true)).toBe(-1.5)
    /* A wind sea at the buoys (16 Nov), or buoys over a foot apart: still a foot at most. */
    expect(cappedMiss(1.5, [2.2, 2.3], false)).toBe(LEAN_CAP_FT)
    expect(cappedMiss(1.5, [1.0, 2.6], true)).toBe(LEAN_CAP_FT)
  })

  it('8:50 AM: the call is 2–3 ft (Surfline 2–3, the beach), not 1–2', () => {
    const read = surfNowFrom(sea(true), NONE, NOW, 'America/New_York')
    expect(read.week[0].call?.words).toBe('2–3 ft')
    expect(read.now!.leanFt).toBeGreaterThan(LEAN_CAP_FT)
  })

  it('the forecast alone, with no buoy, still says what it says (0–1 ft): the buoy is what moved it', () => {
    const read = surfNowFrom(sea(false), NONE, NOW, 'America/New_York')
    expect(read.week[0].call?.words).toBe('0–1 ft')
  })
})

describe('S2.2: "wind waves" of 6 s or more are short-period swell', () => {
  it("the buoy's 7.7 s part is named Short-period swell and is the swell the headline reads", () => {
    const parts = buoyParts(B99.split)
    expect(parts.map((p) => p.name)).toEqual([SHORT_SWELL, 'Swell'])
    expect(parts.some((p) => p.name === WIND_WAVES)).toBe(false)
    const top = swellOf(parts)!
    expect([top.ft.toFixed(1), Math.round(top.periodS!), top.fromDeg]).toEqual(['4.9', 8, POINTS.SE])
  })

  it('the period said is the 8 s sea at 44099, not the 0.3 ft swell\'s 11 s', () => {
    expect(seaNow(sea(true), NOW).period?.words).toBe('8 s · Buoy 44099')
  })

  it("the Buoys tab's split line says short-period swell", () => {
    expect(buoySplit(B99)).toBe('short-period swell 4.9 ft 8 s SE · swell 0.3 ft 11 s E')
  })

  it('a part under 6 s is still wind waves', () => {
    expect(buoyParts({ swellM: 0.1, swellS: 11, swellFrom: 'E', windWaveM: 0.9, windWaveS: 4.3, windWaveFrom: 'NE' }).map((p) => p.name)).toEqual(['Swell', 'Wind waves'])
    const at = new Date('2026-12-07T13:30:00Z')
    expect(forecastParts((n) => hourlyAt(marine, n, at)).find((p) => (p.periodS ?? 0) < WIND_SEA_MAX_S)?.name).toBe(WIND_WAVES)
  })
})
