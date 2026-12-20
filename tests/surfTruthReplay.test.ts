/*
 * THE TRUTH REPLAY (SIMPLE-8d-1, Section 1, the test). The batch's six rows,
 * from real model numbers: Open-Meteo Marine's archived runs for 12–16 Dec
 * along each spot's beach normal (tests/data/surf-2026-12-replay/, asked 19
 * Dec with the house User-Agent; each file names its request), and the Nags
 * Head buoy's own reading from the 14 Dec truth log
 * (docs/design/found-2026-12-14.md).
 *
 *   before  the sea read in the beach's own cell (the 0 km point), the old way
 *   after   the sea read at the spot's handoff cell (src/core/surfHandoff.ts)
 *   both    through the one beach step the buoy line uses
 *           (src/core/surfTransform.ts seaFaceFt), at the factor the app
 *           uses at that point with no field reports on the phone
 *           (src/lib/beachFactorHere.ts factorHere): the region's, times a
 *           listed jetty's own (src/core/jettyFactor.ts; 1st St Jetty 1.33)
 *   komar   the physics cross-check (src/core/surfKomar.ts), at the handoff
 *
 * Scored on the headline's band (surfCall.ts surfBand of the centre): inside
 * when it shares more than an end with the expected range; otherwise how many
 * band widths (1 ft under 4 ft, 2 ft above) lie between them.
 *
 * Bluff Beach has no spot on file: its point (9.395, −82.215) and facing (45°,
 * NE, the open Caribbean the cell's swell came from) are this replay's own.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { beachFactorAt, regionOf } from '../src/core/beachFactor.ts'
import { factorHere } from '../src/lib/beachFactorHere.ts'
import { jettyOf } from '../src/core/jettyFactor.ts'
import { surfBand } from '../src/core/surfCall.ts'
import { chartTopFt } from '../src/core/surfRange.ts'
import { HANDOFF_KM, pickHandoff, type HandoffCell } from '../src/core/surfHandoff.ts'
import { komarFaceFt, shelfFactor } from '../src/core/surfKomar.ts'
import { angleApart } from '../src/core/coastFacing.ts'
import { buoySeaParts, forecastSeaParts, partFaceFt, partShare, periodShare, seaKind, seaFaceFt, type BuoySplitIn, type SeaPart } from '../src/core/surfTransform.ts'

const FT = 3.28084

interface Cell extends HandoffCell {
  hours: Record<string, (number | null)[]>
}
interface Replay {
  spot: [number, number]
  facing: number
  times: string[]
  cells: Cell[]
}
const load = (id: string): Replay => JSON.parse(readFileSync(new URL(`./data/surf-2026-12-replay/${id}.json`, import.meta.url), 'utf8')) as Replay

function handoffOf(r: Replay) {
  const cells = r.cells.filter((c) => (HANDOFF_KM as readonly number[]).includes(c.km))
  const h = pickHandoff(cells)
  if (h === null) throw new Error('no handoff')
  return { h, cell: cells[h.index] }
}

/** The face before (beach cell), after (handoff) and the cross-check at one hour, feet. */
function faces(id: string, time: string) {
  const r = load(id)
  const i = r.times.indexOf(time)
  if (i < 0) throw new Error(`${id} has no ${time}`)
  const at = { lat: r.spot[0], lon: r.spot[1] }
  /* The app's own factor here, no field reports (src/lib/beachFactorHere.ts). */
  const factor = factorHere(at, [])
  const shelf = shelfFactor(regionOf(at)?.id ?? null)
  const parts = (c: Cell): SeaPart[] => forecastSeaParts((n) => c.hours[n]?.[i] ?? null)
  const { cell } = handoffOf(r)
  const beach = r.cells.find((c) => c.km === 0) as Cell
  return {
    before: seaFaceFt(parts(beach), r.facing, factor) as number,
    after: seaFaceFt(parts(cell), r.facing, factor) as number,
    komar: komarFaceFt(parts(cell), r.facing, shelf) as number,
  }
}

const peak = (id: string, times: string[]) => {
  const all = times.map((t) => faces(id, t))
  const top = (k: 'before' | 'after' | 'komar') => Math.max(...all.map((f) => f[k]))
  return { before: top('before'), after: top('after'), komar: top('komar') }
}
const low = (id: string, times: string[]) => {
  const all = times.map((t) => faces(id, t))
  const bottom = (k: 'before' | 'after' | 'komar') => Math.min(...all.map((f) => f[k]))
  return { before: bottom('before'), after: bottom('after'), komar: bottom('komar') }
}

/* Row 1 is the buoy: no handoff, its own reading through the buoy line's step. Outer Banks Pier faces 65° (src/data/surfSpots.ts). */
const obxPier = { lat: 35.8855, lon: -75.5815 }
const nags = buoySeaParts({ waveM: 6.6 / FT, periodS: 7, fromDeg: 135 })
const nagsFt = seaFaceFt(nags, 65, factorHere(obxPier, [])) as number

const buoy = JSON.parse(readFileSync(new URL('./data/surf-2026-12-replay/44086-2026-12-14.json', import.meta.url), 'utf8')) as {
  rows: { utc: string; WVHT: number; APD: number; MWD: number; SwH: number; SwP: number; SwD: string; WWH: number; WWP: number; WWD: string }[]
}
const buoyFt = (utc: string) => {
  const r = buoy.rows.find((x) => x.utc === utc)
  if (r === undefined) throw new Error(`44086 has no ${utc}`)
  const split: BuoySplitIn = { swellM: r.SwH, swellS: r.SwP, swellFrom: r.SwD, windWaveM: r.WWH, windWaveS: r.WWP, windWaveFrom: r.WWD }
  return seaFaceFt(buoySeaParts({ waveM: r.WVHT, periodS: r.APD, fromDeg: r.MWD, split }), 65, factorHere(obxPier, [])) as number
}

/*
 * SIMPLE-8d-1c: Jwilly re-timed the Nags Head row to noon, the advisory's
 * first hour (7–8 ft from noon to midnight), and logs it close-low at 6.0.
 * "before" stays the 9 AM 6.6 ft @ 7 s reading the row used to score (3.5).
 */
const NAGS_NOON = '2026-12-14T17:00'
const nagsNoonParts = (() => {
  const r = buoy.rows.find((x) => x.utc === NAGS_NOON) as (typeof buoy.rows)[number]
  const split: BuoySplitIn = { swellM: r.SwH, swellS: r.SwP, swellFrom: r.SwD, windWaveM: r.WWH, windWaveS: r.WWP, windWaveFrom: r.WWD }
  return buoySeaParts({ waveM: r.WVHT, periodS: r.APD, fromDeg: r.MWD, split })
})()
const nagsNoonKomar = komarFaceFt(nagsNoonParts, 65, shelfFactor(regionOf(obxPier)?.id ?? null)) as number

const ROWS: { row: string; expect: [number, number]; got: { before: number; after: number; komar: number } }[] = [
  { row: 'Nags Head buoy 44086, 14 Dec noon (advisory 7–8 ft from noon), Outer Banks Pier', expect: [7, 8], got: { before: nagsFt, after: buoyFt(NAGS_NOON), komar: nagsNoonKomar } },
  { row: 'Kitty Hawk, Mon–Tue 14–15 Dec', expect: [5, 7], got: peak('kittyhawk', ['2026-12-14T15:00', '2026-12-14T18:00', '2026-12-15T15:00', '2026-12-15T18:00']) },
  { row: 'Bluff Beach, 13 Dec 4:39 PM', expect: [5, 7], got: faces('bluff', '2026-12-13T22:00') },
  { row: 'Sandbridge, 13 Dec 9:37 AM', expect: [0, 1], got: faces('sandbridge', '2026-12-13T14:00') },
  { row: 'Sandbridge, 15 Dec 6–9 AM', expect: [4, 5], got: peak('sandbridge', ['2026-12-15T11:00', '2026-12-15T12:00', '2026-12-15T13:00', '2026-12-15T14:00']) },
  /* Both times must read 2–3: the lower one is scored. */
  { row: '1st St Jetty, 12 Dec 3:08 PM and 13 Dec 9:12 AM', expect: [2, 3], got: low('vb1st', ['2026-12-12T20:00', '2026-12-13T14:00']) },
]

/** 0 when the band shares more than an end with the range, else the band widths between them. */
function stepsOff(centerFt: number, [lo, hi]: [number, number]): number {
  const [a, b] = surfBand(centerFt)
  if (Math.min(b, hi) - Math.max(a, lo) > 0) return 0
  const gap = b <= lo ? lo - b : a - hi
  return Math.max(0.01, gap) / (centerFt < 4 ? 1 : 2)
}

describe('SIMPLE-8d-1 truth replay', () => {
  it('gives Sandbridge and 1st St their own handoff cells, out of the beach cell they shared', () => {
    const sb = handoffOf(load('sandbridge'))
    const vb = handoffOf(load('vb1st'))
    const beach = load('sandbridge').cells[0].cell
    expect(load('vb1st').cells[0].cell).toEqual(beach)
    expect(sb.cell.cell).not.toEqual(beach)
    expect(vb.cell.cell).not.toEqual(beach)
    expect(sb.cell.cell).not.toEqual(vb.cell.cell)
  })

  it('reads the open sea 20–30 km out at every spot, where the model has stopped taking height off', () => {
    const km = Object.fromEntries(['sandbridge', 'vb1st', 'kittyhawk', 'obxpier', 'bluff'].map((id) => [id, handoffOf(load(id)).h.km]))
    expect(km).toEqual({ sandbridge: 25, vb1st: 30, kittyhawk: 30, obxpier: 25, bluff: 20 })
  })

  it('the 2× under-call is gone where the model was the cause: Kitty Hawk, Bluff and Sandbridge 15 Dec land inside, from one to two bands under', () => {
    for (const r of [ROWS[1], ROWS[2], ROWS[4]]) {
      expect(stepsOff(r.got.before, r.expect), `${r.row} before`).toBeGreaterThanOrEqual(1)
      expect(stepsOff(r.got.after, r.expect), `${r.row} after`).toBe(0)
    }
  })

  it('no row gets worse, and the table is what the report says', () => {
    for (const r of ROWS) expect(stepsOff(r.got.after, r.expect), r.row).toBeLessThanOrEqual(stepsOff(r.got.before, r.expect))
    const table = ROWS.map((r) => [r.row, `${r.expect[0]}–${r.expect[1]}`, r.got.before.toFixed(1), r.got.after.toFixed(1), r.got.komar.toFixed(1)])
    expect(table).toEqual([
      ['Nags Head buoy 44086, 14 Dec noon (advisory 7–8 ft from noon), Outer Banks Pier', '7–8', '3.5', '6.0', '7.7'],
      ['Kitty Hawk, Mon–Tue 14–15 Dec', '5–7', '2.8', '5.5', '6.9'],
      ['Bluff Beach, 13 Dec 4:39 PM', '5–7', '2.6', '4.8', '6.4'],
      ['Sandbridge, 13 Dec 9:37 AM', '0–1', '1.1', '1.6', '2.3'],
      ['Sandbridge, 15 Dec 6–9 AM', '4–5', '2.3', '4.2', '4.5'],
      ['1st St Jetty, 12 Dec 3:08 PM and 13 Dec 9:12 AM', '2–3', '1.4', '2.1', '2.3'],
    ])
  })

  it('the chart scales to the data the handoff brings (Section 1.6: no 3 ft top)', () => {
    expect(chartTopFt([ROWS[1].got.after, 5.9])).toBe(6)
    expect(chartTopFt([7.4])).toBe(8)
  })

  /*
   * 1ST ST JETTY (SIMPLE-8d-1b, 1.3). The replay scored 1st St at the VB
   * region's factor alone (0.83). The app never does: within 0.5 km of the
   * jetty it multiplies the jetty's own seed, 1.33 (src/core/jettyFactor.ts,
   * Surfline's cams 14 Nov 3:13 PM: jetty 2–3 while the open beach was 1–2;
   * the bar the jetty holds breaks a swell bigger than the open beach). At
   * that factor both named hours read 2–3: 12 Dec 3:08 PM 2.6, 13 Dec
   * 9:12 AM 2.1. The 12 and 13 Dec rows need at least 1.27 (2.0 / 1.58), so
   * the seed set on 14 Nov already holds them; no new factor was fitted.
   */
  it('1st St Jetty reads 2–3 at both hours at the factor the app uses there, and only there', () => {
    expect(jettyOf('vb-1st-street-jetty')?.sizeFactor).toBeCloseTo(4 / 3, 6)
    const vb = load('vb1st')
    expect(factorHere({ lat: vb.spot[0], lon: vb.spot[1] }, [])).toBeCloseTo(beachFactorAt({ lat: vb.spot[0], lon: vb.spot[1] }) * (4 / 3), 6)
    for (const t of ['2026-12-12T20:00', '2026-12-13T14:00']) expect(surfBand(faces('vb1st', t).after), t).toEqual([2, 3])
    /* Sandbridge and the OBX pier are open beaches: the region's factor, nothing more. */
    for (const id of ['sandbridge', 'obxpier', 'kittyhawk']) {
      const r = load(id)
      const at = { lat: r.spot[0], lon: r.spot[1] }
      expect(factorHere(at, []), id).toBe(beachFactorAt(at))
    }
  })

  /*
   * SANDBRIDGE 13 DEC, THE ROW LEFT OUT (1.3). Its facing (73°, from the
   * coastline, measurements/2026-11-10-spot-facing.md) against that hour's
   * swell: the parts come from 75–81°, 2–8° off, all of their energy in. No
   * exposure mask can take it down: nothing lies between Sandbridge and an
   * ENE sea. A Sandbridge factor small enough for 0–1 (under 1.0 / 1.60 =
   * 0.62) takes 15 Dec's 4.2 (a SE sea 61–62° off) to 2.6, out of its 4–5;
   * one at least 4.0 / 4.2 for 15 Dec keeps 13 Dec at 1–2. No one number
   * holds both, so none is set, and 13 Dec stays one end off.
   */
  it('Sandbridge 13 Dec: the swell is head-on, and no one Sandbridge factor holds both its rows', () => {
    const r = load('sandbridge')
    const { cell } = handoffOf(r)
    const i = r.times.indexOf('2026-12-13T14:00')
    const parts = forecastSeaParts((n) => cell.hours[n]?.[i] ?? null).filter((p) => (p.heightM as number) > 0.15)
    for (const p of parts) expect(angleApart(p.fromDeg as number, r.facing)).toBeLessThanOrEqual(8)
    const small = ROWS[3].got.after
    const big = ROWS[4].got.after
    const most = 1 / small
    const least = 4 / big
    expect(most).toBeLessThan(least)
  })

  /*
   * NAGS HEAD (1.1). The 7 s sea is not dropped: it is swell by its period
   * (seaKind: wind sea is under 6 s, and the size step drops no part by its
   * kind; only the chop rule reads the kind), and it is the whole of the
   * energy sum. What takes 6.6 ft to 3.5 is the period (0.70 at 7 s) and the
   * direction (SE, 70° off a pier facing 65°: √0.43 = 0.66), at OBX's 1.17.
   *
   * NDBC's own split at 14:00 UTC (9:00 AM, the reading on screen at 9:24:
   * tests/data/surf-2026-12-replay/44086-2026-12-14.json) is 2.0 m at 7.1 s
   * SE, named wind waves, beside a 0.3 m 10 s NE swell; through the same
   * step that is 3.7 ft, the buoy tile's own "≈ 3.7 ft at this beach". The
   * NWS 7–8 ft is the advisory for noon to midnight (VB and Currituck), when
   * 44086 rose from 2.8 m at 8 s to 5.5 m at 9.5 s: the step reads 6.0 at
   * noon (inside 7–8) and up to 13.4 by 5 PM. So the row sets a 9 AM
   * reading against a forecast for the afternoon; the beach at 9:24 AM has no
   * truth on file. Jwilly re-timed the row to noon (SIMPLE-8d-1c); not tuned.
   */
  it('Nags Head: the 7 s SE sea counts in full; the cut is its period and its angle, not a wind-sea drop', () => {
    expect(seaKind(7, 'wind')).toBe('swell')
    const one = partFaceFt(nags[0], 65, factorHere(obxPier, [])) as number
    expect(nags).toHaveLength(1)
    expect(nagsFt).toBeCloseTo(one, 9)
    expect(angleApart(135, 65)).toBe(70)
    expect(periodShare(7)).toBeCloseTo(0.699, 3)
    expect(Math.sqrt(partShare(70))).toBeCloseTo(0.658, 3)
    expect(nagsFt).toBeCloseTo(6.6 * (7 / 6) * periodShare(7) * Math.sqrt(partShare(70)), 9)
  })

  it("Nags Head: 44086's own split at 9 AM is the tile's 3.7 ft; the advisory's 7–8 is the afternoon's sea", () => {
    expect(buoyFt('2026-12-14T14:00').toFixed(1)).toBe('3.7')
    expect(buoyFt('2026-12-14T17:00').toFixed(1)).toBe('6.0')
    expect(stepsOff(buoyFt('2026-12-14T17:00'), [7, 8])).toBe(0)
    const window = buoy.rows.filter((r) => r.utc >= '2026-12-14T17:00' && r.utc <= '2026-12-15T05:00').map((r) => buoyFt(r.utc))
    expect(Math.max(...window).toFixed(1)).toBe('13.4')
  })

  /*
   * BLUFF BEACH (1.2): the handoff is open Caribbean. 20 km out along the
   * beach normal (45°), cell 9.542 N 82.125 W, NE of Isla Colón; every point
   * on the line from 0 to 50 km is a sea cell (the model answers each with a
   * wave height, so no land lies on it), and it holds 1.995 m of the line's
   * farthest 2.232. The sea there is 2.1 m at 7 s from 50°, 5° off: 4.8 ft,
   * band 4–6, inside 5–7. At Surfline's 9 s the period share would be 0.91
   * for 7 s's 0.70 (6.3 ft); the model's cell says 7 s, and that is what we
   * read.
   */
  it('Bluff Beach: the handoff is open water NE of the islands, and the row is inside', () => {
    const r = load('bluff')
    const { h, cell } = handoffOf(r)
    expect(h.km).toBe(20)
    expect([cell.cell.lat.toFixed(3), cell.cell.lon.toFixed(3)]).toEqual(['9.542', '-82.125'])
    expect(r.cells.every((c) => c.meanHsM !== null && c.meanHsM > 0)).toBe(true)
    expect(stepsOff(ROWS[2].got.after, ROWS[2].expect)).toBe(0)
  })

  /*
   * THE BATCH'S PASS LINE, MET (SIMPLE-8d-1c): 5 of 6. Inside: Nags Head
   * (re-timed to noon, close-low: 6.0 against 7–8, its band sharing the low
   * end), Kitty Hawk, Bluff, Sandbridge 15 Dec, 1st St. Out: Sandbridge 13 Dec,
   * one end off (no factor holds both Sandbridge rows, above).
   */
  it('5 of 6 rows inside, none off by more than one band', () => {
    const steps = ROWS.map((r) => stepsOff(r.got.after, r.expect))
    expect(steps.filter((s) => s === 0).length).toBeGreaterThanOrEqual(5)
    expect(Math.max(...steps)).toBeLessThanOrEqual(1)
  })

  it('which rows: Nags Head close-low at 6.0, Sandbridge 13 Dec the one out by an end', () => {
    const steps = ROWS.map((r) => stepsOff(r.got.after, r.expect))
    expect(steps.map((s) => s === 0)).toEqual([true, true, true, false, true, true])
    expect(steps[3]).toBeLessThanOrEqual(0.01)
    const nagsRow = ROWS[0]
    expect(nagsRow.got.after.toFixed(1)).toBe('6.0')
    expect(nagsRow.got.after).toBeLessThan(nagsRow.expect[0])
  })
})
