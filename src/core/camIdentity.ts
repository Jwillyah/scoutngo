/*
 * ONE CAM PER VIEW (Batch SIMPLE-4, Section 5.5). The cam list is built from
 * several owners' lists (scripts/build-cams.mjs: the coast list, VDOT, the
 * hand list), and two owners can list the same pier: Surfchex's free
 * "Virginia Beach Pier" and Surfline's paid one sit on the same coordinate
 * with the same facing, so Sky › Now listed the pier twice (and Sandbridge
 * twice). Ids cannot catch it: the build gives the second one "-2".
 *
 * The identity is computed, not named: two cams are one view when different
 * owners list them within SAME_CAM_M of each other and their facings agree
 * (within SAME_FACING_DEG, or both unknown). One owner never lists one cam
 * twice, so a pier's North, South and T cams from one owner all stay.
 * The one kept: the one the app may show (embed), then the free one, then
 * the earlier in the list (nearest, where the caller sorted by distance).
 */
import { angleApart } from './coastFacing.ts'
import { distanceMeters, type LatLon } from './geo.ts'

/** The coast list's positions are to 0.001° (about 110 m): the same pier from two owners lands on one point, or one step off. */
export const SAME_CAM_M = 60
export const SAME_FACING_DEG = 30

export interface CamView {
  at: LatLon
  facing: number | null
  operator: string
  access: 'free' | 'paid'
  embed?: boolean
}

/** Whether two cams are the same view by the rule above. */
export function sameCamView(a: CamView, b: CamView): boolean {
  if (a.operator === b.operator) return false
  if (distanceMeters(a.at, b.at) > SAME_CAM_M) return false
  if (a.facing === null || b.facing === null) return a.facing === b.facing
  return angleApart(a.facing, b.facing) <= SAME_FACING_DEG
}

const rank = (v: CamView) => (v.embed === true ? 0 : 2) + (v.access === 'free' ? 0 : 1)

/** The list with one cam per view, in the list's own order. */
export function oneCamPerView<T>(list: readonly T[], view: (t: T) => CamView): T[] {
  const order = list.map((t, i) => ({ t, i, v: view(t) })).sort((a, b) => rank(a.v) - rank(b.v) || a.i - b.i)
  const kept: typeof order = []
  for (const x of order) if (!kept.some((k) => sameCamView(k.v, x.v))) kept.push(x)
  return kept.sort((a, b) => a.i - b.i).map((x) => x.t)
}
