/*
 * "COLOR NOW" (Batch TRUTH, Section 0.5). On 12 Nov the sunrise fired and
 * nothing on the open app said so. While the app is open in a live colour
 * window, from COLOR_NOW_BEFORE_MS before a sunrise or sunset to
 * COLOR_NOW_AFTER_MS after it, and the call for it is Maybe or better, the
 * home leads with one line: "Color now · sunrise 6:40 AM · look E". The call is
 * the briefing's (src/core/briefing.ts eventCall); the direction is the sun's
 * at the event. Code decides; no model.
 */
import { getPosition } from 'suncalc'
import { gapConfirmed, type CallRead } from './briefing.ts'
import { compassPoint, compassPoint8 } from './field.ts'
import { formatClock } from './timezone.ts'
import { skyStep, STEP_WORD, type SkyStep } from './skyStep.ts'

export const COLOR_NOW_BEFORE_MS = 30 * 60_000
export const COLOR_NOW_AFTER_MS = 20 * 60_000
/**
 * Batch LIVE, Section 10.6: on 14 Nov the pill said "Color now" at 4:39 PM, sixteen minutes before the sunset. For a
 * sunset, "Color now" only from the colour window's start (the call's colorFrom; without one, the 6 min Best Sky's window
 * opens on, src/lib/useBestSky.ts nextColorEvent); earlier it says when, and both ways to look: "Color from 4:49 PM · look WSW + ENE" (the sun's side
 * and the pink's).
 */
export const SUNSET_NOW_BEFORE_MS = 6 * 60_000

/* One compass table for the app (src/core/field.ts); these names stay for their readers. */
export const compass16 = compassPoint
export const compass8 = compassPoint8

/** "Sunset window now": the colour's minutes, said without claiming colour (Batch SIMPLE-5, A1.3). */
export const windowNow = (kind: 'sunrise' | 'sunset'): string => `${kind === 'sunset' ? 'Sunset' : 'Sunrise'} window now`

/**
 * What is known in the window when "Color now" can't be said: the gap toward
 * the sun seen in the last 30 min, the call's own step (Batch SIMPLE-6, H12:
 * "Some color", "Good"; `step` when the caller has it, else Go's lower step,
 * Good, and Maybe's, Some color); seen open once but not since, "color not
 * confirmed" (an old read is not a shut gap); never seen open, "no gap seen
 * toward the sun", a fact, where the old words said "color unlikely" under
 * a call of Some color.
 */
export function windowWord(r: { call: CallRead['call']; event: Date; gapAt?: Date | null; step?: SkyStep | null }, now: Date): string {
  if (gapConfirmed(r.gapAt, now, r.event)) return STEP_WORD[r.step ?? (r.call === 'Go' ? 4 : 3)]
  return r.gapAt != null ? 'color not confirmed' : 'no gap seen toward the sun'
}

/** `best`: the best spot near, when it beats here (Batch BEST SKY, Section 6): "Lynnhaven 6 mi NW". */
export function colorNowLine(reads: readonly (CallRead | null)[], now: Date, venue: { lat: number; lon: number }, timeZone: string, best: string | null = null): string | null {
  const live = reads.find(
    (r): r is CallRead =>
      r !== null && (r.call === 'Go' || r.call === 'Maybe') && now.getTime() >= r.event.getTime() - COLOR_NOW_BEFORE_MS && now.getTime() <= r.event.getTime() + COLOR_NOW_AFTER_MS,
  )
  if (live === undefined) return null
  /* With its AM or PM, as every time on screen (scripts/audit-clock.mjs; on 12 Nov the gate's run fell in the sunset window and read "sunset 4:52" bare). */
  const clock = formatClock(live.event, timeZone)
  /* The call's own colour window when it has one, the one Sky Tonight's bar and the home's "Next: sky color from" say; so no two surfaces name two starts. */
  const start = live.colorFrom ?? new Date(live.event.getTime() - SUNSET_NOW_BEFORE_MS)
  if (live.kind === 'sunset' && now.getTime() < start.getTime()) {
    const sun = getPosition(live.event, venue.lat, venue.lon).azimuth
    const from = formatClock(start, timeZone)
    /* Batch SIMPLE-5, A2: "look" is the sun's way only; the opposite sky's pink is said in plain words. */
    return `Color from ${from} · look ${compass16(sun)} · pink ${compass16(sun + 180)} (behind you)${best === null ? '' : ` · best ${best}`}`
  }
  /* Batch SIMPLE-5, A2: where to look is the sun's azimuth at the event, always. Batch CORE, Section 1.1: 16 points (247° is WSW everywhere). */
  const look = compass16(getPosition(live.event, venue.lat, venue.lon).azimuth)
  /*
   * Batch SIMPLE-5, A1.3: colour on now can't be measured. "Color now" only
   * for a Likely whose gap toward the sun was seen open in the last 30 min;
   * otherwise the window is said, and what is known about it.
   */
  if (live.call === 'Go' && gapConfirmed(live.gapAt, now, live.event)) return `Color now · ${live.kind} ${clock} · look ${look}${best === null ? '' : ` · best ${best}`}`
  return `${windowNow(live.kind)} · ${windowWord({ ...live, step: skyStep(live) }, now)} · look ${look}`
}
