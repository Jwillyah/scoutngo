import { fireVerdict, type FireContext, type FireVerdict } from '../core/fireOutlook.ts'
import { upperCloudPct } from '../core/colorWindow.ts'
import { colorEdge } from '../core/lastLight.ts'
import { nearestHour, pathsAt, type FirePaths } from './skyFireData.ts'

/*
 * SIMPLE-8d-2c 2.4: the verdict carries the mid and high cloud of the event's
 * hour and of the colour edge's hour (the sun at −8°, src/core/lastLight.ts
 * colorEdge), for the window's early edge (src/core/colorWindow.ts).
 */
function withWindowUpper(data: FirePaths, hour: string, ctx: FireContext, v: FireVerdict | null): FireVerdict | null {
  if (v === null) return null
  const edge = colorEdge(ctx.kind, ctx.event, ctx.venue.lat, ctx.venue.lon)
  const hours = edge === null ? [hour] : [hour, nearestHour(edge)]
  const pcts = hours.map((h) => upperCloudPct(pathsAt(data, h))).filter((x): x is number => x !== null)
  return { ...v, windowUpper: pcts.length === 0 ? null : Math.max(...pcts) }
}

/*
 * ONE WALK OF THE LIGHT PER FORECAST, NOT PER SCREEN (Batch SIMPLE-5, C1:
 * taps feel frozen). The home's tiles, the Sky page, the Drone page and the
 * Sun · Moon · Night page each held their own useBriefing, and each worked
 * the whole week's sunrise and sunset verdicts again when it mounted, and
 * again whenever any input anywhere changed: 7.1 s of main thread at 4x CPU
 * between a tap on the Sky tile and its page (measurements/2026-12-05-tap-paint-before.md).
 *
 * The verdict is the same function of the same inputs (src/core/fireOutlook.ts
 * fireVerdict, untouched), so it is kept per forecast answer (the FirePaths
 * object the store holds) and per everything else it reads, written out in
 * the key. A new forecast is a new object and is worked once, for everyone.
 */
const kept = new WeakMap<FirePaths, Map<string, FireVerdict | null>>()

/** The counts behind the evidence (tests). */
export const verdictAsked = { worked: 0, kept: 0 }

const stationKey = (s: FireContext['station']): string => (s == null ? '-' : `${s.at.getTime()}|${JSON.stringify(s.sky)}`)

export function keyOf(hour: string, ctx: FireContext): string {
  return [hour, ctx.kind, ctx.event.getTime(), ctx.venue.lat, ctx.venue.lon, ctx.aod ?? '-', ctx.facing ?? '-', stationKey(ctx.station)].join('|')
}

/** fireVerdict(pathsAt(data, hour), ctx), worked once per forecast and context. Null when the hour has no paths. */
export function keptVerdict(data: FirePaths, hour: string, ctx: FireContext): FireVerdict | null {
  /* An injected sun (tests) is not part of the key: worked fresh. */
  if (ctx.sunAltitudeDeg !== undefined) {
    const paths = pathsAt(data, hour)
    return withWindowUpper(data, hour, ctx, paths.length === 0 ? null : fireVerdict(paths, ctx))
  }
  let byKey = kept.get(data)
  if (byKey === undefined) {
    byKey = new Map()
    kept.set(data, byKey)
  }
  const k = keyOf(hour, ctx)
  if (byKey.has(k)) {
    verdictAsked.kept += 1
    return byKey.get(k) ?? null
  }
  verdictAsked.worked += 1
  const paths = pathsAt(data, hour)
  const v = withWindowUpper(data, hour, ctx, paths.length === 0 ? null : fireVerdict(paths, ctx))
  byKey.set(k, v)
  return v
}
