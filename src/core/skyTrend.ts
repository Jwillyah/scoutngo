/*
 * NOW OR WAIT (Batch SIMPLE-6, H10; 6 Dec, 4:26 PM near Norfolk: "who knows
 * if that's the best of the night or just getting better").
 *
 * When the sky is good now, one phrase says where in the colour we are:
 *
 *   before the peak   "Some color now · still building · peak ~4:55–5:05 PM"
 *   in it             "Peak now · next 10 min"
 *   after it          "Fading · blue hour until 5:17 PM"
 *   the deck closing  "Some color now · gap closing, go now"
 *
 * "Good now" is the step's own word (src/core/skyStep.ts): under a call of
 * Some color the phrase says Some color, never a word the call does not.
 *
 * WHEN. Only when the sky is good now: the call at step 3 or better inside the
 * event's golden window (sunset: the sun 6° up to civil dusk; sunrise: civil
 * dawn to the sun 6° up), or the dramatic sky (src/core/dramaticSky.ts,
 * H9) firing.
 *
 * THE PEAK is the minute the Sky page's light steps already call Peak
 * (src/core/briefing.ts lightSteps): the reported deck's under-lit peak when
 * the stations timed it, else the colour clock's deepest red of the first
 * layer that fires (src/core/skyColour.ts stripTimes, the sunset plus the
 * deepest colour's offset). The peak window is PEAK_HALF_MS either side of
 * it. Without a peak, nothing is said: no time is made up.
 *
 * THE GAP CLOSING is said only from two satellite frames of the line toward
 * the sun (gapClosing): both open, the cloud's edge at least CLOSING_KM
 * further toward the sun in the newer. With one frame, never.
 *
 * Code computes every time here; no model is asked for one.
 */
import { getPosition, getTimes } from 'suncalc'
import { civilDawn, civilDusk } from './lastLight.ts'
import type { CallRead } from './briefing.ts'
import type { FireVerdict } from './fireOutlook.ts'
import { fromSatellite } from './gapWatch.ts'
import type { SatRead } from './goesNowcast.ts'
import { DEEPEST_MIN_BRIGHTNESS, GAP_PARTIAL, glows } from './skyColour.ts'
import { STEP_WORD, type SkyStep } from './skyStep.ts'

/** The peak window runs this long either side of the peak minute. */
export const PEAK_HALF_MS = 5 * 60_000
/** The golden window opens (sunset) or closes (sunrise) with the sun this high: suncalc's golden hour. */
export const GOLDEN_DEG = 6
/** The call's step that counts as good now: Some color or better. */
export const GOOD_STEP: SkyStep = 3
/** The cloud's edge toward the sun has moved at least this far sunward between two frames: the deck is closing the gap (two satellite samples). */
export const CLOSING_KM = 20
/** Two frames this close or this far apart are not compared. */
export const CLOSING_MIN_APART_MS = 5 * 60_000
export const CLOSING_MAX_APART_MS = 60 * 60_000

type Kind = 'sunrise' | 'sunset'

/*
 * THE PEAK SITS IN THE COLOUR WINDOW (Batch SIMPLE-7, S2.9.2; 7 Dec near
 * Norfolk: "peak ~5:08–5:18" under a colour window of 4:47–5:08, inside blue
 * hour). The call's read and its window are HELD for SKY_CALL_HOLD_MS
 * (src/core/skyCallHold.ts holdCall keeps read, from, to) while the verdict
 * beside them is the fresh one: the peak came from one run of the strips, the
 * window from another. So the peak is the reddest glowing minute of the
 * verdict's firing layers INSIDE the read's window (its colorFrom–colorTo);
 * a verdict with no glowing minute in it says no peak. No window on the
 * read: the verdict's own lead layer, as before.
 */
type Win = { from: Date; to: Date }
const winOf = (read: Partial<Pick<CallRead, 'colorFrom' | 'colorTo'>> | null | undefined): Win | null =>
  read?.colorFrom instanceof Date && read.colorTo instanceof Date && read.colorTo.getTime() >= read.colorFrom.getTime() ? { from: read.colorFrom, to: read.colorTo } : null
const inside = (d: Date, w: Win) => d.getTime() >= w.from.getTime() && d.getTime() <= w.to.getTime()

/** The peak minute the Sky page's light steps say (briefing.ts lightSteps): the under-lit peak, else the first firing layer's deepest red; always inside the read's colour window when it has one. */
export function peakOf(read: (Pick<CallRead, 'peak'> & Partial<Pick<CallRead, 'colorFrom' | 'colorTo'>>) | null | undefined, verdict: FireVerdict | null | undefined): Date | null {
  const w = winOf(read)
  if (read?.peak instanceof Date && (w === null || inside(read.peak, w))) return read.peak
  const lead = verdict?.sky.layers.find((l) => l.fires && l.times?.deepest != null)
  const deepest = lead?.times?.deepest ?? null
  if (w === null) return deepest
  if (deepest !== null && inside(deepest, w)) return deepest
  /* The reddest glowing minute in the window, of the layers that fire, bright enough to be seen (skyColour.ts stripTimes' own test). */
  let best: { at: Date; g: number } | null = null
  for (const l of verdict?.sky.layers ?? []) {
    if (!l.fires || l.strip === null) continue
    for (const m of l.strip.minutes) {
      if (m.light === null || !glows(m.light) || m.light.brightness < DEEPEST_MIN_BRIGHTNESS || !inside(m.at, w)) continue
      if (m.open != null && m.open < GAP_PARTIAL) continue
      if (best === null || m.light.rgb[1] < best.g) best = { at: m.at, g: m.light.rgb[1] }
    }
  }
  return best?.at ?? null
}

/** The golden window round the event and where blue hour ends: suncalc's, at the spot. */
export function goldenWindow(kind: Kind, event: Date, lat: number, lon: number): { from: Date; to: Date } | null {
  const t = getTimes(event, lat, lon)
  const ok = (d: Date | null | undefined) => (d instanceof Date && !Number.isNaN(d.getTime()) ? d : null)
  const [from, to] = kind === 'sunset' ? [ok(t.goldenHour), civilDusk(event, lat, lon)] : [civilDawn(event, lat, lon), ok(t.goldenHourEnd)]
  return from === null || to === null ? null : { from, to }
}

/**
 * The deck closing the gap toward the sun, from two frames of the same line:
 * both read open, and the last cold cloud on the way to the sun at least
 * CLOSING_KM further out in the newer frame. Null frames, a frame that cannot
 * say, or frames too close or too far apart in time: false.
 */
export function gapClosing(older: SatRead | null | undefined, newer: SatRead | null | undefined): boolean {
  if (older == null || newer == null) return false
  const apart = newer.at.getTime() - older.at.getTime()
  if (apart < CLOSING_MIN_APART_MS || apart > CLOSING_MAX_APART_MS) return false
  const a = fromSatellite(older.samples, older.groundC)
  const b = fromSatellite(newer.samples, newer.groundC)
  if (a.says !== 'open' || b.says !== 'open' || a.edgeKm === null || b.edgeKm === null) return false
  return b.edgeKm - a.edgeKm >= CLOSING_KM
}

export interface TrendIn {
  kind: Kind
  event: Date
  /** The call's step as shown (H12); null with no call. */
  step: SkyStep | null
  /** peakOf's minute; null: no peak known, nothing said. */
  peak: Date | null
  lat: number
  lon: number
  /** H9's dramatic sky is on now. */
  dramatic?: boolean
  /** gapClosing from two frames. */
  closing?: boolean
  /** The call's colour window (the read's colorFrom–colorTo): the peak range said never runs outside it (S2.9.2). */
  color?: { from: Date | null; to: Date | null } | null
}

export type TrendPhase = 'building' | 'closing' | 'peak' | 'fading'

export interface Trend {
  phase: TrendPhase
  /** "Some color now", when the step says the sky is good; null when only the dramatic sky does (its own chip says so). */
  lead: string | null
  /** The phrase without its lead: "still building · peak ~4:55–5:05 PM". */
  rest: string
  /** The whole phrase: "Some color now · still building · peak ~4:55–5:05 PM". */
  text: string
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The one phrase, or null when the sky is not good now, outside the golden window, or with no peak. `clock` writes a time (src/core/timezone.ts). */
export function skyTrend(t: TrendIn, now: Date, clock: (d: Date) => string): Trend | null {
  const good = t.step !== null && t.step >= GOOD_STEP
  if (!good && t.dramatic !== true) return null
  const w = goldenWindow(t.kind, t.event, t.lat, t.lon)
  if (w === null || t.peak === null) return null
  const n = now.getTime()
  if (n < w.from.getTime() || n > w.to.getTime()) return null
  /* To its minute, as the clock says it: the window on screen and the phase agree. */
  const mid = Math.round(t.peak.getTime() / 60_000) * 60_000
  const cf = t.color?.from instanceof Date ? t.color.from.getTime() : -Infinity
  const ct = t.color?.to instanceof Date ? t.color.to.getTime() : Infinity
  /* A peak outside the colour window is not a peak (peakOf keeps it in; this holds any other caller to it). */
  if (mid < cf || mid > ct) return null
  const from = Math.max(mid - PEAK_HALF_MS, cf)
  const to = Math.min(mid + PEAK_HALF_MS, ct)
  const lead = good ? `${STEP_WORD[t.step as SkyStep]} now` : null
  const out = (phase: TrendPhase, rest: string, withLead: boolean): Trend => ({ phase, lead: withLead ? lead : null, rest, text: withLead && lead !== null ? `${lead} · ${rest}` : cap(rest) })
  if (n < from) {
    if (t.closing === true) return out('closing', 'gap closing, go now', true)
    return out('building', `still building · peak ~${clock(new Date(from))}–${clock(new Date(to))}`, true)
  }
  if (n <= to) return out('peak', `peak now · next ${Math.max(1, Math.ceil((to - n) / 60_000))} min`, false)
  /* After the peak: at sunset the blue hour, until civil dusk; at sunrise the golden light, until the sun is GOLDEN_DEG up. */
  return out('fading', t.kind === 'sunset' ? `fading · blue hour until ${clock(w.to)}` : `fading · golden light until ${clock(w.to)}`, false)
}

/** The sun's height now, degrees (suncalc's apparent altitude). */
export const sunAltNow = (now: Date, lat: number, lon: number): number => getPosition(now, lat, lon).altitude
