/*
 * THE MARINE ZONES NEAR A SPOT, AND THEIR ALERTS IN PLAIN WORDS
 * (SIMPLE-8d-2c, 6.1).
 *
 * WHY. 22 Dec: the NWS put a Gale Watch on the Virginia coastal waters
 * (ANZ656/658, Wed 7 PM to Thu 1 PM) and the Chesapeake Bay zones round
 * Cape Henry. The app asked for ONE marine zone, the one holding the spot's
 * 0.02° cell (src/lib/coastData.ts marineAlertsFor). A beach cell on the sand
 * holds no marine zone at all (weather.gov /zones?type=marine&point= answers
 * none), so the water a few hundred metres off it was never asked about.
 *
 * NOW the zones are looked for round the spot, every point snapped to its
 * own 0.02° cell before it leaves (the location gate, src/core/
 * locationGate.ts): the cell itself, then 8 bearings at 20 and 40 km. The
 * zones come back nearest first; their alerts are asked in one question by
 * id, kept once each (by the NWS's id), and one per event: the one for the
 * nearest zone (six Gale Watches came back for VB on 22 Dec, one per stretch
 * of water, each with its own window).
 *
 * The words are the alert's own: its event, its window (onset to ends, on
 * the spot's clock, src/core/alertStrip.ts alertTimeWords) and the wind its
 * WHAT line gives. No wind is invented: an alert whose text gives none is
 * said with its window only. Nothing here ever says the water is clear.
 */
import { alertTimeWords } from './alertStrip.ts'
import { offshoreBand } from './beachAlerts.ts'
import { destinationPoint, type LatLon } from './geo.ts'
import { cellCentre } from './locationGate.ts'

/** The rings looked at round the spot, metres. */
export const MARINE_RINGS_M = [20_000, 40_000] as const
export const MARINE_BEARINGS = [0, 45, 90, 135, 180, 225, 270, 315] as const

/** The cells asked for marine zones, nearest first, each once: the spot's own cell, then the rings. */
export function marineZoneCells(at: LatLon): LatLon[] {
  const pts = [at, ...MARINE_RINGS_M.flatMap((m) => MARINE_BEARINGS.map((b) => destinationPoint(at, b, m)))]
  const seen = new Set<string>()
  const out: LatLon[] = []
  for (const p of pts) {
    const c = { lat: cellCentre(p.lat), lon: cellCentre(p.lon) }
    const k = `${c.lat.toFixed(2)},${c.lon.toFixed(2)}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(c)
  }
  return out
}

/** Zone ids in the order first met (nearest first), each once, only well-formed ones (ANZ656). */
export function zonesInOrder(lists: readonly (readonly (string | undefined | null)[] | null)[]): string[] {
  const out: string[] = []
  for (const l of lists) for (const z of l ?? []) if (typeof z === 'string' && /^[A-Z]{3}\d{3}$/.test(z) && !out.includes(z)) out.push(z)
  return out
}

export interface ZoneAlertIn {
  id: string | null
  event: string
  /** The zones the alert names (its UGC codes). */
  zones: readonly string[]
  /** When it starts; null or left out: in force, or the NWS gave no time. */
  onset?: Date | null
}

/*
 * THE NEAREST ZONE'S WINDOW IS THE HEADLINE (SIMPLE-8d-2f 4b; Jwilly). Six
 * Gale Watches came back for VB on 22 Dec, one per stretch of water, each
 * with its own window. The one kept is the nearest zone's; when a farther
 * zone's same event starts earlier, the sheet adds "Starts earlier
 * offshore: Wed 4 PM" (`earlierOnset`). Never later, never the same hour.
 */

/**
 * Each alert once (the NWS's id), then one per event: the one naming the
 * nearest zone. `zones` nearest first. The kept alerts in that order.
 */
export function pickMarineAlerts<T extends ZoneAlertIn>(alerts: readonly T[], zones: readonly string[]): (T & { zone: string; earlierOnset: Date | null })[] {
  const rank = (a: T) => {
    const r = a.zones.map((z) => zones.indexOf(z)).filter((i) => i >= 0)
    return r.length === 0 ? Infinity : Math.min(...r)
  }
  const byId = new Map<string, T>()
  for (const a of alerts) {
    const k = a.id ?? `${a.event}|${a.zones.join(',')}`
    if (!byId.has(k)) byId.set(k, a)
  }
  const best = new Map<string, { a: T; r: number }>()
  for (const a of byId.values()) {
    const r = rank(a)
    if (r === Infinity) continue
    const had = best.get(a.event)
    if (had === undefined || r < had.r) best.set(a.event, { a, r })
  }
  /* The earliest start among the farther zones' alerts of the same event, when it is before the nearest one's (a nearest one already in force has nothing earlier to say). */
  const earlier = (a: T): Date | null => {
    const own = a.onset ?? null
    if (own === null) return null
    let first: Date | null = null
    for (const b of byId.values()) {
      if (b === a || b.event !== a.event || rank(b) === Infinity) continue
      const o = b.onset ?? null
      if (o !== null && o.getTime() < own.getTime() && (first === null || o.getTime() < first.getTime())) first = o
    }
    return first
  }
  return [...best.values()].sort((x, y) => x.r - y.r).map(({ a, r }) => ({ ...a, zone: zones[r], earlierOnset: earlier(a) }))
}

/** "Starts earlier offshore: Wed 4 PM" for the sheet; null when no farther zone starts earlier, or that start has passed. */
export function earlierOffshoreLine(a: { earlierOnset?: Date | null; onset?: Date | null }, now: Date, timeZone: string): string | null {
  const e = a.earlierOnset ?? null
  if (e === null || a.onset == null || a.onset.getTime() <= now.getTime()) return null
  return `${e.getTime() <= now.getTime() ? 'Started' : 'Starts'} earlier offshore: ${alertTimeWords(e, now, timeZone)}`
}

/**
 * The wind an alert's WHAT line gives, in knots: "South winds 25 to 30 kt
 * with gusts up to 40 kt" → { dir: 'South', lo: 25, hi: 30, gust: 40 }.
 * Null when its text gives no wind in knots.
 */
export function alertWindKt(description: string | null | undefined): { dir: string | null; lo: number; hi: number; gust: number | null } | null {
  const text = (description ?? '').replace(/\s+/g, ' ')
  const what = /\*\s*WHAT\.\.\.(.*?)(?:\*|$)/i.exec(text)?.[1] ?? text
  const m = /(?:\b([A-Za-z]+(?:\s+to\s+[A-Za-z]+)?)\s+)?winds?\s+(\d{1,3})(?:\s+to\s+(\d{1,3}))?\s+kt/i.exec(what)
  if (m === null) return null
  const lo = Number(m[2])
  const hi = m[3] === undefined ? lo : Number(m[3])
  const g = /gusts?\s+(?:up\s+to\s+)?(\d{1,3})\s+kt/i.exec(what)
  const dirWord = m[1] !== undefined && /^(north|south|east|west|northeast|northwest|southeast|southwest|variable)(\s+to\s+(north|south|east|west|northeast|northwest|southeast|southwest))?$/i.test(m[1]) ? m[1] : null
  return { dir: dirWord, lo, hi, gust: g === null ? null : Number(g[1]) }
}

export interface MarineAlertSay {
  event: string
  onset: Date | null
  ends: Date | null
  description?: string
}

/** The alert's window in words: "Wed 7 PM to Thu 1 PM", "until Thu 1 PM", "from Wed 7 PM", or "in force" when the NWS gave no times. */
export function marineWindowWords(a: Pick<MarineAlertSay, 'onset' | 'ends'>, now: Date, timeZone: string): string {
  const started = a.onset === null || a.onset.getTime() <= now.getTime()
  if (started) return a.ends === null ? 'in force' : `until ${alertTimeWords(a.ends, now, timeZone)}`
  const from = alertTimeWords(a.onset as Date, now, timeZone)
  return a.ends === null ? `from ${from}` : `${from} to ${alertTimeWords(a.ends, now, timeZone)}`
}

/** "south winds 25 to 30 kt, gusts to 40 kt", in the user's wind unit (`wind.of` turns knots into it, rounded); null when the text gives none. */
export interface WindSay {
  of: (kt: number) => number
  unit: string
}
export const KNOTS: WindSay = { of: (kt) => kt, unit: 'kt' }
export function marineWindWords(description: string | null | undefined, wind: WindSay = KNOTS): string | null {
  const w = alertWindKt(description)
  if (w === null) return null
  const n = (kt: number) => String(Math.round(wind.of(kt)))
  const range = w.lo === w.hi ? `${n(w.lo)} ${wind.unit}` : `${n(w.lo)} to ${n(w.hi)} ${wind.unit}`
  return `${w.dir === null ? 'winds' : `${w.dir.toLowerCase()} winds`} ${range}${w.gust === null ? '' : `, gusts to ${n(w.gust)} ${wind.unit}`}`
}

/** "Gale Watch, Wed 7 PM to Thu 1 PM: south winds 25 to 30 kt, gusts to 40 kt". */
export function marineAlertLine(a: MarineAlertSay, now: Date, timeZone: string, wind: WindSay = KNOTS): string | null {
  if (a.ends !== null && a.ends.getTime() <= now.getTime()) return null
  const w = marineWindWords(a.description, wind)
  return `${a.event}, ${marineWindowWords(a, now, timeZone)}${w === null ? '' : `: ${w}`}`
}

/** Every alert's line, in the order given; an ended one left out. Nothing for none, or none read. */
export function marineAlertLines(list: readonly { event: string; onset?: Date | null; ends: Date | null; description?: string; areaDesc?: string | null; zones?: readonly string[] }[] | null, now: Date, timeZone: string, wind: WindSay = KNOTS): string[] {
  return (list ?? []).flatMap((a) => {
    const l = marineAlertLine({ event: a.event, onset: a.onset ?? null, ends: a.ends, description: a.description }, now, timeZone, wind)
    /* SIMPLE-8d-2i, 1: water further out than the beach's says so (src/core/beachAlerts.ts offshoreBand). */
    const band = l === null ? null : offshoreBand(a)
    return l === null ? [] : [band === null ? l : `Offshore (${band.from}–${band.to} NM): ${l}`]
  })
}
