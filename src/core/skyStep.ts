/*
 * THE SKY CALL ON ONE 5-STEP SCALE (Batch SIMPLE-6, H12). "Possible" for
 * hours told nobody anything. The call is now said in the same five steps
 * as the "How was it?" rating (src/lib/fireLog.ts), so every evening grades
 * itself:
 *
 *   1 Flat · 2 A little · 3 Some color · 4 Good · 5 Fire
 *
 * shown as the word and five dots (●●●○○). No 0-100: a model's number to
 * the unit is false precision.
 *
 * THE STEP IS COMPUTED, never a model's claim, from the one call (src/core/
 * briefing.ts eventCall, then the doubt, the fog and the hold in
 * src/core/skyCall.ts and skyCallHold.ts) and the evidence the read carries:
 *
 *   Skip  -> 2 when anything computed sees some light: at least one named
 *            model lights a layer toward the sun (`agree` >= 1), or at least
 *            one sees the opposite sky's pink (`glowAgree` >= 1), or the
 *            models' mean sky lights a layer (`meanLit`). Else 1.
 *            SIMPLE-8b, 1.10 (9 Dec 4:33 PM): the mean sky is the picture and
 *            its why ("Clouds at all 3 levels · not expected to light",
 *            src/core/skyScene.ts). When it was read and lights nothing
 *            (`meanLit` false), the step is 1 whatever one model sees: the
 *            word never says more light than its why. One model's light
 *            stays in the range ("could go 1–2").
 *   Maybe -> 3.
 *   Go    -> 5 when every named model lights it (agree === of, of >= 3) AND
 *            the gap toward the sun was seen open (`gapAt`, A1). Else 4.
 *   none  -> no step: a dash, "the forecast did not say".
 *
 * The old words map onto it: Unlikely 1-2 (by the rule above), Possible 3,
 * Likely 4, Fire 5. Logged words with no evidence left (a fire-log entry's
 * "Color unlikely") stay a range, 1-2, never a guess (stepsOfWords).
 *
 * THE CONFIDENCE LINE, "could go 2-4": only when the models disagree (some
 * but not all named models light it toward the sun, or see the opposite
 * pink); one step either side of the call, inside 1-5. When they agree, no
 * line.
 */
import type { CallRead } from './briefing.ts'

export type SkyStep = 1 | 2 | 3 | 4 | 5

export const SKY_STEPS: readonly SkyStep[] = [1, 2, 3, 4, 5]
export const STEP_WORD: Record<SkyStep, string> = { 1: 'Flat', 2: 'A little', 3: 'Some color', 4: 'Good', 5: 'Fire' }

/** What the step reads from a call; every field the rule above names, nothing else. */
export type StepEvidence = Pick<CallRead, 'call' | 'agree' | 'of'> & Partial<Pick<CallRead, 'gapAt' | 'glowAgree' | 'meanLit' | 'floor'>>

/** The call's step; null with no call. */
export function skyStep(read: StepEvidence | null | undefined): SkyStep | null {
  if (read == null || read.call === null) return null
  if (read.call === 'Maybe') return 3
  if (read.call === 'Go') return read.of >= 3 && read.agree === read.of && read.gapAt != null ? 5 : 4
  const skip: SkyStep = read.meanLit === false ? 1 : read.agree >= 1 || (read.glowAgree ?? 0) >= 1 || read.meanLit === true ? 2 : 1
  /* SIMPLE-8d-2c 2.6: the sky floor (src/core/skyFloor.ts), a clear line and clean air. */
  return read.floor == null ? skip : (Math.max(skip, read.floor.lo) as SkyStep)
}

/** "●●●○○". */
export function stepDots(step: SkyStep): string {
  return '●'.repeat(step) + '○'.repeat(5 - step)
}

/** "Some color" for 3; null for no step. */
export function stepWord(step: SkyStep | null): string | null {
  return step === null ? null : STEP_WORD[step]
}

/** The models split: some but not all named models light it toward the sun, or see the opposite sky's pink. */
export function modelsSplit(read: StepEvidence): boolean {
  if (read.of < 2) return false
  const glow = read.glowAgree ?? 0
  return (read.agree > 0 && read.agree < read.of) || (glow > 0 && glow < read.of)
}

/** The range the call could go when the models split: one step either side, inside 1-5; null when they agree or there is no call. */
export function stepRange(read: StepEvidence | null | undefined): { lo: SkyStep; hi: SkyStep } | null {
  const step = skyStep(read)
  if (step === null || read == null) return null
  /* SIMPLE-8d-2c 2.6: thin high cloud over a clear line, "could go 2–3"; SIMPLE-8d-2f 2: no cloud at all, 1-2, said as the floor's note. */
  if (!modelsSplit(read)) return read.floor != null && read.floor.hi > step ? { lo: step, hi: read.floor.hi } : null
  return { lo: Math.max(1, step - 1) as SkyStep, hi: Math.min(5, step + 1) as SkyStep }
}

/** "could go 2–4"; the floor's own note when it has one and the models agree (SIMPLE-8d-2f 2); null when they agree and no floor widens it. */
export function confidenceLine(read: StepEvidence | null | undefined): string | null {
  const r = stepRange(read)
  if (r === null || read == null) return null
  return read.floor?.note != null && !modelsSplit(read) ? read.floor.note : `could go ${r.lo}–${r.hi}`
}

/** What a fire-log entry stores for the call: "Good · 4/5", a range "Flat · 1–2/5" (stepsOfWords reads both back). */
export function stepStored(step: SkyStep, hi: SkyStep = step): string {
  return hi > step ? `${STEP_WORD[step]} · ${step}–${hi}/5` : `${STEP_WORD[step]} · ${step}/5`
}

/**
 * The steps the record grades a call by (SIMPLE-8d-2f 2): its step, except
 * the no-cloud 1 (the floor with a note, src/core/skyFloor.ts), graded 1-2:
 * the thin high cloud no model had. Model splits ("could go 2–4") are still
 * graded by the step alone.
 */
export function recordSteps(read: StepEvidence | null | undefined): { lo: SkyStep; hi: SkyStep } | null {
  const step = skyStep(read)
  if (step === null || read == null) return null
  const r = read.floor?.note != null && !modelsSplit(read) ? stepRange(read) : null
  return r ?? { lo: step, hi: step }
}

/** The call as the fire log keeps it ("Flat · 1–2/5"); null with no call. */
export function stepRecorded(read: StepEvidence | null | undefined): string | null {
  const r = recordSteps(read)
  return r === null ? null : stepStored(r.lo, r.hi)
}

/**
 * The steps a stored forecast's words name, low to high; null when they name
 * none. New entries carry the step ("Good · 4/5"). Older ones carry the old
 * words, mapped as H12 says: Unlikely 1-2 (the evidence that picks 1 or 2 was
 * not kept, so the range stands), Possible 3, Likely 4, Fire 5.
 */
export function stepsOfWords(words: string | null | undefined): { lo: SkyStep; hi: SkyStep } | null {
  if (words == null) return null
  const n = /·\s*([1-5])(?:\s*[–-]\s*([1-5]))?\/5\s*$/.exec(words)
  if (n !== null) {
    const s = Number(n[1]) as SkyStep
    const hi = n[2] === undefined ? s : (Number(n[2]) as SkyStep)
    return { lo: s, hi: hi >= s ? hi : s }
  }
  if (/\bunlikely\b/i.test(words)) return { lo: 1, hi: 2 }
  if (/\blikely\b/i.test(words)) return { lo: 4, hi: 4 }
  if (/\bpossible\b/i.test(words)) return { lo: 3, hi: 3 }
  if (/^\s*fire\s*$/i.test(words)) return { lo: 5, hi: 5 }
  return null
}

/** How far a rated step sits from a forecast's steps: 0 inside the range, else the steps to its nearer end. */
export function stepMiss(rated: SkyStep, said: { lo: SkyStep; hi: SkyStep }): number {
  return rangeMiss(said, { lo: rated, hi: rated })
}

/** How far what the sky did (a range, "2-2.5") sits from the call's steps: 0 when they overlap, else the gap. */
export function rangeMiss(said: { lo: number; hi: number }, truth: { lo: number; hi: number }): number {
  return Math.max(0, said.lo - truth.hi, truth.lo - said.hi)
}

/**
 * THE GRADE (SIMPLE-8d-2g 2; Jwilly, 23 Dec): a hit when the truth is inside
 * the call's steps (a ranged call, "1, could be 2", is 1-2), within one step
 * when it is one outside, else a miss.
 */
export type CallGrade = 'hit' | 'near' | 'miss'
export const GRADE_WORD: Record<CallGrade, string> = { hit: 'called right', near: 'within one step', miss: 'missed' }
export function callGrade(said: { lo: number; hi: number }, truth: { lo: number; hi: number }): CallGrade {
  const m = rangeMiss(said, truth)
  return m === 0 ? 'hit' : m <= 1 ? 'near' : 'miss'
}

/** The call's steps as the record shows them, the range as it is: "1–2", "3". */
export function stepsShown(said: { lo: SkyStep; hi: SkyStep }): string {
  return said.hi > said.lo ? `${said.lo}–${said.hi}` : `${said.lo}`
}

/*
 * HOW THE CALL MOVED (H12, Sky › Sunset): "3p ●●●○○ · 4p ●●●○○ · now ●●○○○",
 * only from the steps this phone recorded while it showed the call
 * (src/lib/skyCallSteps.ts). Each whole hour of the last STRIP_HOURS before
 * now's hour takes the last step recorded inside it; an hour with nothing
 * recorded is left out, never filled. No recorded hour: no strip.
 */
export const STRIP_HOURS = 3
const HOUR_MS = 3_600_000

export interface StepMark {
  at: number
  step: SkyStep
}

export interface StripCell {
  label: string
  step: SkyStep
  /** The recorded instant the cell shows (now for the last). */
  at: number
}

export function callStrip(marks: readonly StepMark[], nowStep: SkyStep | null, now: Date, hourLabel: (d: Date) => string, hourStart: (d: Date) => Date): StripCell[] {
  if (nowStep === null) return []
  const thisHour = hourStart(now).getTime()
  const cells: StripCell[] = []
  for (let k = STRIP_HOURS; k >= 1; k -= 1) {
    const from = thisHour - k * HOUR_MS
    const to = from + HOUR_MS
    const last = [...marks].filter((m) => m.at >= from && m.at < to).sort((a, b) => a.at - b.at).pop()
    if (last !== undefined) cells.push({ label: hourLabel(new Date(from)), step: last.step, at: last.at })
  }
  if (cells.length === 0) return []
  return [...cells, { label: 'now', step: nowStep, at: now.getTime() }]
}
