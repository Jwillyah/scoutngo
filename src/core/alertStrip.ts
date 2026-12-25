/*
 * THE HOME'S ONE ALERT STRIP (Addendum 6, G5).
 *
 * WHY. 6 Dec at 9:17 AM the home showed "Small Craft Advisory" as a big red
 * bar with no time, while the NWS had it starting at midnight and running to
 * Tue 7 AM; with the fog card under it the tiles were pushed down. The bar
 * joined event names only (src/components/TileHome.tsx `alertWords`), the
 * alerts were parsed without their onset, and every alert wore the hazard red.
 *
 * NOW one strip, at most STRIP_MAX_LINES lines, each one line:
 *
 *   upcoming   "Small Craft Advisory · starts midnight → Tue 7 AM"
 *   active     "Small Craft Advisory · until Tue 7 AM"
 *   no end     "… · until further notice" (active), "… · starts 10 PM" (upcoming)
 *   no times   "… · in force" (the NWS listed it as active and gave neither)
 *
 * The window is the NWS's own: onset (else effective) to ends (else
 * expires), read on the spot's clock through src/core/timezone.ts. Nothing
 * is invented: a missing time is said as missing, never filled in.
 * Short words, so the window fits one line at 390 px (ux-rules 4: shorten
 * the words before the font): a time today is its clock alone ("starts 10
 * PM"), the midnight straight after today is "midnight"; on the strip the
 * event's name gives way (an ellipsis) before its window does, its times
 * are the narrow strip's ("8:30p", "7a", src/core/timezone.ts
 * formatShortClock), and the sheet says it whole.
 * Red ('warn') only for a Warning in force; advisories, watches, statements
 * and anything still to come are amber. The fog's line (src/core/fogRisk.ts
 * fogSay, through fogStripLine) shares the strip: no second card.
 */
import { fogSay, type FogHour } from './fogRisk.ts'
import { currentClockHours, formatClock, formatShortClock, formatShortHour, wallClock, zoneDateFormatter } from './timezone.ts'

export const STRIP_MAX_LINES = 2
/** A fog window starting within this is said on the strip (the old fog card's 3 h). */
export const FOG_STRIP_AHEAD_MS = 3 * 3_600_000

export interface StripAlertIn {
  event: string
  /** The NWS's onset, else its effective time; null when it gave neither. */
  onset: Date | null
  /** The NWS's ends, else its expires; null when it gave neither. */
  ends: Date | null
  /** The alert on api.weather.gov; null when none. */
  url: string | null
  headline?: string
  description?: string
  sender?: string
  /** POLISH-3 4: the NWS zones (UGC codes) it is issued for, for the sheet's small map. */
  zones?: readonly string[]
}

/** 'quiet': a band of water further out than the beach's (SIMPLE-8d-2i, 1, src/core/beachAlerts.ts offshoreLine), never the red header. */
export type StripTone = 'warn' | 'amber' | 'fog' | 'quiet'

export interface StripLine {
  kind: 'alert' | 'fog' | 'offshore'
  tone: StripTone
  words: string
  /** The words in two for the strip: the event's name (or the fog's line) and its window in the narrow clock ("starts 8:30p → Wed 7:30a"); `when` null for fog. */
  head: string
  when: string | null
  state: 'active' | 'upcoming' | null
  alert: StripAlertIn | null
}

const dateOf = (d: Date, tz: string) => zoneDateFormatter(tz).format(d)
const dayIndex = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000
const isWarning = (event: string) => /\bwarning$/i.test(event.trim())

/**
 * A time on the spot's clock, said from `now`: "10 PM" (today), "midnight"
 * (the one straight after today, on a 12 hour clock), "Tue 7 AM" (within the
 * week), "Dec 14 7 AM" (further).
 */
export function alertTimeWords(at: Date, now: Date, timeZone: string, short = false): string {
  const clock = short ? (wallClock(at, timeZone)?.minute === 0 && currentClockHours() === 12 ? formatShortHour(at, timeZone) : formatShortClock(at, timeZone)) : formatClock(at, timeZone).replace(/:00 /, ' ')
  const days = dayIndex(dateOf(at, timeZone)) - dayIndex(dateOf(now, timeZone))
  const hour = wallClock(at, timeZone)?.hour ?? 12
  if (days === 0) return clock
  if (days === 1 && hour === 0 && wallClock(at, timeZone)?.minute === 0 && /(AM|a)$/.test(clock)) return 'midnight'
  if (days >= 1 && days < 7) return `${new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone }).format(at)} ${clock}`
  return `${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone }).format(at)} ${clock}`
}

/** The alert's window from `now`: null once it has ended. */
export function alertWindow(a: Pick<StripAlertIn, 'onset' | 'ends'>, now: Date, timeZone: string, short = false): { state: 'active' | 'upcoming'; words: string } | null {
  const t = now.getTime()
  if (a.ends !== null && a.ends.getTime() <= t) return null
  const end = a.ends === null ? null : alertTimeWords(a.ends, now, timeZone, short)
  if (a.onset !== null && a.onset.getTime() > t) return { state: 'upcoming', words: `starts ${alertTimeWords(a.onset, now, timeZone, short)}${end === null ? '' : ` → ${end}`}` }
  if (end !== null) return { state: 'active', words: `until ${end}` }
  return { state: 'active', words: a.onset === null ? 'in force' : 'until further notice' }
}

/** One alert's line; null once it has ended. */
export function alertLine(a: StripAlertIn, now: Date, timeZone: string): StripLine | null {
  const w = alertWindow(a, now, timeZone)
  if (w === null) return null
  return { kind: 'alert', tone: w.state === 'active' && isWarning(a.event) ? 'warn' : 'amber', words: `${a.event.trim()} · ${w.words}`, head: a.event.trim(), when: alertWindow(a, now, timeZone, true)?.words ?? w.words, state: w.state, alert: a }
}

/**
 * The fog's line for the strip: the fog's own phrase (src/core/fogRisk.ts
 * fogPhrase, through fogSay) when there is fog to say now, or a window
 * starting within FOG_STRIP_AHEAD_MS; else null.
 */
export function fogStripLine(f: { line: string | null; now: FogHour | null; windows: readonly { from: Date; level: string }[] } | null, now: Date): string | null {
  if (f === null || f.line === null) return null
  if (f.now?.lowVis != null || fogSay(f.now) !== null) return f.line
  const soon = f.windows.some((w) => w.from.getTime() > now.getTime() && w.from.getTime() - now.getTime() <= FOG_STRIP_AHEAD_MS)
  return soon ? f.line : null
}

const ORDER = (l: StripLine, fogNow: boolean): number => (l.kind === 'offshore' ? 5 : l.tone === 'warn' ? 0 : l.kind === 'fog' ? (fogNow ? 1 : 4) : l.state === 'active' ? 2 : 3)

/**
 * The strip's lines, at most STRIP_MAX_LINES: warnings in force first, then
 * fog seen now, advisories in force, what is still to come (soonest first),
 * then fog that is only possible. Duplicates (the point's and the marine
 * zone's same event and window) said once. `more`: how many did not fit;
 * `all`: every line in that order (the sheet lists them all).
 */
export function alertStrip(alerts: readonly StripAlertIn[], fog: { words: string; now: boolean } | null, now: Date, timeZone: string, offshore: readonly string[] = []): { lines: StripLine[]; all: StripLine[]; more: number; tone: StripTone | null } {
  const seen = new Set<string>()
  const lines: StripLine[] = []
  const byStart = [...alerts].sort((a, b) => (a.onset?.getTime() ?? 0) - (b.onset?.getTime() ?? 0))
  for (const a of byStart) {
    const l = alertLine(a, now, timeZone)
    if (l === null || seen.has(l.words)) continue
    seen.add(l.words)
    lines.push(l)
  }
  if (fog !== null) lines.push({ kind: 'fog', tone: 'fog', words: fog.words, head: fog.words, when: null, state: fog.now ? 'active' : null, alert: null })
  /* SIMPLE-8d-2i, 1: the water further out, one quiet line each, after everything the beach has. */
  for (const w of offshore) lines.push({ kind: 'offshore', tone: 'quiet', words: w, head: w, when: null, state: null, alert: null })
  const fogNow = fog?.now === true
  const sorted = lines.map((l, i) => ({ l, i })).sort((a, b) => ORDER(a.l, fogNow) - ORDER(b.l, fogNow) || a.i - b.i).map((x) => x.l)
  const shown = sorted.slice(0, STRIP_MAX_LINES)
  const tone: StripTone | null = shown.some((l) => l.tone === 'warn') ? 'warn' : shown.some((l) => l.tone === 'amber') ? 'amber' : shown.some((l) => l.tone === 'fog') ? 'fog' : shown.length > 0 ? 'quiet' : null
  return { lines: shown, all: sorted, more: sorted.length - shown.length, tone }
}
