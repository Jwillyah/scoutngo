import type { LightSegment } from './skyPage.ts'

/*
 * "THE LIGHT" (SIMPLE-7, S2.10; mockup sky_A.png): golden → sunset → blue →
 * dark as one bar, with the call's peak marked. Every time on it is
 * src/core/skyPage.ts lightTimeline's (the sun's height and nothing else) or
 * the call's own peak; this file only places them along the bar. A tick
 * whose time is not known is left off, never guessed.
 */
export interface LightTick {
  /** "golden", "sunset", "blue", "dark" (sunrise: "blue", "glow", "sunrise", "golden ends"). */
  label: string
  at: Date
  /** Along the bar, 0 to 1. */
  x: number
}

export interface LightBar {
  from: Date
  to: Date
  ticks: LightTick[]
  /** The bar's colour bands, as shares. */
  bands: { key: LightSegment['key']; x0: number; x1: number }[]
  /** The call's peak, only when it falls on the bar. */
  peak: { at: Date; x: number } | null
}

export function lightBar(kind: 'sunrise' | 'sunset', event: Date, segs: readonly LightSegment[], peak: Date | null): LightBar | null {
  const seg = (k: LightSegment['key']) => segs.find((s) => s.key === k) ?? null
  const golden = seg('golden')
  const color = seg('color')
  const blue = seg('blue')
  const dark = seg('dark')
  const raw: { label: string; at: Date | null }[] =
    kind === 'sunset'
      ? [
          { label: 'golden', at: golden?.from ?? null },
          { label: 'sunset', at: event },
          { label: 'blue', at: blue?.from ?? null },
          { label: 'dark', at: dark?.from ?? null },
        ]
      : [
          { label: 'blue', at: blue?.from ?? null },
          { label: 'glow', at: color?.from ?? null },
          { label: 'sunrise', at: event },
          { label: 'golden ends', at: golden?.to ?? null },
        ]
  const known = raw.filter((t): t is { label: string; at: Date } => t.at !== null)
  if (known.length < 2) return null
  const from = known[0].at
  const to = known[known.length - 1].at
  const span = to.getTime() - from.getTime()
  if (!(span > 0)) return null
  const x = (d: Date) => (d.getTime() - from.getTime()) / span
  const clip = (v: number) => Math.min(1, Math.max(0, v))
  const bands = segs.map((s) => ({ key: s.key, x0: clip(x(s.from)), x1: clip(x(s.to)) })).filter((b) => b.x1 > b.x0)
  const p = peak === null ? null : x(peak)
  return { from, to, ticks: known.map((t) => ({ ...t, x: x(t.at) })), bands, peak: peak === null || p === null || p < 0 || p > 1 ? null : { at: peak, x: p } }
}
