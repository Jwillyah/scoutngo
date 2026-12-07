import type { SkyStep, StepMark } from '../core/skyStep.ts'

/*
 * THE STEPS THIS PHONE SHOWED (Batch SIMPLE-6, H12). Sky › Sunset draws how
 * the call moved over the afternoon ("3p ●●●○○ · 4p ●●●○○ · now ●●○○○")
 * from these marks only: a step is kept when the app worked the call out
 * and showed it (src/lib/useSkyCalls.ts, after the hold), never filled in
 * for an hour the app was closed. localStorage on this phone only, per spot
 * and event, dropped KEEP_MS after the event. Nothing is sent.
 *
 * A mark is added when the step changes, or MARK_EVERY_MS after the last
 * one, so an hour the app was open has a mark of its own.
 */
export const SKY_STEPS_KEY = 'scoutngo.skySteps.v1'
export const MARK_EVERY_MS = 15 * 60_000
const KEEP_MS = 36 * 3_600_000
const MAX_MARKS = 64

type Book = Record<string, { event: number; marks: StepMark[] }>

type Store = Pick<Storage, 'getItem' | 'setItem'>

const defaultStore = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

const isStep = (n: unknown): n is SkyStep => n === 1 || n === 2 || n === 3 || n === 4 || n === 5

function read(store: Store | null): Book {
  if (store === null) return {}
  try {
    const raw = store.getItem(SKY_STEPS_KEY)
    const b = raw === null ? {} : (JSON.parse(raw) as unknown)
    if (typeof b !== 'object' || b === null) return {}
    const out: Book = {}
    for (const [k, v] of Object.entries(b as Record<string, { event?: unknown; marks?: unknown }>)) {
      if (typeof v?.event !== 'number' || !Array.isArray(v.marks)) continue
      out[k] = { event: v.event, marks: v.marks.filter((m): m is StepMark => typeof (m as StepMark)?.at === 'number' && isStep((m as StepMark)?.step)) }
    }
    return out
  } catch {
    return {}
  }
}

/** The key one event's marks are kept under: the spot (as the held calls name it) and the event. */
export const stepsKey = (place: string, kind: 'sunrise' | 'sunset', event: Date): string => `${place}|${kind}|${event.getTime()}`

/** Keep the step shown now for an event. Returns the event's marks after. */
export function markStep(key: string, event: Date, step: SkyStep, now: Date, store: Store | null = defaultStore()): StepMark[] {
  const book = read(store)
  const had = book[key]?.marks ?? []
  const last = had[had.length - 1]
  const marks = last !== undefined && last.step === step && now.getTime() - last.at < MARK_EVERY_MS ? had : [...had, { at: now.getTime(), step }].slice(-MAX_MARKS)
  book[key] = { event: event.getTime(), marks }
  for (const [k, v] of Object.entries(book)) if (now.getTime() - v.event > KEEP_MS) delete book[k]
  if (marks !== had && store !== null) {
    try {
      store.setItem(SKY_STEPS_KEY, JSON.stringify(book))
    } catch {
      /* storage full or off: no strip, never an invented one */
    }
  }
  return marks
}

/** The marks kept for an event; none when nothing was kept. */
export function stepMarks(key: string, store: Store | null = defaultStore()): StepMark[] {
  return read(store)[key]?.marks ?? []
}
