/*
 * THE HANDOFF CELL (SIMPLE-8d-1, Section 1.3/1.4). Where the wave model's sea
 * is handed to the beach step.
 *
 * WHY. measurements/2026-12-12-big-swell.md: src/lib/useSurfSea.ts read the
 * sea in the beach's own coastal grid cell, where the model has already
 * dissipated the swell: 20–35 km out the same run held 2–3× the height
 * (Kitty Hawk 15 Dec, swell 3.8 ft at the beach cell, 12.1 ft 35 km out), and
 * Sandbridge and VB 1st St shared ONE cell. Bluff Beach's cell sat among the
 * Bocas islands. The beach step (src/core/surfTransform.ts seaFaceFt, the
 * same one the buoy line uses) was then working on half a sea.
 *
 * THE RULE, all computed here, never a hand-typed list:
 *
 *   candidates  points along the beach's normal (its seaward facing) at
 *               HANDOFF_KM, each rounded to HANDOFF_DECIMALS (nothing finer
 *               leaves the phone; the forecast edge snaps them coarser)
 *   sea         the model answers each with its own grid cell; a cell with
 *               no wave height is land (or masked as land). Cells repeated
 *               along the line count once, at the nearest distance
 *   clear line  walking out from the beach: the cells before the first sea
 *               cell are the coast itself; a land cell AFTER sea is an island
 *               or a headland on the line, and nothing past it has a clear
 *               line to the spot
 *   off land    a cell qualifies only if the cell shoreward of it on the line
 *               is sea too: the first sea cell borders the coast (in a bay, a
 *               lagoon, half on land) and is never the handoff
 *   deep        deeper than half a wavelength is where the bottom stops
 *               taking height off the swell. The phone holds no bathymetry,
 *               so the model, which does, is asked: a cell is deep enough
 *               when it holds at least 1 − HANDOFF_SETTLED of the height of
 *               the farthest sea cell on the clear line (by each cell's mean
 *               wave height over the answer): the shelf has stopped taking
 *               height off. The nearest such cell is the handoff. (A
 *               next-cell-out test was tried first and stopped on a plateau:
 *               Kitty Hawk's 15 km cell, 1.48 m against 2.00 m at 40 km,
 *               tests/data/surf-2026-12-replay/kittyhawk.json.)
 *   none        only the coast's cell is sea: that cell; no sea at all: null
 *               (the beach cell stays)
 *
 * Per spot: every spot walks its own normal, so Sandbridge (73°) and 1st St
 * (80°) get their own cells even where their beach cells are one.
 */
import { destinationPoint, type LatLon } from './geo.ts'

export const HANDOFF_KM = [5, 10, 15, 20, 25, 30, 35, 40] as const
export const HANDOFF_DECIMALS = 2
/** A cell within this share of the farthest open cell's height counts as settled: deep water. */
export const HANDOFF_SETTLED = 0.1

const round = (v: number) => Number(v.toFixed(HANDOFF_DECIMALS))

/** The points asked, along the beach's normal, each to HANDOFF_DECIMALS. */
export function handoffCandidates(spot: LatLon, facingDeg: number): LatLon[] {
  return HANDOFF_KM.map((km) => {
    const p = destinationPoint(spot, facingDeg, km * 1000)
    return { lat: round(p.lat), lon: round(p.lon) }
  })
}

/** One candidate as the model answered it: its grid cell (the answer's own coordinate, else the one asked) and its mean wave height, metres; null: no sea in the cell. */
export interface HandoffCell {
  km: number
  cell: LatLon
  meanHsM: number | null
}

export interface Handoff {
  /** Index into the candidates as given. */
  index: number
  km: number
  cell: LatLon
  why: 'settled' | 'coast only'
}

/** The mean of a series' finite values, null when it has none above 0 (no sea). */
export function meanSea(values: readonly (number | null)[] | undefined): number | null {
  const ok = (values ?? []).filter((v): v is number => v !== null && Number.isFinite(v))
  if (ok.length === 0 || !ok.some((v) => v > 0)) return null
  return ok.reduce((m, v) => m + v, 0) / ok.length
}

export function pickHandoff(cells: readonly HandoffCell[]): Handoff | null {
  /* One entry per grid cell, the nearest distance kept, in order out from the beach. */
  const seen = new Set<string>()
  const line: { i: number; c: HandoffCell }[] = []
  cells.forEach((c, i) => {
    const k = `${c.cell.lat.toFixed(3)},${c.cell.lon.toFixed(3)}`
    if (seen.has(k)) return
    seen.add(k)
    line.push({ i, c })
  })
  line.sort((a, b) => a.c.km - b.c.km)
  /* The clear run: from the first sea cell to the last before land. */
  const first = line.findIndex((e) => e.c.meanHsM !== null)
  if (first < 0) return null
  let end = first
  while (end + 1 < line.length && line[end + 1].c.meanHsM !== null) end += 1
  const run = line.slice(first, end + 1)
  const pick = (e: { i: number; c: HandoffCell }, why: Handoff['why']): Handoff => ({ index: e.i, km: e.c.km, cell: e.c.cell, why })
  /* run[0] borders the coast: never the handoff while open water lies beyond it. */
  if (run.length === 1) return pick(run[0], 'coast only')
  const open = run.slice(1)
  const far = open[open.length - 1].c.meanHsM as number
  const settled = open.find((e) => (e.c.meanHsM as number) >= far * (1 - HANDOFF_SETTLED))
  return pick(settled ?? open[open.length - 1], 'settled')
}
