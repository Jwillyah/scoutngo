/*
 * THE NEXT HOURS ANCHORED TO THE BUOY (SIMPLE-8d-2i, 4; 24 Dec 12:50, the
 * gale day at Virginia Beach). The Cape Henry buoy read 10.5 ft at 11 s, "≈
 * 5.0 ft at this beach" on our own buoy card, and the headline said 6–8 ft;
 * Surfline and the cams had 4–6. The lean (src/core/surfNowcast.ts) held the
 * buoy to a foot (LEAN_CAP_FT) because its sea at the beach was not all swell
 * under the gale, so a buoy two feet under the forecast moved the call one.
 *
 * The anchor: when the buoy is fresh (under ANCHOR_MAX_AGE_MS) and measures
 * the same swell the forecast has (its period within ANCHOR_PERIOD_S of the
 * forecast swell's at its hour), the range is blended toward the buoy's own
 * height at this beach (src/core/spotSkill.ts buoyFaceFt, the number the buoy
 * card prints): weight 1 at the reading, falling in a straight line to 0 at
 * ANCHOR_FADE_MS after it, no cap. With a different sea at the buoy (its
 * period further off), a stale reading, or any of anchorHolds' other
 * conditions unmet, the lean stays as it was.
 *
 * Arithmetic only; src/lib/surfPageData.ts buoyLean applies it.
 */
import { DISAGREE_FT, type SurfLean } from './surfNowcast.ts'

const HOUR = 3_600_000

/** The buoy is fresh enough to anchor to: under this old at now. */
export const ANCHOR_MAX_AGE_MS = 2 * HOUR
/** Its period and the forecast swell's at its hour agree within this, seconds. */
export const ANCHOR_PERIOD_S = 3
/** The weight falls from 1 at the reading to 0 this long after it. */
export const ANCHOR_FADE_MS = 12 * HOUR
/** The hours "How we got this" names as nudged. */
export const ANCHOR_SAID_H = 6

export interface SurfAnchorOf {
  /** The buoy said as the pages say it ("Cape Henry buoy"). */
  called: string
  /** The buoy's height at this beach, feet. */
  faceFt: number
}

/** Another fresh buoy further than this from the anchor buoy's face here, feet: no one measurement to anchor to (src/core/surfNowcast.ts DISAGREE_FT). */
export const ANCHOR_AGREE_FT = DISAGREE_FT
/*
 * The share of the buoy's sea heading for this beach (src/core/surfTransform.ts
 * seaReach) it needs to speak for it. In the truth replays the swell-led
 * readings it must keep out (13-14 Nov at VB, 44099's sea going out of the
 * bay) carry 0.01 or less; 44086's SE sea at Kitty Hawk on 14 Dec, 0.47.
 */
export const ANCHOR_REACH = 0.25

export interface AnchorIn {
  /** Now less the reading's time, ms. */
  ageMs: number
  /** The buoy's dominant period (NDBC DPD), s. */
  buoyPeriodS: number | null
  /** The forecast swell's period at the reading's hour, s. */
  forecastPeriodS: number | null
  /** No wind sea dominates the buoy's sea at this beach (src/core/surfTransform.ts windSeaDominates is false). */
  swellLed: boolean
  /** seaReach of the buoy's sea at this beach, 0 to 1; null when not known. */
  reach: number | null
  /** The buoy's face here, feet. */
  faceFt: number
  /** The other fresh buoys' faces here, feet. */
  othersFt: readonly number[]
}

/*
 * Whether a buoy reading anchors the next hours. The batch's two conditions,
 * fresh and its period within ANCHOR_PERIOD_S of the forecast swell's, and
 * three more the truth replays hold it to, each a day the uncapped anchor
 * called wrong: its sea at the beach is swell, not a wind sea (16 Nov 10:50,
 * 1st St Jetty, a 5.6 s NE wind sea read 2.1 ft and the beach was knee to
 * thigh: tests/surfNoBoundary.test.ts); most of its sea heads for this beach
 * (14 Nov, 44099's NW sea going out of the bay read 0 ft here while the
 * beaches had 1-2: tests/surfNowcastLive.test.ts); and no other fresh buoy
 * reads more than ANCHOR_AGREE_FT from it here. Otherwise the lean stays the
 * weighed, capped one (src/core/surfNowcast.ts).
 */
export function anchorHolds(a: AnchorIn): boolean {
  if (!a.swellLed || a.reach === null || !(a.reach >= ANCHOR_REACH) || !Number.isFinite(a.faceFt)) return false
  if (!Number.isFinite(a.ageMs) || a.ageMs >= ANCHOR_MAX_AGE_MS || a.ageMs < -HOUR) return false
  if (a.othersFt.some((f) => !Number.isFinite(f) || Math.abs(f - a.faceFt) > ANCHOR_AGREE_FT)) return false
  if (a.buoyPeriodS === null || a.forecastPeriodS === null || !Number.isFinite(a.buoyPeriodS) || !Number.isFinite(a.forecastPeriodS)) return false
  return Math.abs(a.buoyPeriodS - a.forecastPeriodS) <= ANCHOR_PERIOD_S
}

/** The anchor as a lean: the whole miss from the forecast's centre to the buoy's face, fading over ANCHOR_FADE_MS. `floorFt` bounds the miss from below (the caller's floor). */
export function anchorLean(faceFt: number, centreFt: number, at: number, of: SurfAnchorOf, floorFt = -Infinity): SurfLean | null {
  if (![faceFt, centreFt, at].every(Number.isFinite)) return null
  return { at, missFt: Math.max(floorFt, faceFt - centreFt), fadeMs: ANCHOR_FADE_MS, anchor: of }
}

/** "Next 6 h nudged to the Cape Henry buoy (5.0 ft at the beach)"; null when the lean is not an anchor. */
export function anchorLine(lean: SurfLean | null): string | null {
  const a = lean?.anchor ?? null
  if (a === null || !Number.isFinite(a.faceFt)) return null
  return `Next ${ANCHOR_SAID_H} h nudged to the ${a.called} (${a.faceFt.toFixed(1)} ft at the beach)`
}
