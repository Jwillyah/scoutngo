/*
 * THE BUOYS PAGE v2's WORDS AND ROWS (Batch N, Section 4; src/components/BuoysPageV2.tsx).
 * The arithmetic is in src/core/swellTravel.ts; this only says it.
 */
import { buoyAge, type BuoyBoard } from '../core/buoyBoard.ts'
import type { LatLon } from '../core/geo.ts'
import { swellTravel, type SwellTravel } from '../core/swellTravel.ts'
import { formatClock } from '../core/timezone.ts'
import { buoyCalled } from '../core/stationNames.ts'
import type { BuoyReading } from './buoy.ts'
import { compass, metresToFeet } from './tideWords.ts'
import { formatTemperature, type Units } from './units.ts'

export type OkBuoy = Extract<BuoyReading, { status: 'ok' }>

/** The readings the board shows; none while it is not showing data. */
export const boardReadings = (board: BuoyBoard<OkBuoy>): OkBuoy[] => (board.kind === 'data' ? board.readings : [])

/*
 * THE PANEL'S HEADLINE WORDS for a board that is not showing data (SIMPLE-5
 * addendum 5, F2): one line, never two. The Surf page's Buoys tab heading
 * says the same words from the same board.
 */
export function boardWords(board: BuoyBoard<OkBuoy>): string | null {
  if (board.kind === 'loading') return 'Asking the nearest buoys…'
  if (board.kind === 'timeout') return 'Buoys didn’t answer'
  if (board.kind === 'none') return board.reason
  return null
}

/** One buoy's reading, every value named: "2.3 ft · 5 s · from ENE"; a value the buoy did not send is a dash, never a zero. */
export function readingLine(b: OkBuoy, units: Units): string {
  return [waveHeight(b.waveM, units), b.periodS === null ? 'period —' : `${Math.round(b.periodS)} s`, b.fromDeg === null ? 'from —' : `from ${compass(b.fromDeg)}`].join(' · ')
}

/** The water read this far from the waves gets its own age. */
const WATER_OWN_AGE_MS = 30 * 60_000

/** "water 57°F · 11:26 AM, 35 min ago"; the water's own age when it read at another time; "water —" where the buoy sent none. */
export function readingWhen(b: OkBuoy, units: Units, timeZone: string, now: Date): string {
  const w = b.water ?? null
  const own = w !== null && Math.abs(w.at.getTime() - b.at.getTime()) >= WATER_OWN_AGE_MS
  const water = w === null ? 'water —' : `water ${formatTemperature(w.c, units.temperature)}${own ? ` (${buoyAge(w.at, now)})` : ''}`
  return `${water} · ${formatClock(b.at, timeZone, units.clock)}, ${buoyAge(b.at, now)}`
}

/** A wave height in the chosen system: "2.3 ft", "0.7 m". A dash where it is not known. */
export function waveHeight(m: number | null, units: Units): string {
  if (m === null || !Number.isFinite(m)) return '—'
  return units.distance === 'ft' ? `${metresToFeet(m).toFixed(1)} ft` : `${m.toFixed(1)} m`
}

/** "Cape Henry" from "Cape Henry, VA (147)"; the number when the name is empty. */
export function shortBuoyName(b: OkBuoy): string {
  const n = b.buoy.name.replace(/\s*\(\d+\)\s*$/, '').replace(/,\s*[A-Z]{2}$/, '').trim()
  return n === '' ? `Buoy ${b.buoy.id}` : n
}

/*
 * THE MAP'S PILL SAYS WHICH BUOY BY NAME (SIMPLE-8, 3.4 leftovers, 10 Dec:
 * the Buoys map's pills read "44099 · 2.3 ft · 8 s"; the rows already said
 * "Cape Henry"). "Cape Henry buoy · 2.3 ft · 8 s"; the number only where the
 * buoy has no name, "Buoy 44099 · 2.3 ft".
 */
export function buoyPillText(b: OkBuoy, units: Units): string {
  const name = buoyCalled(shortBuoyName(b), b.buoy.id)
  return [name, waveHeight(b.waveM, units), b.periodS === null ? null : `${Math.round(b.periodS)} s`].filter((x) => x !== null).join(' · ')
}

/** "~40 min", "~1 h 25 min". */
export function travelWords(minutes: number): string {
  const m = Math.round(minutes)
  if (m < 60) return `~${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r === 0 ? `~${h} h` : `~${h} h ${r} min`
}

export interface BuoyRow {
  b: OkBuoy
  leg: SwellTravel
}

/** The buoys that read, each with its leg to the spot, in the order they came (nearest first). */
export const buoyRows = (buoys: BuoyReading[] | null, venue: LatLon): BuoyRow[] =>
  (buoys ?? []).filter((b): b is OkBuoy => b.status === 'ok').map((b) => ({ b, leg: swellTravel(b.buoy.at, venue, b.periodS, b.fromDeg) }))

/**
 * The buoy the forecast uses (Batch TRUTH, Section 2): the first of the rows,
 * the one src/lib/buoy.ts latestBuoyWaves hands the surf forecast (44099 at
 * Virginia Beach), not the biggest reading (on 12 Nov that was Duck's,
 * further south and not the water the forecast leans on). The others stay as
 * rows.
 */
export function headlineRow(rows: BuoyRow[]): BuoyRow | null {
  return rows[0] ?? null
}
