/*
 * SURF › CAMS AS ONE LIST (SIMPLE-5 addendum 5, F4). The list is the page; a
 * row is one tap to the owner's own page. Pure: the cams in reach come from
 * src/core/camPick.ts surfCams, the remembered id from the phone, the live
 * words from the home (src/lib/homeLine.ts), all passed in.
 *
 * A row says: the name, how far (src/core/surfRange.ts camDistance), whose
 * cam and "paid" for a paid one, which way it looks only when the data
 * records it (src/core/camHorizon.ts facingWords), the sun and moon in its
 * view now (camHorizon), and the home's live line only when the cam is at the
 * home's spot (src/core/spotLiveLine.ts). The remembered cam is first, starred.
 */
import { camHorizon, facingWords, type CamHorizon } from './camHorizon.ts'
import type { CamAt } from './camPick.ts'
import { spotLiveLine, type HomeLine } from './spotLiveLine.ts'
import { camDistance } from './surfRange.ts'
import { compassPoint as compass } from './field.ts'

export interface CamRow {
  id: string
  name: string
  url: string
  /** "3.2 mi". */
  distance: string
  /** "Surfchex" / "Surfline · paid". */
  owner: string
  star: boolean
  /** Null when the cam's facing is not recorded: no facing words, no horizon. */
  facing: string | null
  /** SIMPLE-7, S2.3: free or paid, as the cam list records it. */
  access: 'free' | 'paid'
  /** SIMPLE-7, S2.3: the short "faces E" for a row on the Surf page; null when the facing is not recorded. */
  faces: string | null
  horizon: CamHorizon | null
  /** "0–1 ft · Poor · 12 kt onshore" for the home's spot, else null. */
  live: string | null
}

/** The rows: the remembered cam first (★), then the rest nearest first as surfCams gave them. */
export function camRows(list: readonly CamAt[], remembered: string | null, now: Date, miles: boolean, held: HomeLine | null): CamRow[] {
  const mine = remembered === null ? -1 : list.findIndex((c) => c.cam.id === remembered)
  const ordered = mine < 0 ? list : [list[mine], ...list.filter((_, i) => i !== mine)]
  return ordered.map((c) => {
    const at = { lat: c.cam.lat, lon: c.cam.lon }
    return {
      id: c.cam.id,
      name: c.cam.name,
      url: c.cam.url,
      distance: camDistance(c.km, miles),
      owner: `${c.cam.operator}${c.cam.access === 'paid' ? ' · paid' : ''}`,
      star: c.cam.id === remembered,
      facing: facingWords(c.cam.facing, c.cam.facingIs, now, at.lat, at.lon),
      access: c.cam.access,
      faces: c.cam.facingIs === null || c.cam.facing === null || !Number.isFinite(c.cam.facing) ? null : `faces ${compass(c.cam.facing)}`,
      horizon: c.cam.facingIs === null ? null : camHorizon(c.cam.facing, now, at.lat, at.lon),
      live: spotLiveLine(at, held, now.getTime()),
    }
  })
}
