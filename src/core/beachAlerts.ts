/*
 * WHICH ALERT BELONGS TO THE BEACH (SIMPLE-8d-2i, section 1).
 *
 * WHY. 24 Dec 12:49, Virginia Beach: Home showed a red Gale Warning while
 * the Weather page showed only a Small Craft Advisory. The gale (reissued
 * 12:44 PM, api.weather.gov/alerts/active, kept in
 * tests/data/alerts-2026-12-24-vb.json) is for ANZ686/ANZ688, "Waters from
 * Cape Charles Light to Virginia - North Carolina Border from 20 to 60 NM".
 * The beach's own water is ANZ656/ANZ658, "out 20 NM", under a Small Craft
 * Advisory until Sat 4 AM. Home asked the marine zones within 40 km of the
 * spot (src/lib/coastData.ts marineAlertsFor) and put every one in the
 * strip; the Weather page said the point's alerts only. Two lists.
 *
 * NOW one selector (`alertList`) for Home's strip, the alerts sheet and the
 * Weather page: the beach's alerts are the point's and the nearshore zones'
 * (0 to 20 NM, the zone the spot sits on); a zone the NWS names as further
 * out ("from 20 to 60 NM", an offshore zone) is said as one quiet line,
 * "Offshore (20–60 NM): Gale Warning until 10 PM", never the red header and
 * never the storm card. Nothing here says the water is clear of anything.
 */
import { alertTimeWords } from './alertStrip.ts'

export interface ListAlertIn {
  event: string
  onset?: Date | null
  ends: Date | null
  /** The NWS's area words ("... out 20 NM", "... from 20 to 60 NM"); absent when not kept. */
  areaDesc?: string | null
  headline?: string | null
  /** The zones the NWS names it for (UGC codes). */
  zones?: readonly string[]
}

/** "from 20 to 60 NM", "20 to 40 NM": the near edge of a band of water further out than the beach's own. */
const BAND = /\b(?:from\s+)?(\d{1,3})\s+to\s+(\d{1,3})\s*NM\b/i
/** NWS offshore forecast zones (ANZ8xx, AMZ8xx, GMZ8xx): open ocean, never a beach's own water. */
const OFFSHORE_ZONE = /^[A-Z]{2}Z8\d\d$/

/**
 * The band of water an alert is for, when it is further out than the
 * nearshore zones: { from, to } in NM, or null (the nearshore zone, a land
 * zone, or the NWS gave no words that say otherwise). Every area it names
 * must be further out: an alert naming the beach's own zone too is the
 * beach's.
 */
export function offshoreBand(a: Pick<ListAlertIn, 'areaDesc' | 'zones'>): { from: number; to: number } | null {
  const parts = (a.areaDesc ?? '').split(';').map((s) => s.trim()).filter((s) => s !== '')
  if (parts.length > 0) {
    let from = Infinity
    let to = 0
    for (const p of parts) {
      const m = BAND.exec(p)
      if (m === null || Number(m[1]) < 20) return null
      from = Math.min(from, Number(m[1]))
      to = Math.max(to, Number(m[2]))
    }
    return { from, to }
  }
  const z = a.zones ?? []
  return z.length > 0 && z.every((x) => OFFSHORE_ZONE.test(x)) ? { from: 20, to: 60 } : null
}

/** The one alert list: the beach's (point and nearshore, each event and window once) and the offshore ones. */
export function alertList<P extends ListAlertIn, M extends ListAlertIn>(point: readonly P[], marine: readonly M[]): { beach: (P | M)[]; offshore: (P | M)[] } {
  const beach: (P | M)[] = []
  const offshore: (P | M)[] = []
  const seen = new Set<string>()
  for (const a of [...point, ...marine] as (P | M)[]) {
    const k = `${a.event}|${a.onset?.getTime() ?? ''}|${a.ends?.getTime() ?? ''}`
    const far = offshoreBand(a) !== null
    const key = `${far ? 'o' : 'b'}|${k}`
    if (seen.has(key)) continue
    seen.add(key)
    ;(far ? offshore : beach).push(a)
  }
  return { beach, offshore }
}

/** "Offshore (20–60 NM): Gale Warning until 10 PM"; null once it has ended. */
export function offshoreLine(a: ListAlertIn, now: Date, timeZone: string): string | null {
  const band = offshoreBand(a)
  if (band === null) return null
  if (a.ends !== null && a.ends.getTime() <= now.getTime()) return null
  const started = a.onset == null || a.onset.getTime() <= now.getTime()
  const when = started ? (a.ends === null ? 'in force' : `until ${alertTimeWords(a.ends, now, timeZone)}`) : `from ${alertTimeWords(a.onset as Date, now, timeZone)}`
  return `Offshore (${band.from}–${band.to} NM): ${a.event.trim()} ${when}`
}

/** Every offshore line, each once, in the order given. */
export function offshoreLines(list: readonly ListAlertIn[], now: Date, timeZone: string): string[] {
  const out: string[] = []
  for (const a of list) {
    const l = offshoreLine(a, now, timeZone)
    if (l !== null && !out.includes(l)) out.push(l)
  }
  return out
}
