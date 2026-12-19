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
 *           (src/core/surfTransform.ts seaFaceFt), at the region's factor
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
import { surfBand } from '../src/core/surfCall.ts'
import { chartTopFt } from '../src/core/surfRange.ts'
import { HANDOFF_KM, pickHandoff, type HandoffCell } from '../src/core/surfHandoff.ts'
import { komarFaceFt, shelfFactor } from '../src/core/surfKomar.ts'
import { buoySeaParts, forecastSeaParts, seaFaceFt, type SeaPart } from '../src/core/surfTransform.ts'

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
  const factor = beachFactorAt(at)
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
const nagsFt = seaFaceFt(nags, 65, beachFactorAt(obxPier)) as number
const nagsKomar = komarFaceFt(nags, 65, shelfFactor(regionOf(obxPier)?.id ?? null)) as number

const ROWS: { row: string; expect: [number, number]; got: { before: number; after: number; komar: number } }[] = [
  { row: 'Nags Head buoy 6.6 ft @ 7 s SE, 14 Dec 9:24 AM, Outer Banks Pier', expect: [7, 8], got: { before: nagsFt, after: nagsFt, komar: nagsKomar } },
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
      ['Nags Head buoy 6.6 ft @ 7 s SE, 14 Dec 9:24 AM, Outer Banks Pier', '7–8', '3.5', '3.5', '5.2'],
      ['Kitty Hawk, Mon–Tue 14–15 Dec', '5–7', '2.8', '5.5', '6.9'],
      ['Bluff Beach, 13 Dec 4:39 PM', '5–7', '2.6', '4.8', '6.4'],
      ['Sandbridge, 13 Dec 9:37 AM', '0–1', '1.1', '1.6', '2.3'],
      ['Sandbridge, 15 Dec 6–9 AM', '4–5', '2.3', '4.2', '4.5'],
      ['1st St Jetty, 12 Dec 3:08 PM and 13 Dec 9:12 AM', '2–3', '1.1', '1.6', '2.3'],
    ])
  })

  it('the chart scales to the data the handoff brings (Section 1.6: no 3 ft top)', () => {
    expect(chartTopFt([ROWS[1].got.after, 5.9])).toBe(6)
    expect(chartTopFt([7.4])).toBe(8)
  })

  /*
   * THE BATCH'S PASS LINE, NOT YET MET (Jwilly to decide; docs/design/surf-transform.md
   * "Open"). Inside: Kitty Hawk, Bluff, Sandbridge 15 Dec. 1st St's 13 Dec
   * hour and Sandbridge 13 Dec read the same sea 25 min apart and want 2–3
   * and 0–1. The Nags Head buoy row needs 7–8 from a 7 s SE sea 70° off the
   * pier's facing: the beach step gives 3.5, Komar after the facing window 5.2.
   * `fails` flips the day the line is met.
   */
  it.fails('5 of 6 rows inside, none off by more than one band', () => {
    const steps = ROWS.map((r) => stepsOff(r.got.after, r.expect))
    expect(steps.filter((s) => s === 0).length).toBeGreaterThanOrEqual(5)
    expect(Math.max(...steps)).toBeLessThanOrEqual(1)
  })
})
