/*
 * ONE BUOY, IN ONE LINE AND ITS PARTS (Batch H, Section 1.6): where it is,
 * when it read, the whole sea (height, period, the direction it comes from),
 * and, when NDBC's spectral file has them, the swell and the wind waves
 * apart. Only what the file has: a missing part is left out, never filled.
 */
import type { BuoyReading } from './buoy.ts'
import { compass, metresToFeet } from './tideWords.ts'
import { buoyParts } from '../core/surfReads.ts'

type Ok = Extract<BuoyReading, { status: 'ok' }>

const ft = (m: number) => `${metresToFeet(m).toFixed(1)} ft`

/** "Cape Henry, VA · 44099 · 23 km". */
export function buoyName(b: Ok): string {
  const name = b.buoy.name.replace(/\s*\(\d+\)\s*$/, '').trim()
  return `${name === '' ? 'Buoy' : name} · ${b.buoy.id} · ${Math.round(b.buoy.km)} km`
}

/** "2.3 ft · 8 s · from ESE". */
export function buoySea(b: Ok): string {
  return [ft(b.waveM), b.periodS === null ? null : `${Math.round(b.periodS)} s`, b.fromDeg === null ? null : `from ${compass(b.fromDeg)}`].filter((x) => x !== null).join(' · ')
}

/*
 * The split by the app's one naming (SIMPLE-7, S2.2: src/core/surfReads.ts
 * buoyParts, the Buoys card's and the Surf page's): NDBC's "wind waves" of
 * 6 s or more are short-period swell, never "wind waves"; biggest first.
 */
/** "short-period swell 4.9 ft 8 s SE · swell 0.3 ft 11 s E", or null when the file split nothing. */
export function buoySplit(b: Ok): string | null {
  if (b.split === null) return null
  const out = buoyParts(b.split).map((p) => `${p.name.toLowerCase()} ${p.ft.toFixed(1)} ft${p.periodS === null ? '' : ` ${Math.round(p.periodS)} s`}${p.fromDeg === null ? '' : ` ${compass(p.fromDeg)}`}`)
  return out.length === 0 ? null : out.join(' · ')
}
