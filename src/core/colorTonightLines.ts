/*
 * COLOR TONIGHT, SAID WHERE PEOPLE LOOK (Batch SIMPLE-7, S2.9; 7 Dec sunset).
 *
 * At 4:20–4:41 PM the Virginia Beach oceanfront cams showed a pink and peach
 * band over the ocean to the east, the sun lighting the sky opposite it (the
 * Belt of Venus), better than the WSW view inland. "Color tonight" (the best
 * spot map, src/core/bestSky.ts) had already called it at 4:53: "Best: Rudee
 * Inlet · 10 mi E · Good · faces away from the sun · color 4:41–5:03". Two
 * lines read THAT computation; neither is a second engine:
 *
 *   pinkOverOcean   "Pink over the ocean to the E · 4:35–5:05", its own line
 *                   (never in the headline's subline). Only when all hold:
 *                     - Color tonight's score at the spot has the opposite
 *                       sky's glow (ScoredPoint.glow > 0: the light gets in
 *                       from the sun's side, and cloud was SEEN by the
 *                       satellite or a station, Batch LIVE 8.1);
 *                     - the low cloud over that opposite sky under
 *                       PINK_LOW_MAX (ScoredPoint.oppositeLow);
 *                     - the spot's beach faces that opposite sky
 *                       (src/core/afterglow.ts facesOpposite).
 *                   The window: the minutes the sun stands between PINK_SUN_HIGH
 *                   and PINK_SUN_LOW, worked out from suncalc, never a model's.
 *
 *   betterAt        "Better at Rudee Inlet · 10 mi E · Good", when Color
 *                   tonight's best spot is at least one step (src/core/skyStep.ts)
 *                   above the call where you are, and further than BETTER_FROM_KM.
 */
import { getPosition } from 'suncalc'
import { facesOpposite } from './afterglow.ts'
import { BETTER_FROM_KM, distanceWords, type ColorWord, type RankedSpot, type ScoredPoint } from './bestSky.ts'
import { BEST_WORD } from './bestSkyWords.ts'
import { compassPoint8 } from './field.ts'
import { distanceMeters, type LatLon } from './geo.ts'
import type { SkyStep } from './skyStep.ts'

/** The pink band shows from the sun this high (degrees, apparent)… */
export const PINK_SUN_HIGH = 2
/** …until it is this low: civil dusk (or from civil dawn at sunrise). */
export const PINK_SUN_LOW = -6
/** Low cloud over the opposite sky under this, per cent. */
export const PINK_LOW_MAX = 30

/** The Color tonight word on the call's 5-step scale (bestSkyWords.ts BEST_WORD: Likely is Good, Possible Some color). Little spans 1–2: its top, 2. */
export const BEST_STEP: Record<ColorWord, SkyStep> = { Likely: 4, Possible: 3, Little: 2 }

/** The minutes, by the minute, the sun's apparent height is within [low, high] around the event (±90 min). Null when it never is. */
export function sunBetween(event: Date, at: LatLon, high: number, low: number): { from: Date; to: Date } | null {
  let from: Date | null = null
  let to: Date | null = null
  for (let m = -90; m <= 90; m += 1) {
    const t = new Date(event.getTime() + m * 60_000)
    const deg = getPosition(t, at.lat, at.lon).altitude
    if (deg <= high && deg >= low) {
      if (from === null) from = t
      to = t
    }
  }
  return from === null || to === null ? null : { from, to }
}

export interface PinkIn {
  event: Date
  /** Color tonight's scored point at the spot (kept by the page, src/lib/bestSkyKept.ts); null when the page has not been read. */
  here: ScoredPoint | null
  /** The spot's beach facing, degrees; null inland. */
  facing: number | null
  at: LatLon
  now: Date
}

export interface PinkLine {
  text: string
  from: Date
  to: Date
}

/** The pink over the ocean, or null. `span` writes the window ("4:35–5:05"). */
export function pinkOverOcean(p: PinkIn, span: (from: Date, to: Date) => string): PinkLine | null {
  if (p.here === null || p.facing === null) return null
  if (!(p.here.glow > 0) || p.here.blocked) return null
  const low = p.here.oppositeLow
  if (low == null || !(low < PINK_LOW_MAX)) return null
  const sunAz = getPosition(p.event, p.at.lat, p.at.lon).azimuth
  if (!facesOpposite(p.facing, sunAz)) return null
  const w = sunBetween(p.event, p.at, PINK_SUN_HIGH, PINK_SUN_LOW)
  if (w === null || w.to.getTime() < p.now.getTime()) return null
  return { text: `Pink over the ocean to the ${compassPoint8(p.facing)} · ${span(w.from, w.to)}`, from: w.from, to: w.to }
}

/** "Better at Rudee Inlet · 10 mi E · Good", or null. `hereStep`: the call's step where you are (null: no call, nothing said). */
export interface BetterAt {
  text: string
  id: string
  name: string
  /** "9 mi NE": straight-line distance and 16-point bearing from you (src/core/bestSky.ts distanceWords). */
  distance: string
  /** "Good". */
  word: string
}

export function betterAt(ranked: readonly RankedSpot[], hereStep: SkyStep | null, from: LatLon, miles: boolean): BetterAt | null {
  if (hereStep === null) return null
  const best = ranked.find((r) => r.word !== 'Little')
  if (best === undefined) return null
  if (distanceMeters(from, best.spot.at) / 1000 < BETTER_FROM_KM) return null
  if (BEST_STEP[best.word] < hereStep + 1) return null
  const distance = distanceWords(from, best.spot.at, miles)
  return { text: `Better at ${best.spot.name} · ${distance} · ${BEST_WORD[best.word]}`, id: best.spot.id, name: best.spot.name, distance, word: BEST_WORD[best.word] }
}

/*
 * THE HEADLINE NAMES THE BETTER SPOT (SIMPLE-8d-2c 2.2; truth 22 Dec: "Flat"
 * in big type with "Good at Ft Story" under it). When a nearby spot beats
 * here (betterAt's own rule), the headline says both: "Flat here · Good 9 mi
 * NE at Ft Story". Otherwise the call's word alone, as before.
 */
export function betterHeadline(hereWord: string, better: BetterAt | null): string {
  return better === null ? hereWord : `${hereWord} here · ${better.word} ${better.distance} at ${better.name}`
}
