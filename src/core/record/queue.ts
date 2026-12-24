/*
 * THE GRADE QUEUE (LEDGER-0, Addendum A). A by-eye grade is never published
 * when it is made: `npm run grade` appends it to docs/private/grade-queue.json
 * (gitignored), and `npm run grade:publish`, by hand once a week, moves the
 * entries 7 or more days old into public/record/grades/manual.json, sorted by
 * the event's date, never by when they were graded. The record must never
 * work as a log of where one person was and when.
 *
 * Pure: the scripts (scripts/record/grade.ts, grade-publish.ts) read and write.
 */
import { RECORD_SPOTS } from './spots.ts'
import type { RecordEvent } from './calls.ts'
import type { ManualGrade } from './scores.ts'

export const PUBLISH_AFTER_DAYS = 7
export const NOTE_MAX = 80
export const PUBLISH_MESSAGE = 'record: weekly grades'

const EVENTS: readonly RecordEvent[] = ['sunrise', 'sunset', 'moonrise']

/**
 * One grade from the command line: date, spot, event, grade, an optional note.
 * Sky grades are 1-5 (or "2-3"); a surf grade is a size range in ft with
 * the unit on it ("1-2ft").
 * Throws with the reason on anything else.
 */
export function parseGrade(args: readonly string[]): ManualGrade {
  const [date, spot, event, grade, ...rest] = args
  if (date === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('date: YYYY-MM-DD')
  if (spot === undefined || !RECORD_SPOTS.some((s) => s.id === spot)) throw new Error(`spot: one of ${RECORD_SPOTS.map((s) => s.id).join(', ')}`)
  let what: 'sky' | 'surf' = 'sky'
  const ev = event
  if (ev === undefined || !EVENTS.includes(ev as RecordEvent)) throw new Error('event: sunrise, sunset or moonrise')
  const m = /^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?(ft)?$/.exec(grade ?? '')
  if (m === null) throw new Error('grade: a number, or a range like 1-2')
  const lo = Number(m[1])
  const hi = m[2] === undefined ? lo : Number(m[2])
  if (hi < lo) throw new Error('grade: the range runs low to high')
  if (m[3] === 'ft') what = 'surf'
  if (what === 'sky' && (lo < 1 || hi > 5 || (lo * 2) % 1 !== 0 || (hi * 2) % 1 !== 0)) throw new Error('sky grade: 1-5, whole or half steps')
  if (what === 'surf' && (lo < 0 || hi > 40)) throw new Error('surf grade: a size range in ft')
  const note = rest.join(' ').trim()
  if (note.length > NOTE_MAX) throw new Error(`note: ${NOTE_MAX} characters at most`)
  const g: ManualGrade = { date, spot, event: ev as RecordEvent, what, grade: hi > lo ? [lo, hi] : lo, source: 'by eye' }
  return note.length > 0 ? { ...g, note } : g
}

const key = (g: ManualGrade) => `${g.date}|${g.spot}|${g.event}|${g.what}`

/** The queue with one grade added; a second grade for the same event replaces the first. Kept sorted by date. */
export function enqueue(queue: readonly ManualGrade[], g: ManualGrade): ManualGrade[] {
  return sortGrades([...queue.filter((q) => key(q) !== key(g)), g])
}

export function sortGrades(list: readonly ManualGrade[]): ManualGrade[] {
  return [...list].sort((a, b) => a.date.localeCompare(b.date) || a.spot.localeCompare(b.spot) || a.event.localeCompare(b.event) || a.what.localeCompare(b.what))
}

/** Only the public fields, in a fixed order: nothing the queue might carry beyond them goes public. */
export function publicGrade(g: ManualGrade): ManualGrade {
  const out: ManualGrade = { date: g.date, spot: g.spot, event: g.event, what: g.what, grade: g.grade, source: 'by eye' }
  return g.note !== undefined && g.note.length > 0 ? { ...out, note: g.note.slice(0, NOTE_MAX) } : out
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)

/** What grade:publish does on `today`: entries 7+ days old move into the public list; the rest stay queued. */
export function publish(queue: readonly ManualGrade[], published: readonly ManualGrade[], today: string): { queue: ManualGrade[]; published: ManualGrade[]; moved: number } {
  const ripe = queue.filter((g) => daysBetween(g.date, today) >= PUBLISH_AFTER_DAYS)
  const stay = queue.filter((g) => daysBetween(g.date, today) < PUBLISH_AFTER_DAYS)
  const merged = new Map(published.map((g) => [key(g), publicGrade(g)]))
  for (const g of ripe) merged.set(key(g), publicGrade(g))
  return { queue: sortGrades(stay), published: sortGrades([...merged.values()]), moved: ripe.length }
}

/** True when a date is old enough to publish on `today` (the backfill holds its own young rows the same way). */
export const ripeOn = (date: string, today: string): boolean => daysBetween(date, today) >= PUBLISH_AFTER_DAYS
