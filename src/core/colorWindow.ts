/*
 * WHEN THE COLOR WINDOW OPENS (SIMPLE-8d-2c 2.4; truth 22 Dec sunrise: the
 * pink peaked about 6:30-6:50, before our window opened at 6:58).
 *
 * With high or mid cloud present, the window opens with the sun at
 * COLOR_EDGE_DEG (−8°, src/core/lastLight.ts colorEdge) before a sunrise, and
 * after a sunset it ends there. Without it, today's rule stands (the sun's
 * clock, −4° to the event, src/core/skyPage.ts lightTimeline, or the call's
 * own lit layers). "Present" is any one model's mid or high cloud at
 * UPPER_PRESENT_PCT or more, overhead or along the sun's line, at the event's
 * hour or the hour of the edge: it widens the window, it never raises the
 * call, so one model's cloud is enough to say when to be there.
 */
import type { ModelPath } from './skyFire.ts'
import { colorEdge } from './lastLight.ts'
import type { LatLon } from './geo.ts'

export const UPPER_PRESENT_PCT = 10

/** The most mid or high cloud any model has, overhead or along the sun's line, %; null when no model says. */
export function upperCloudPct(paths: readonly ModelPath[]): number | null {
  let best: number | null = null
  for (const p of paths) {
    for (const s of p.samples) {
      for (const v of [s.mid, s.high]) if (typeof v === 'number' && Number.isFinite(v)) best = best === null ? v : Math.max(best, v)
    }
  }
  return best
}

/** The window's early edge for this event, or null (no high or mid cloud: today's rule). */
export function windowEdge(kind: 'sunrise' | 'sunset', event: Date, at: LatLon, upperPct: number | null | undefined): Date | null {
  if (upperPct == null || !(upperPct >= UPPER_PRESENT_PCT)) return null
  return colorEdge(kind, event, at.lat, at.lon)
}

/** A call's window widened to the edge: an earlier start before a sunrise, a later end after a sunset. No window, or no edge: as it was. */
export function widenWindow<R extends { kind: 'sunrise' | 'sunset'; colorFrom: Date | null; colorTo: Date | null; setUp: Date | null }>(r: R, edge: Date | null, setUpBeforeMs: number): R {
  if (edge === null || r.colorFrom === null || r.colorTo === null) return r
  if (r.kind === 'sunrise' && edge.getTime() < r.colorFrom.getTime()) return { ...r, colorFrom: edge, setUp: new Date(edge.getTime() - setUpBeforeMs) }
  if (r.kind === 'sunset' && edge.getTime() > r.colorTo.getTime()) return { ...r, colorTo: edge }
  return r
}

/**
 * The colour window the Sky page says and freezes the call on: the sun's own colour band (src/core/skyPage.ts
 * lightTimeline, the "color" segment, which The light bar keeps drawing as the sun's phases), opened to the edge
 * before a sunrise or closed at it after a sunset when there is one. Null without the band.
 */
export function colorWindowOf(kind: 'sunrise' | 'sunset', band: { from: Date; to: Date } | null, edge: Date | null): { from: Date; to: Date } | null {
  if (band === null) return null
  if (edge === null) return { from: band.from, to: band.to }
  if (kind === 'sunrise') return { from: edge.getTime() < band.from.getTime() ? edge : band.from, to: band.to }
  return { from: band.from, to: edge.getTime() > band.to.getTime() ? edge : band.to }
}
