/*
 * WHAT THE SKY DID, KEPT ON THIS PHONE. After a sunrise or a sunset you can
 * say "It fired", "Meh" or "Nothing", with a photo if you like. Kept in
 * localStorage with the forecast's words beside it, so over time the log
 * says how far the forecast can be trusted here. Nothing is sent; the photo
 * is shrunk on the phone to a thumbnail and never leaves it.
 *
 * ENTRY #1 is 29 Oct 2026, sunrise at the Virginia Beach Fishing Pier: it
 * fired, under a low deck the forecast had at 87-100% overhead
 * (measurements/2026-10-29-sunrise.md). It is put in the first time the log
 * is read on a phone with no log.
 */
import { yoursChanged } from './backup.ts'
import type { PhotoFacts } from '../core/exif.ts'
import { zonedTimeToUtc } from '../core/timezone.ts'
import { callGrade, GRADE_WORD, stepMiss, stepsOfWords, stepsShown, STEP_WORD, type SkyStep } from '../core/skyStep.ts'

export const FIRE_LOG_KEY = 'scoutngo.fireLog.v1'

/* 'clear' (Batch F, Section 7): no cloud at all, so nothing to fire; not the same as cloud that stayed grey. */
export type FireOutcome = 'fired' | 'meh' | 'nothing' | 'clear'
export const OUTCOME_LABEL: Record<FireOutcome, string> = { fired: 'It fired', meh: 'Meh', nothing: 'Nothing', clear: 'Clear sky' }

/*
 * THE FIVE-STEP RATING (Batch SIMPLE-3, Section 3.5): one tap, changeable,
 * in the call's own steps so the hit rate can hold the two side by side.
 *
 * Batch SIMPLE-6, H12: the call itself is now said on these five steps
 * (src/core/skyStep.ts), and the buttons carry the call's own words:
 *
 *   Flat · A little · Some color · Good · Fire
 *   1      2          3            4      5
 *
 * The stored keys did not change and sit on the same five steps, one to one
 * ('nothing' 1 ... 'fired' 5), so a stored rating needs no rewrite: only its
 * label moved (Nothing -> Flat, Some -> Some color, Fired -> Fire). An older
 * entry with an outcome and no rating stays unrated: "fired" is Good or Fire
 * and "meh" A little or Some color, and which was not kept.
 *
 * The three-way outcome stays (the truth loop and the older entries read
 * it): Flat is nothing, A little and Some color are meh, Good and Fire fired.
 */
export type SkyRating = 'nothing' | 'little' | 'some' | 'good' | 'fired'
export const RATINGS: readonly SkyRating[] = ['nothing', 'little', 'some', 'good', 'fired']
export const RATING_STEP: Record<SkyRating, SkyStep> = { nothing: 1, little: 2, some: 3, good: 4, fired: 5 }
export const RATING_LABEL: Record<SkyRating, string> = { nothing: STEP_WORD[1], little: STEP_WORD[2], some: STEP_WORD[3], good: STEP_WORD[4], fired: STEP_WORD[5] }
export const OUTCOME_OF_RATING: Record<SkyRating, FireOutcome> = { nothing: 'nothing', little: 'meh', some: 'meh', good: 'fired', fired: 'fired' }

/** The steps a stored forecast named (src/core/skyStep.ts stepsOfWords: "Good · 4/5", or the old words, Unlikely 1-2). */
export const forecastSteps = stepsOfWords

/** A hit: the rating's step inside the forecast's steps (an old "Color unlikely" is 1-2, so either is a hit). */
export function ratingHit(rating: SkyRating, said: { lo: SkyStep; hi: SkyStep }): boolean {
  return stepMiss(RATING_STEP[rating], said) === 0
}

/**
 * A rated entry's graded call, for the log (SIMPLE-8d-2g 2): "called 1–2 ·
 * within one step", the call's range as it was kept, never rounded to one
 * number; null with no rating or no call kept.
 */
export function entryGraded(e: Pick<FireEntry, 'rating' | 'forecast'>): string | null {
  const said = stepsOfWords(e.forecast)
  if (e.rating == null || said === null) return null
  const r = RATING_STEP[e.rating]
  return `called ${stepsShown(said)} · ${GRADE_WORD[callGrade(said, { lo: r, hi: r })]}`
}

/** When the photo was taken, ms: its own offset when the camera wrote one, else its wall clock read in the spot's zone; null when it did not say. */
export function photoTakenAt(facts: PhotoFacts, timeZone: string): number | null {
  if (facts.at !== null && facts.atHasOffset) return facts.at
  if (facts.wallClock !== null) {
    const [d, t] = facts.wallClock.split(' ')
    if (d !== undefined && t !== undefined) {
      const at = zonedTimeToUtc(d.replace(/:/g, '-'), t.slice(0, 5), timeZone)
      if (at !== null) return at.getTime() + (Number(t.slice(6, 8)) || 0) * 1000
    }
  }
  return facts.at
}

export interface FireEntry {
  id: string
  /** The venue's own date of the event, YYYY-MM-DD. */
  date: string
  event: 'sunrise' | 'sunset'
  place: string
  outcome: FireOutcome
  /** What the forecast said beforehand, when it was shown: "Good · 4/5" since H12; older entries "Color possible", "Fire possible". */
  forecast: string | null
  /** A thumbnail as a data URL, made on the phone. */
  photo: string | null
  /** The five-step rating (Batch SIMPLE-3, Section 3.5); older entries have none. */
  rating?: SkyRating | null
  /** When the photo was taken (its Exif DateTimeOriginal), ms; null when it did not say. */
  photoAt?: number | null
}

export const FIRST_ENTRY: FireEntry = {
  id: '2026-10-29-sunrise-vb-pier',
  date: '2026-10-29',
  event: 'sunrise',
  place: 'Virginia Beach Fishing Pier',
  outcome: 'fired',
  forecast: null,
  photo: null,
}

const valid = (e: unknown): e is FireEntry => {
  const x = e as Partial<FireEntry> | null
  return (
    typeof x?.id === 'string' &&
    typeof x.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.date) &&
    (x.event === 'sunrise' || x.event === 'sunset') &&
    typeof x.place === 'string' &&
    (x.outcome === 'fired' || x.outcome === 'meh' || x.outcome === 'nothing' || x.outcome === 'clear')
  )
}

export function parseFireLog(raw: string | null): FireEntry[] | null {
  if (raw === null) return null
  try {
    const list = JSON.parse(raw) as unknown
    return Array.isArray(list) ? list.filter(valid).map((e) => ({ ...e, forecast: e.forecast ?? null, photo: typeof e.photo === 'string' && e.photo.startsWith('data:image/') ? e.photo : null, rating: RATINGS.includes(e.rating as SkyRating) ? e.rating : null, photoAt: typeof e.photoAt === 'number' && Number.isFinite(e.photoAt) ? e.photoAt : null })) : []
  } catch {
    return []
  }
}

export function readFireLog(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): FireEntry[] {
  try {
    const list = parseFireLog(storage.getItem(FIRE_LOG_KEY))
    if (list !== null) return list
    storage.setItem(FIRE_LOG_KEY, JSON.stringify([FIRST_ENTRY]))
    return [FIRST_ENTRY]
  } catch {
    return [FIRST_ENTRY]
  }
}

/** Adds or replaces the entry for the same day, event and place. Newest first. */
export function withEntry(log: readonly FireEntry[], entry: FireEntry): FireEntry[] {
  return [entry, ...log.filter((e) => !(e.date === entry.date && e.event === entry.event && e.place === entry.place))].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

export function writeFireLog(log: readonly FireEntry[], storage: Pick<Storage, 'setItem'> = localStorage): boolean {
  try {
    storage.setItem(FIRE_LOG_KEY, JSON.stringify(log))
    yoursChanged()
    return true
  } catch {
    /* Full, usually with photos: the caller says it was not kept. */
    return false
  }
}

/**
 * How often it fired when the forecast said colour (Some color or better,
 * the old Possible and Likely): "fired 3 of 4 times"; and, of the entries
 * rated in five steps against a call, how many sat on the call's step
 * (`hits`) and how many within one step of it (`near`, hits included).
 *
 * Batch SIMPLE-6, H12: `said` used to test /likely|possible/, which
 * "Color unlikely" matches, so every Skip counted as the forecast saying
 * colour. Now it is the steps.
 */
export function trackRecord(log: readonly FireEntry[]): { said: number; fired: number; rated: number; hits: number; near: number } {
  const said = log.filter((e) => (stepsOfWords(e.forecast)?.lo ?? 0) >= 3)
  const misses = log.flatMap((e) => {
    const steps = stepsOfWords(e.forecast)
    return e.rating == null || steps === null ? [] : [stepMiss(RATING_STEP[e.rating], steps)]
  })
  return { said: said.length, fired: said.filter((e) => e.outcome === 'fired').length, rated: misses.length, hits: misses.filter((m) => m === 0).length, near: misses.filter((m) => m <= 1).length }
}
