/*
 * THE MODEL TIDE ON THE PHONE (TIDES-1 2 and 4). Where no NOAA station is
 * within MODEL_TIDE_KM, the tide is EOT20's (src/core/eot20Tile.ts), summed
 * here by src/core/tidePredict.ts: highs, lows and a curve, said "Model tide ·
 * EOT20 · ±15 min" on every screen and never shown as a station.
 *
 * NOTHING ABOUT THE SPOT LEAVES THE PHONE. The phone asks this app's own
 * origin for a 5 degree tile (/tides/eot20/<box>.bin), the same file for
 * everyone in that box; the node is picked and the tide computed here.
 *
 * OFFLINE. The node's 17 constants are saved on the phone with the spot
 * (localStorage, like a saved forecast): a tide is astronomy, so once a spot
 * has its node the tide is worked out for any day with no signal at all.
 */
import type { LatLon } from '../core/geo.ts'
import { distanceMeters } from '../core/geo.ts'
import { Eot20Grid, eot20NodeFor, eot20TilesFor, parseEot20Tile } from '../core/eot20Tile.ts'
import { tideSeries, tideTurns, type Constituent } from '../core/tidePredict.ts'
import type { TideExtreme, TideSample } from '../core/tide.ts'
import { EOT20_CHECKS } from '../data/eot20Checks.ts'
import { MODEL_TIDE_KM } from '../core/modelTide.ts'

const FT_PER_M = 3.28084
const DAY = 86_400_000
/** The days worked out around the day asked: the day before, and a week on. */
export const MODEL_DAYS_BEFORE = 1
export const MODEL_DAYS_AFTER = 8
/** The curve's step: the screens draw it at 15 minutes. */
export const MODEL_CURVE_MINUTES = 15
export const EOT20_KEY = 'scoutngo-eot20-node|'

/**
 * TIDES-1 3: a station that failed the check against NOAA keeps its area to
 * NOAA only (src/data/eot20Checks.ts): no model tide within MODEL_TIDE_KM of
 * one. Where it passed, or where no station was checked, the model may show.
 */
export function eot20Allowed(at: LatLon): boolean {
  return !EOT20_CHECKS.some((c) => !c.pass && distanceMeters(at, { lat: c.lat, lon: c.lon }) <= MODEL_TIDE_KM * 1000)
}

export const eot20Covered = (at: LatLon): boolean => eot20TilesFor(at).length > 0 && eot20Allowed(at)

interface SavedNode {
  v: 1
  node: LatLon
  c: [string, number, number][]
}

const keyOf = (at: LatLon) => `${EOT20_KEY}${at.lat.toFixed(4)},${at.lon.toFixed(4)}`

export function savedNode(at: LatLon): Constituent[] | null {
  try {
    const raw = localStorage.getItem(keyOf(at))
    if (raw === null) return null
    const s = JSON.parse(raw) as SavedNode
    if (s.v !== 1 || !Array.isArray(s.c) || s.c.length === 0) return null
    return s.c.map(([name, amp, phase]) => ({ name, amp, phase }))
  } catch {
    return null
  }
}

function saveNode(at: LatLon, node: LatLon, cs: readonly Constituent[]): void {
  try {
    const s: SavedNode = { v: 1, node, c: cs.map((c) => [c.name, c.amp, c.phase]) }
    localStorage.setItem(keyOf(at), JSON.stringify(s))
  } catch {
    /* A full or blocked store: the tile is asked again next time. */
  }
}

const tileAsks = new Map<string, Promise<ArrayBuffer | null>>()
function tileBytes(name: string): Promise<ArrayBuffer | null> {
  const had = tileAsks.get(name)
  if (had !== undefined) return had
  const p = fetch(`/tides/eot20/${name}.bin`)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null)
    .then((b) => {
      if (b === null) tileAsks.delete(name)
      return b
    })
  tileAsks.set(name, p)
  return p
}

/** The spot's node constants: saved on the phone, else from its tiles. Null where the tiles have no node for it, or a tile did not come. */
export async function eot20Constituents(at: LatLon, facingDeg: number | null): Promise<Constituent[] | null> {
  const saved = savedNode(at)
  if (saved !== null) return saved
  const names = eot20TilesFor(at)
  if (names.length === 0) return null
  const bytes = await Promise.all(names.map(tileBytes))
  if (bytes.some((b) => b === null)) return null
  let grid: Eot20Grid
  try {
    grid = new Eot20Grid(bytes.map((b) => parseEot20Tile(b as ArrayBuffer)))
  } catch {
    /* Not a tile (a proxy's page, a cut answer): asked again next time, never a wrong tide. */
    for (const n of names) tileAsks.delete(n)
    return null
  }
  const node = eot20NodeFor(grid, at, facingDeg)
  if (node === null) return null
  saveNode(at, node.at, node.constituents)
  return node.constituents
}

/** The model's highs and lows (feet about mean sea level, never a depth) and its curve, around `day`. */
export function modelTideDays(cs: readonly Constituent[], day: Date): { extremes: TideExtreme[]; curve: TideSample[] } {
  const start = new Date(day.getTime() - MODEL_DAYS_BEFORE * DAY)
  const end = new Date(day.getTime() + MODEL_DAYS_AFTER * DAY)
  const extremes = tideTurns(cs, start, end).map((t) => ({ at: t.at, feet: Math.round(t.metres * FT_PER_M * 100) / 100, kind: t.kind }))
  const curve = tideSeries(cs, start, end, MODEL_CURVE_MINUTES).map((s) => ({ at: new Date(s.t), feet: s.m * FT_PER_M }))
  return { extremes, curve }
}
