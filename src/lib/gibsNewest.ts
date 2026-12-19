import { GOES_FRAME_STEP_MINUTES, type GoesBand } from '../core/goes.ts'
import { goesTileUrl, snapToFrame } from './goesLayer.ts'
import { expectMiss } from './netLog.ts'

/*
 * THE NEWEST SLOT GIBS HAS PUBLISHED (SIMPLE-8d-0, 3; phone 12 Dec 4:05 PM:
 * about 25 failed GOES requests, the map blank navy with satellite in scraps).
 * A fixed latency (src/core/skyTime.ts GIBS_LATENCY_MS, 40 min) was a guess,
 * and the slots are not even in order: probed 14 Dec 22:21Z, the visible
 * band's newest was 21:40Z (21:50-22:20 404) and the infrared's 21:50Z, with
 * 21:40Z missing from the infrared and 21:20Z from the visible. So the slot
 * is asked, not assumed: one small tile (z2, the eastern US) per band, newest
 * slot first, stepping back ten minutes until BOTH bands answer 200 (either
 * band may be drawn, by the sun). The answer is held PROBE_HOLD_MS.
 * A miss is expected (expectMiss), so it is never a "Request that failed".
 * Nothing about the phone or the spot is in the address: a fixed tile.
 */
export const PROBE_HOLD_MS = 5 * 60_000
/** How far back it looks before giving up (then the caller's fixed latency stands). */
export const PROBE_STEPS = 12
/** The probe tile: z2, row 1, column 1 (90° W to 0°, the equator to 66° N), inside every matrix set. */
export const PROBE_TILE = { z: 2, x: 1, y: 1 }
const BANDS: readonly GoesBand[] = ['visible', 'infrared']

export const probeUrl = (band: GoesBand, at: Date): string =>
  goesTileUrl(band, at).replace('{z}', String(PROBE_TILE.z)).replace('{y}', String(PROBE_TILE.y)).replace('{x}', String(PROBE_TILE.x))

let held: { checked: number; at: Date | null } | null = null
let asking: Promise<Date | null> | null = null

/** For tests: forget the held answer. */
export function forgetNewestGibs(): void {
  held = null
  asking = null
}

/** The held answer while fresh: a Date, null (looked, none found), or undefined (not looked yet / stale). */
export function heldNewestGibs(now: number = Date.now()): Date | null | undefined {
  return held !== null && now - held.checked < PROBE_HOLD_MS ? held.at : undefined
}

async function answers(url: string, fetchImpl: typeof fetch): Promise<boolean> {
  expectMiss(url)
  try {
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(8_000) })
    return r.ok
  } catch {
    return false
  }
}

/** The newest slot both bands have, or null when none of the last PROBE_STEPS answered. */
export function newestGibsFrame(now: Date = new Date(), fetchImpl: typeof fetch = fetch): Promise<Date | null> {
  const got = heldNewestGibs(now.getTime())
  if (got !== undefined) return Promise.resolve(got)
  if (asking !== null) return asking
  asking = (async () => {
    const first = snapToFrame(now).getTime()
    let found: Date | null = null
    for (let i = 0; i < PROBE_STEPS && found === null; i += 1) {
      const at = new Date(first - i * GOES_FRAME_STEP_MINUTES * 60_000)
      let all = true
      for (const band of BANDS) {
        if (await answers(probeUrl(band, at), fetchImpl)) continue
        all = false
        break
      }
      if (all) found = at
    }
    held = { checked: now.getTime(), at: found }
    asking = null
    return found
  })()
  return asking
}
