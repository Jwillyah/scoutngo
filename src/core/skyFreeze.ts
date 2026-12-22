/*
 * THE CALL FREEZES WHEN THE COLOR WINDOW OPENS (SIMPLE-8d-2c 2.3; truth 22
 * Dec: at 7:30 AM the headline said Flat; at 7:36, after the window, it
 * quietly said "good here"). A call is a call made before the colour, so:
 *
 *   before the window   the call, live, as before
 *   during the window   "Called Flat · now looks good" (the second half only
 *                       when the step now differs)
 *   after the window    "This morning: called Flat" ("This evening" for a
 *                       sunset), while the page still speaks for that event
 *
 * The frozen step is the last one this phone showed before the window opened
 * (src/lib/skyCallSteps.ts marks); with none, the first one seen in it. It is
 * kept on the phone (src/lib/frozenCalls.ts) for the record page later.
 */
import { stepWord, type SkyStep, type StepMark } from './skyStep.ts'

/** The step the call froze at: the last mark at or before the window opened; null with none. */
export function frozenStepOf(marks: readonly StepMark[], windowFrom: Date): SkyStep | null {
  const before = marks.filter((m) => m.at <= windowFrom.getTime()).sort((a, b) => a.at - b.at)
  return before.length === 0 ? null : before[before.length - 1].step
}

export type FreezePhase = 'before' | 'during' | 'after'

export function freezePhase(window: { from: Date; to: Date }, now: Date): FreezePhase {
  return now.getTime() < window.from.getTime() ? 'before' : now.getTime() <= window.to.getTime() ? 'during' : 'after'
}

/** The headline once the window has opened; null before it (the live call stands) or with no frozen step. */
export function freezeWords(kind: 'sunrise' | 'sunset', window: { from: Date; to: Date }, frozen: SkyStep | null, nowStep: SkyStep | null, now: Date): string | null {
  const phase = freezePhase(window, now)
  if (phase === 'before' || frozen === null) return null
  const called = stepWord(frozen) as string
  if (phase === 'after') return `${kind === 'sunrise' ? 'This morning' : 'This evening'}: called ${called}`
  return nowStep === null || nowStep === frozen ? `Called ${called}` : `Called ${called} · now looks ${(stepWord(nowStep) as string).toLowerCase()}`
}
