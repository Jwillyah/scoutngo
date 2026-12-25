/*
 * THE RECORD'S SURF, ANCHORED AS THE PHONE IS (SIMPLE-8d-2i, 4). The record
 * freezes the surf call by the app's own rangeHourAt (scripts/record/
 * freeze.ts); the phone's call leans to the live buoy, and from 8d-2i is
 * anchored to it for 12 h (src/core/surfAnchor.ts). A lead frozen without
 * the buoy is a call no phone showed. This reads the spot's nearest buoy
 * from NDBC's realtime2 text (src/core/accuracy.ts parseNdbcWaves, the same
 * reader the truth script uses) with its spectral split where the .spec file
 * has the same reading (api/buoy.ts parseSpec, what /api/buoy hands the
 * phone), and hands back the lean the phone would take at `now`; null when
 * the buoy said nothing fresh.
 */
import { parseNdbcWaves } from '../core/accuracy.ts'
import type { SpotStats } from '../core/spotSkill.ts'
import type { SurfLean } from '../core/surfNowcast.ts'
import type { BuoyPick, BuoyReading, BuoySplit } from './buoy.ts'
import { buoyLean } from './surfPageData.ts'
import type { Hourly } from './tideSheetData.ts'

/** The spectral split of a reading, as api/buoy.ts parseSpec gives it ("2026-12-24T17:26:00Z"). */
export type SpecSplit = BuoySplit & { at: string }

/** The newest reading in an NDBC realtime2 text file, as the app's reading, its split when `spec` is the same reading; null when there is none. */
export function readingFromNdbc(pick: BuoyPick, txt: string | null, spec: SpecSplit | null = null): Extract<BuoyReading, { status: 'ok' }> | null {
  if (txt === null) return null
  const newest = parseNdbcWaves(txt).sort((a, b) => b.at.getTime() - a.at.getTime())[0]
  if (newest === undefined) return null
  const same = spec !== null && Date.parse(spec.at) === newest.at.getTime()
  const split = same ? { swellM: spec.swellM, swellS: spec.swellS, swellFrom: spec.swellFrom, windWaveM: spec.windWaveM, windWaveS: spec.windWaveS, windWaveFrom: spec.windWaveFrom } : null
  return { status: 'ok', buoy: pick, at: newest.at, waveM: newest.waveM, periodS: newest.periodS, fromDeg: newest.fromDeg, split }
}

/** The lean the phone would take at `now` from this buoy text; null with no fresh reading. */
export function recordSurfLean(marine: Hourly, wind: Hourly | null, pick: BuoyPick | null, txt: string | null, spec: SpecSplit | null, facing: number | null, stats: SpotStats, factor: number, now: Date): SurfLean | null {
  const b = pick === null ? null : readingFromNdbc(pick, txt, spec)
  return b === null ? null : buoyLean(marine, wind, b, facing, stats, factor, now.getTime())
}
