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
 *   surf       the beach's rating, "· storm surf" after it (SIMPLE-8d-2i, 2)
 *   fish       "Not today · storm"
 *   sky        only a clearing the app computed (src/core/skyCall.ts
 *              modelsClearBy), "Clearing ~5:30 PM"; else no sky call at all
 *
 * Nothing here says an area is clear of anything: with no warning in force
 * it returns null and the screens say what they say on any day.
 *
 * ONLY A STORM NOW OR WITHIN 3 H (SIMPLE-8d-0, section 5; 8d-1, 6). 13 Dec
 * 9:37 AM, Sandbridge: "Storm surf · blown out" and "— storm · no color call"
 * on a 5 kt calm morning. The marine zone (ANZ656) had a Gale Warning issued
 * 3:47 AM with onset Mon 14 Dec 10:00 AM and a Small Craft Advisory from Mon
 * 4 AM (api.weather.gov/alerts?zone=ANZ656, kept in
 * tests/data/alerts-2026-12-13-anz656.json); stormWarnings looked only at
 * the end, so a warning 24 h off was "in force". Now a warning counts only
 * from STORM_AHEAD_MS before its onset, and storm mode itself (stormNow) is
 * what happens at the spot from now to STORM_AHEAD_MS ahead: thunder, heavy
 * rain, or wind over the blown-out line. Not known: no storm, never a guess.
 */

import { HARD_OFFSHORE_KT } from './surfCall.ts'
import { MODERATE_MMH } from './rainNow.ts'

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

/*
 * SIMPLE-8d-2i, 2: "Storm surf" is an extra word after the beach's own rating, never in its place. 24 Dec
 * 12:49 the chip said "Storm surf · blown out" under the offshore Gale Warning while the Surf page said
 * "Good · Clean" for the same hour: the chip did not read the beach.
 */
export const STORM_SURF_WORDS = 'storm surf'
/** The beach's own wind at or over this, inside a gale or storm warning on the beach's own zone, and the chip adds "storm surf". */
export const STORM_SURF_WIND_KT = 25
export const STORM_FISH_WORDS = 'Not today · storm'

export interface StormAlertIn {
  event: string
  /** The NWS's onset (else effective); null or absent when it gave neither (then in force now). */
  onset?: Date | null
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
  /** When it starts (SIMPLE-8d-1d, 6): a card shown within STORM_AHEAD_MS of its onset has not started yet; null, in force now. */
  onset: Date | null
}

const rank = (event: string) => STORM_EVENTS.indexOf(event)

/** Storm mode looks this far ahead, and no further: a storm now or within 3 h (SIMPLE-8d-0, 5). */
export const STORM_AHEAD_MS = 3 * 3_600_000

/** The storm warnings in force at `now` or starting within STORM_AHEAD_MS, the most severe first (STORM_EVENTS order). One that starts tomorrow is not one. */
export function stormWarnings<A extends StormAlertIn>(alerts: readonly A[], now: Date): A[] {
  const t = now.getTime()
  return alerts.filter((a) => rank(a.event) >= 0 && (a.ends === null || a.ends.getTime() > t) && (a.onset == null || a.onset.getTime() <= t + STORM_AHEAD_MS)).sort((a, b) => rank(a.event) - rank(b.event))
}

/** The card the storm home opens with; null when no storm warning is in force. */
export function warningCard(alerts: readonly StormAlertIn[], now: Date, clock: (d: Date) => string): WarningCard | null {
  const a = stormWarnings(alerts, now)[0]
  if (a === undefined) return null
  const until = a.ends === null ? 'no end time given' : `until ${clock(a.ends)}`
  return { what: a.event, until, source: 'NWS', url: a.url, words: `${a.event} · ${until} · NWS`, onset: a.onset ?? null }
}

/* ------------------------------------------------------- storm mode now */

/** Sustained wind at the spot at or over this blows the water out, any side (the pill's own "blown out" line, src/core/surfCall.ts). */
export const STORM_WIND_KT = HARD_OFFSHORE_KT
/** A gust at or over this is a storm's gust: gale force, the NWS's Gale Warning line. */
export const STORM_GUST_KT = 34
/** Heavy rain: over the NWS's moderate line, 7.6 mm in the hour (src/core/rainNow.ts MODERATE_MMH). */
export const STORM_RAIN_MMH = MODERATE_MMH
/** Lightning this near (two of the 8 km strike cells) in the last STRIKE_FRESH_MS is thunder at the spot. */
export const THUNDER_KM = 16
export const STRIKE_FRESH_MS = 30 * 60_000
/** WMO weather codes for a thunderstorm (95, and 96/99 with hail). */
const THUNDER_CODES: ReadonlySet<number> = new Set([95, 96, 99])
const KT_PER_MPS = 1.943844

export interface StormHourIn {
  at: Date
  /** The one wind at the spot for that time (src/lib/windNow.ts windAt), m/s; null not known. */
  mps: number | null
  gustMps: number | null
  /** The forecast's WMO weather code for that hour; null not known. */
  code: number | null
  /** The forecast's rain for the hour, mm; null not known. */
  rainMm: number | null
}

export interface StormNowIn {
  now: Date
  /** The spot's hours from now to STORM_AHEAD_MS ahead (others are ignored). */
  hours: readonly StormHourIn[]
  /** The nearest lightning strike cell, its distance and frame; null none or not known. */
  strike: { km: number; frame: Date } | null
  /** The rain nowcast at the spot (src/lib/useFogRain.ts); null not known. */
  rain: { state: string; intensity: string | null; startsAt: Date | null } | null
}

export type StormWhy = 'thunder' | 'heavy rain' | 'wind'

/** Storm mode: why a storm is at the spot now or within STORM_AHEAD_MS, or null. An advisory or a warning on its own never turns it on. */
export function stormNow(i: StormNowIn): { why: StormWhy } | null {
  const t = i.now.getTime()
  const hours = i.hours.filter((h) => h.at.getTime() >= t - 30 * 60_000 && h.at.getTime() <= t + STORM_AHEAD_MS)
  const fresh = i.strike !== null && t - i.strike.frame.getTime() <= STRIKE_FRESH_MS && i.strike.km <= THUNDER_KM
  if (fresh || hours.some((h) => h.code !== null && THUNDER_CODES.has(h.code))) return { why: 'thunder' }
  const r = i.rain
  const heavyNow = r !== null && r.intensity === 'heavy' && (r.state === 'raining' || (r.state === 'starting' && r.startsAt !== null && r.startsAt.getTime() <= t + STORM_AHEAD_MS))
  if (heavyNow || hours.some((h) => h.rainMm !== null && h.rainMm > STORM_RAIN_MMH)) return { why: 'heavy rain' }
  if (hours.some((h) => (h.mps !== null && h.mps * KT_PER_MPS >= STORM_WIND_KT) || (h.gustMps !== null && h.gustMps * KT_PER_MPS >= STORM_GUST_KT))) return { why: 'wind' }
  return null
}

/*
 * A MARINE ALERT IS NOT A STORM SKY (SIMPLE-8d-2h, section 2). 23 Dec 12:23,
 * VB: the home said "Storm surf · blown out" and "storm · no color call"
 * under a Gale Warning that starts at 7 PM, the sunset at 4:52 PM. The cause
 * was not the alert: stormNow's wind clause fired on the forecast's gusts,
 * 34.6 kt at noon and 36.5 kt at 1 PM (Open-Meteo, fetched 23 Dec), before
 * the station's 22 kt was in; one switch then turned the surf, the fish and
 * the sky over together. Now each tile has its own gate:
 *   sky   thunder or heavy rain only (stormNow's 'thunder' and 'heavy rain');
 *         never wind, never an alert on its own
 *   surf  "Storm surf" only inside the hours of a gale or storm warning
 *         (STORM_SURF_EVENTS, onset to end), at the hour asked
 *   fish  storm mode as before (stormNow)
 */
/** The warnings whose hours are storm surf: gale force or more over the water. */
export const STORM_SURF_EVENTS: readonly string[] = ['Gale Warning', 'Storm Warning', 'Hurricane Force Wind Warning', 'Hurricane Warning', 'Tropical Storm Warning']

/** A gale or storm warning covers this hour: from its onset (none given: in force) to its end (none given: no end). */
export function stormSurfAt(alerts: readonly StormAlertIn[], at: Date): boolean {
  const t = at.getTime()
  return alerts.some((a) => STORM_SURF_EVENTS.includes(a.event) && (a.onset == null || a.onset.getTime() <= t) && (a.ends === null || a.ends.getTime() > t))
}

/** The sky's storm gate: thunder or heavy rain at the spot (stormNow); wind and alerts never gate the sky call. */
export const skyStormGate = (storm: { why: StormWhy } | null): boolean => storm !== null && storm.why !== 'wind'

export interface StormTiles {
  /** "storm surf", the chip's extra word, inside a gale or storm warning's hours with the beach's wind 25 kt or more; else null. */
  surf: string | null
  /** "Not today · storm" in storm mode; else null. */
  fish: string | null
  /** The sky's gate: null, the sky call stands; else the clearing the app computed, or null inside (no colour call). */
  sky: { clearing: string | null } | null
}

/** The tiles' words, each by its own gate (above). `clearsAt`: the computed clearing, or null. `alerts`: the NWS alerts here, the point's and the marine zone's. */
export function stormTiles(storm: { why: StormWhy } | null, now: Date, clearsAt: Date | null, clock: (d: Date) => string, alerts: readonly StormAlertIn[] = [], beachWindKt: number | null = null): StormTiles {
  const clearing = clearsAt !== null && clearsAt.getTime() - now.getTime() >= 60_000 ? `Clearing ~${clock(clearsAt)}` : null
  /* SIMPLE-8d-2i, 2: `alerts` the beach's own (src/core/beachAlerts.ts alertList), and the beach's wind 25 kt or more; a wind not known adds nothing. */
  const windy = beachWindKt !== null && Number.isFinite(beachWindKt) && beachWindKt >= STORM_SURF_WIND_KT
  return {
    surf: windy && stormSurfAt(alerts, now) ? STORM_SURF_WORDS : null,
    fish: storm === null ? null : STORM_FISH_WORDS,
    sky: skyStormGate(storm) ? { clearing } : null,
  }
}

/**
 * THE ONE SURF STATE (SIMPLE-8d-0, 5): the Surf tile's badge, its "clean
 * until" line and the home's "Clean now" card all read this, so they cannot
 * disagree. In storm mode the badge is the storm's and there is no clean window.
 */
export function surfTileState<W>(storm: { surf: string | null } | null, tag: string | null, window: W | null): { tag: string | null; window: W | null } {
  if (storm === null || storm.surf === null) return { tag, window }
  /* SIMPLE-8d-2i, 2: the beach's rating stays, the storm is the extra word. */
  return { tag: tag === null ? `${storm.surf.charAt(0).toUpperCase()}${storm.surf.slice(1)}` : `${tag} · ${storm.surf}`, window: null }
}
