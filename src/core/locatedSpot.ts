/*
 * A SPOT FROM THE PHONE'S POSITION, NAMED FOR WHAT IS KNOWN (Batch SIMPLE-4,
 * Section 3.5). On 24 Nov "Near you" resolved about 80 mi away (the field
 * note: Prince George / KW96) while the phone was in Virginia Beach. Which
 * screen said it is not on record; KW96 (Quinton) is 71 mi from Pembroke,
 * and every station the app names from the bundled list is within 30 km of
 * the spot, so the spot's coordinate itself was out there.
 *
 * TWO CAUSES IN THE CODE, either enough on its own:
 *
 * 1. "Near you" WAS A NAME FROZEN ONTO A COORDINATE. The picker's "Right
 *    here" (src/components/SpotPicker.tsx, 1839cbe, 2 Nov) handed App the
 *    label "Near you"; App keys a chosen name to the coordinate
 *    (chooseSpot) and lastSetup (8c6d136) keeps both across opens. "Near you" is a claim
 *    about where the phone is NOW, and it was kept for a coordinate taken
 *    whenever the button was last pressed: open the app 70 mi from there and
 *    the header still says "Near you". The name is a fact about this
 *    coordinate only if it is a place name, so a located spot is named for
 *    the place (bundled data, src/core/nearestPlace.ts), else its coordinate.
 *
 * 2. THE FIX'S ACCURACY WAS NEVER READ. locateOnce asks without high accuracy
 *    (src/lib/locateOnce.ts) and returns `accuracyMeters`; the picker dropped
 *    it. A wifi or cell fix can be tens of km out, and the browser says so.
 *    A fix worse than MAX_FIX_M is not a spot: the picker says how far out it
 *    is and offers the search.
 */
import { distanceWords } from './cloudLayerName.ts'
import type { LatLon } from './geo.ts'

/** A fix with an accuracy worse than this (metres) is not used as a spot. */
export const MAX_FIX_M = 10_000

/** The label the picker used to give a located spot, and which a restored setup may still carry. */
export const LIVE_CLAIM_NAMES: readonly string[] = ['Near you']

/** A name that claims the phone is there now: never kept with a coordinate. */
export const isLiveClaim = (name: string): boolean => LIVE_CLAIM_NAMES.includes(name.trim())

export type FixVerdict = { ok: true } | { ok: false; words: string }

/** Whether a browser fix is good enough to be a spot, and if not, the one line that says why. */
export function judgeFix(accuracyMeters: number, miles = true): FixVerdict {
  if (Number.isFinite(accuracyMeters) && accuracyMeters >= 0 && accuracyMeters <= MAX_FIX_M) return { ok: true }
  const how = Number.isFinite(accuracyMeters) ? `only to within ${distanceWords(accuracyMeters / 1000, miles)}` : 'without saying how closely'
  return { ok: false, words: `The phone gave its position ${how}: search for the place instead` }
}

/** The located spot's name: the bundled place ("near Norfolk"), else the coordinate. Never "Near you". */
export function locatedName(at: LatLon, bundled: string | null): string {
  if (bundled !== null && bundled.trim() !== '') return bundled.trim()
  return `${at.lat.toFixed(2)}, ${at.lon.toFixed(2)}`
}
