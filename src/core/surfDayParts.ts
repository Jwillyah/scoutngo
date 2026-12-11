/*
 * A DAY IN THREE PARTS (SIMPLE-8c, 6; 10 Dec 7:32 PM, Long Beach Island set
 * beside Surfline: our Tue "6–8 · Very poor", Surfline's 8–12 ft orange in
 * the morning, then green). A storm swell is blown out in the morning and
 * cleans up when the wind turns offshore; one pill for the whole day, read
 * from the day's biggest hour, told a surfer not to go on the best day of
 * the week. Now each day is three parts, each its own quality step:
 *
 *   AM       DAY_PARTS[0]: 5 to 10 AM   (the hours you surf, FIRST_HOUR on)
 *   midday   DAY_PARTS[1]: 11 AM to 2 PM
 *   PM       DAY_PARTS[2]: 3 to 8 PM    (to LAST_HOUR)
 *
 *   a part   the quality most of its hours have (each hour's own call,
 *            src/core/surfCall.ts surfQuality); a tie goes to the worse one,
 *            never the kind one. No hour called: no step, and it says so.
 *   the day  the BEST part's quality, the earliest of equals; said with when
 *            it comes when an earlier part is worse: "Good by midday",
 *            "Good by afternoon" (dayQualityWords).
 *
 * Arithmetic only: the hour's clock hour and its quality in, steps out.
 */
import { surfQualityStep, stepWord, type QualityStep } from './surfWeekRows.ts'

export type DayPartName = 'AM' | 'midday' | 'PM'

/** The parts, by the hour's local clock hour (the series' hours sit at half past: 5 is 5:30 AM). */
export const DAY_PARTS: readonly { name: DayPartName; from: number; to: number; when: string }[] = [
  { name: 'AM', from: 5, to: 10, when: 'in the morning' },
  { name: 'midday', from: 11, to: 14, when: 'by midday' },
  { name: 'PM', from: 15, to: 20, when: 'by afternoon' },
]

export interface PartHourIn {
  /** The local clock hour, 0-23. */
  hour: number
  /** The hour's call quality (surfCall's words); null when not called. */
  quality: string | null
}

export interface DayPart {
  name: DayPartName
  /** The part's step; null when none of its hours was called. */
  step: QualityStep | null
  /** The quality words of an hour at that step (surfCall's), for the pill; null with no step. */
  quality: string | null
}

/** The three parts of one day, in order. */
export function dayParts(hours: readonly PartHourIn[]): DayPart[] {
  return DAY_PARTS.map((p) => {
    const inPart = hours.filter((h) => h.hour >= p.from && h.hour <= p.to)
    const counts = new Map<QualityStep, { n: number; quality: string }>()
    for (const h of inPart) {
      const s = surfQualityStep(h.quality)
      if (s === null || h.quality === null) continue
      const c = counts.get(s)
      counts.set(s, { n: (c?.n ?? 0) + 1, quality: c?.quality ?? h.quality })
    }
    let step: QualityStep | null = null
    let most = 0
    for (const [s, c] of counts) {
      /* Most hours wins; a tie goes to the worse step. */
      if (step === null || c.n > most || (c.n === most && s < step)) {
        step = s
        most = c.n
      }
    }
    return { name: p.name, step, quality: step === null ? null : (counts.get(step)?.quality ?? null) }
  })
}

/** The best part, the earliest of equals; null when no part has a step. */
export function bestPart(parts: readonly DayPart[]): { index: number; part: DayPart } | null {
  let out: { index: number; part: DayPart; step: QualityStep } | null = null
  for (let index = 0; index < parts.length; index += 1) {
    const p = parts[index]
    if (p.step === null) continue
    if (out === null || p.step > out.step) out = { index, part: p, step: p.step }
  }
  return out === null ? null : { index: out.index, part: out.part }
}

/**
 * When the best part comes, in words, or null: "by midday", "by afternoon"
 * when an earlier part has a step and it is worse; null when the best part is
 * the morning, or nothing earlier was called.
 */
export function bestWhen(parts: readonly DayPart[]): string | null {
  const b = bestPart(parts)
  if (b === null || b.index === 0) return null
  const earlierWorse = parts.slice(0, b.index).some((p) => p.step !== null && p.step < (b.part.step as QualityStep))
  return earlierWorse ? DAY_PARTS[b.index].when : null
}

/** The day's quality in words: the best part's step word, and when it comes ("Good by afternoon"); null when no part was called. */
export function dayQualityWords(parts: readonly DayPart[]): string | null {
  const b = bestPart(parts)
  if (b === null || b.part.step === null) return null
  const when = bestWhen(parts)
  return when === null ? stepWord(b.part.step) : `${stepWord(b.part.step)} ${when}`
}
