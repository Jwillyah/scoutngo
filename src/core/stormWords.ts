/*
 * STORM MODE, THE WORDS (Batch SIMPLE-4, Section 4.1).
 *
 * In a storm the home spoke as on any other day: tiles called surf and fish
 * as if the water were fishable, and the NWS's warning was one small line of
 * event names (src/components/TileHome.tsx, `alertWords`) with no end time
 * and no way to its text. Storm mode is a fact the NWS states, never a guess
 * of ours: a warning in force at the spot or its marine zone, of a kind
 * that is about wind, water or a storm (STORM_EVENTS). Then:
 *
 *   the card   first, in plain words: what, until when (the NWS's own end;
 *              "no end time given" when it gave none, never a guess), "NWS",
 *              and its text a tap away (the alert's weather.gov page)
 *   surf       "Storm surf · blown out"
 *   fish       "Not today · storm"
 *   sky        only a clearing the app computed (src/core/skyCall.ts
 *              modelsClearBy), "Clearing ~5:30 PM"; else no sky call at all
 *
 * Nothing here says an area is clear of anything: with no warning in force
 * it returns null and the screens say what they say on any day.
 */

/** The NWS warnings that make the home a storm home: wind, water and storm. Advisories and watches do not. */
export const STORM_EVENTS: readonly string[] = [
  'Tornado Warning',
  'Severe Thunderstorm Warning',
  'Hurricane Warning',
  'Hurricane Force Wind Warning',
  'Tropical Storm Warning',
  'Storm Warning',
  'Storm Surge Warning',
  'Gale Warning',
  'High Wind Warning',
  'Extreme Wind Warning',
  'Special Marine Warning',
  'Coastal Flood Warning',
  'Flash Flood Warning',
]

export const STORM_SURF_WORDS = 'Storm surf · blown out'
export const STORM_FISH_WORDS = 'Not today · storm'

export interface StormAlertIn {
  event: string
  /** The NWS's end; null when it gave none. */
  ends: Date | null
  /** The alert's page on weather.gov; null when it has none. */
  url: string | null
}

export interface WarningCard {
  /** "Gale Warning". */
  what: string
  /** "until 6:00 PM", or "no end time given". */
  until: string
  source: 'NWS'
  /** Where a tap goes for the NWS's text; null when it gave no page. */
  url: string | null
  /** "Gale Warning · until 6:00 PM · NWS". */
  words: string
}

const rank = (event: string) => STORM_EVENTS.indexOf(event)

/** The storm warnings in force at `now`, the most severe first (STORM_EVENTS order). */
export function stormWarnings<A extends StormAlertIn>(alerts: readonly A[], now: Date): A[] {
  return alerts.filter((a) => rank(a.event) >= 0 && (a.ends === null || a.ends.getTime() > now.getTime())).sort((a, b) => rank(a.event) - rank(b.event))
}

/** The card the storm home opens with; null when no storm warning is in force. */
export function warningCard(alerts: readonly StormAlertIn[], now: Date, clock: (d: Date) => string): WarningCard | null {
  const a = stormWarnings(alerts, now)[0]
  if (a === undefined) return null
  const until = a.ends === null ? 'no end time given' : `until ${clock(a.ends)}`
  return { what: a.event, until, source: 'NWS', url: a.url, words: `${a.event} · ${until} · NWS` }
}

/** The tiles' words in a storm; null when no storm warning is in force. `clearsAt`: the computed clearing, or null. */
export function stormTiles(alerts: readonly StormAlertIn[], now: Date, clearsAt: Date | null, clock: (d: Date) => string): { surf: string; fish: string; sky: string | null } | null {
  if (stormWarnings(alerts, now).length === 0) return null
  const sky = clearsAt !== null && clearsAt.getTime() - now.getTime() >= 60_000 ? `Clearing ~${clock(clearsAt)}` : null
  return { surf: STORM_SURF_WORDS, fish: STORM_FISH_WORDS, sky }
}
