/*
 * THE BUOYS PANEL: WHICH BUOYS, AND THE ONE THING IT SAYS (SIMPLE-5 addendum 5, F2).
 *
 * 6 Dec, 8:58 AM at Sandbridge: the Surf page's Buoys tab said "No buoy
 * reading" over "Asking the nearest buoys…", and nothing ever loaded. The
 * heading read one store (useSurfSea's buoy) and the body another
 * (useBuoyPage, which did not even ask until the coast's facing came back,
 * with no time limit). Now the panel has one state, worked out here from the
 * answers that came back and the clock, and it is exactly one of:
 *
 *   loading  "Asking the nearest buoys…"      until every buoy answered, or BUOY_ANSWER_MS
 *   data     the buoys that read               at least one buoy sent waves
 *   none     why not, in the buoys' words      every buoy answered, none with waves
 *   timeout  "Buoys didn't answer · Retry"     BUOY_ANSWER_MS went by with no waves, or none could be reached
 *
 * WHICH BUOYS: the nearest within `withinKm`, and, when the beach's facing is
 * known, only those on the water it faces (the bearing from the spot to the
 * buoy within `sameWaterDeg` of the facing). Distances and bearings are
 * src/core/geo.ts's; nothing here is asked of a model.
 */
import { bearingBetween, distanceMeters, type LatLon } from './geo.ts'

/** The panel gives up waiting this long after it starts asking. */
export const BUOY_ANSWER_MS = 8_000

export interface BuoySite {
  id: string
  name: string
  at: LatLon
  km: number
}

/** The angle between two compass bearings, 0-180. */
export const bearingApart = (a: number, b: number): number => {
  const d = Math.abs((((a - b) % 360) + 360) % 360)
  return Math.min(d, 360 - d)
}

/** True when the buoy lies on the water a beach facing `facingDeg` looks at; with no facing, every buoy does. */
export const onSameWater = (venue: LatLon, at: LatLon, facingDeg: number | null, sameWaterDeg: number): boolean =>
  facingDeg === null || bearingApart(bearingBetween(venue, at), facingDeg) <= sameWaterDeg

/** The nearest `count` of `list` within `withinKm`, on the beach's water when its facing is known; nearest first. */
export function nearestSites(
  list: readonly (readonly [string, number, number, string])[],
  venue: LatLon,
  count: number,
  facingDeg: number | null,
  withinKm: number,
  sameWaterDeg: number,
): BuoySite[] {
  return list
    .map(([id, lat, lon, name]) => ({ id, name, at: { lat, lon }, km: distanceMeters(venue, { lat, lon }) / 1000 }))
    .filter((b) => b.km <= withinKm)
    .filter((b) => onSameWater(venue, b.at, facingDeg, sameWaterDeg))
    .sort((a, b) => a.km - b.km)
    .slice(0, count)
}

/** One buoy's answer: its reading, or why it had none (it answered), or 'unreachable' (no answer). Undefined while out. */
export type BuoyAnswer<R> = { ok: R } | { none: string } | 'unreachable'

export type BuoyBoard<R> = { kind: 'loading' } | { kind: 'data'; readings: R[] } | { kind: 'none'; reason: string } | { kind: 'timeout' }

/**
 * The panel's one state from the answers so far (in the buoys' order) and
 * whether BUOY_ANSWER_MS has gone by. `keep` picks which readings are shown
 * (the beach's water, the nearest few); a reading it drops counts as no waves.
 */
export function boardFrom<R>(answers: readonly (BuoyAnswer<R> | undefined)[], timedOut: boolean, keep: (ok: R[]) => R[] = (ok) => ok): BuoyBoard<R> {
  const settled = answers.every((a) => a !== undefined)
  const ok = keep(answers.flatMap((a) => (a !== undefined && a !== 'unreachable' && 'ok' in a ? [a.ok] : [])))
  if (!settled && !timedOut) return { kind: 'loading' }
  if (ok.length > 0) return { kind: 'data', readings: ok }
  /* Every buoy answered and none sent waves on this water: say why. One that did not answer is no reason. */
  const reasons = answers.flatMap((a) => (a !== undefined && a !== 'unreachable' && 'none' in a ? [a.none] : []))
  const reached = answers.filter((a) => a !== undefined && a !== 'unreachable').length
  if (settled && reached > 0) return { kind: 'none', reason: reasons.length === 1 ? reasons[0] : reasons.length === 0 ? 'No buoy on the water this beach faces reports waves lately.' : 'The nearest buoys report no waves lately.' }
  return { kind: 'timeout' }
}

/** "35 min ago", "3 h ago"; a reading time in the future (a phone clock behind) is "just now". */
export function buoyAge(at: Date, now: Date): string {
  const min = Math.round((now.getTime() - at.getTime()) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`
}
