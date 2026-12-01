import { useEffect, useState } from 'react'
import { localDate } from '../core/moonTimes.ts'
import { distanceMeters, type LatLon } from '../core/geo.ts'
import { aboutHere } from '../core/awayWords.ts'
import { nextEvents } from '../core/skyFire.ts'
import { fireVerdict } from '../core/fireOutlook.ts'
import { afterglowWindow } from '../core/afterglow.ts'
import { specialNameOf, strong, type Special } from '../core/specialLight.ts'
import { getSunPosition } from '../core/sun.ts'
import { fetchFirePaths, nearestHour, pathsAt } from './skyFireData.ts'
import { fetchSpecialWeek, specialsFrom } from './specialLightData.ts'
import { specialName, type Place } from './placeGroups.ts'

/*
 * NEAR YOU IN THE NEXT 24 HOURS, ON OPENING (field test, 30 Oct).
 *
 * When the app opens, or comes back after more than six hours, and the
 * phone's location is shared or a home spot is set: up to three special-light
 * windows within NEAR_MI of you, at your saved spots and where you are. Tap
 * one to go to that spot and time; "Not now" hides it until tomorrow.
 *
 * Worked out on this phone from the same weather store every screen reads
 * (src/lib/weatherStore.ts): the same Open-Meteo requests the Special tab and
 * Sky fire make, for at most NEAR_PLACES places. Nothing new leaves the
 * phone, and where you are is not kept.
 */
export const NEAR_MI = 25
const NEAR_M = NEAR_MI * 1609.344
export const NEAR_PLACES = 2
export const NEAR_ITEMS = 3
export const RETURN_AFTER_MS = 6 * 3_600_000
/*
 * HOW FAR AHEAD THE BANNER LOOKS (Batch SIMPLE-3, Section 6.2). 21 Nov 5:08 PM
 * the map said "God rays likely 7:00-9:00 AM · Sandbridge" for the next
 * morning, 14 hours off, with no day on it. A banner over the map is for what
 * is about to happen: windows that start within BANNER_AHEAD_MS (12 hours),
 * and one that starts on another day says so ("tomorrow").
 */
export const BANNER_AHEAD_MS = 12 * 3_600_000

export interface NearPlace {
  name: string
  at: LatLon
  /** Metres from you. */
  m: number
}

export interface NearItem {
  /** "Fog possible 6–8 AM · Rudee Inlet" */
  line: string
  place: NearPlace
  at: Date
  /**
   * When what it names is over (Batch FIX, Section 2.2; "Sky color at sunrise
   * possible 6:43 AM" was still up at 7:05): a window's end, and for the
   * colour at a sunrise or sunset the end of its colour window
   * (src/core/afterglow.ts afterglowWindow: at sunrise, the sunrise itself;
   * at sunset, AFTERGLOW_MIN after it).
   */
  until: Date
}

/* ------------------------------------------------------------- the setting */

const KEY = 'scoutngo.nearMe.v1'
const SNOOZE = 'scoutngo.nearMe.snooze.v1'
const SEEN = 'scoutngo.nearMe.seen.v1'
const EVENT = 'scoutngo:nearMe'

export function readNearMe(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function useNearMeSetting(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(readNearMe)
  useEffect(() => {
    const f = () => setOn(readNearMe())
    window.addEventListener(EVENT, f)
    return () => window.removeEventListener(EVENT, f)
  }, [])
  return [
    on,
    (next) => {
      try {
        localStorage.setItem(KEY, next ? 'on' : 'off')
      } catch {
        /* Not kept. */
      }
      window.dispatchEvent(new Event(EVENT))
    },
  ]
}

const dayOf = (t: number) => new Date(t).toDateString() // clock-audit: data, a day key, never shown

/** "Not now": hidden until tomorrow, on this phone's calendar. */
export function snoozeNearMe(now: number = Date.now()): void {
  try {
    localStorage.setItem(SNOOZE, dayOf(now))
  } catch {
    /* Not kept: it shows again next time. */
  }
}

/** Whether to show it now: on, not snoozed today, and a first open or a return after six hours. */
export function nearMeDue(now: number = Date.now(), firstOpen: boolean): boolean {
  try {
    if (!readNearMe()) return false
    if (localStorage.getItem(SNOOZE) === dayOf(now)) return false
    const seen = Number(localStorage.getItem(SEEN) ?? '0')
    return firstOpen || now - seen > RETURN_AFTER_MS
  } catch {
    return false
  }
}

export function markNearMeSeen(now: number = Date.now()): void {
  try {
    localStorage.setItem(SEEN, String(now))
  } catch {
    /* Not kept. */
  }
}

/* ---------------------------------------------------------------- the list */

/** Places within NEAR_MI of `you`, nearest first, at most NEAR_PLACES; where you are counts as one. */
export function placesNear(you: { at: LatLon; name: string }, spots: readonly { name: string; at: LatLon }[]): NearPlace[] {
  const all = [{ ...you, m: 0 }, ...spots.map((s) => ({ ...s, m: distanceMeters(you.at, s.at) }))]
  /* A spot within 1 km of you is where you are: one place, its own name. */
  const merged = all.filter((p, i) => i === 0 || p.m > SAME_PLACE_M)
  const named = merged.map((p, i) => (i === 0 ? { ...p, name: all.find((s, j) => j > 0 && s.m <= SAME_PLACE_M)?.name ?? p.name } : p))
  return named.filter((p) => p.m <= NEAR_M).sort((a, b) => a.m - b.m).slice(0, NEAR_PLACES)
}

/** When a window is over: its end; for the colour at one sunrise or sunset (an instant, from Sky fire), the end of its colour window. */
export function nearEnd(s: Pick<Special, 'kind' | 'event' | 'from' | 'to'>): Date {
  return s.kind === 'fire' && s.event !== undefined && s.from.getTime() === s.to.getTime() ? afterglowWindow(s.event, s.to).to : s.to
}

/** The windows that start within the next BANNER_AHEAD_MS and are not over, soonest first, at most NEAR_ITEMS. */
export function pickNear(found: readonly { s: Special; place: NearPlace }[], now: number, clock: (d: Date) => string, place: Place, timeZone: string | null = null): NearItem[] {
  return found
    .filter(({ s }) => nearEnd(s).getTime() > now && s.from.getTime() < now + BANNER_AHEAD_MS)
    .sort((a, b) => a.s.from.getTime() - b.s.from.getTime())
    .slice(0, NEAR_ITEMS)
    .map(({ s, place: p }) => {
      const from = new Date(Math.max(s.from.getTime(), now))
      const when0 = s.kind === 'fire' ? clock(new Date((s.from.getTime() + s.to.getTime()) / 2)) : `${clock(from)}–${clock(s.to)}`
      /* Another calendar day than now's, in the venue's zone, is said: "tomorrow 7:00 AM–9:00 AM". */
      const when = timeZone !== null && localDate(from, timeZone) !== localDate(new Date(now), timeZone) ? `tomorrow ${when0}` : when0
      const until = nearEnd(s)
      return { line: `${s.kind === 'fire' ? specialNameOf(s) : specialName(s.kind, place)} ${s.word} ${when} · ${p.name}`, place: p, at: from, until }
    })
}

/** Asks the shared store for each place's week, and Sky fire's next event at the nearest. */
export async function nearMeItems(places: readonly NearPlace[], now: number, clock: (d: Date) => string, place: Place, timeZone: string | null = null): Promise<NearItem[]> {
  const found: { s: Special; place: NearPlace }[] = []
  for (const p of places) {
    const week = await fetchSpecialWeek(p.at)
    if (week !== null) for (const s of specialsFrom(week.week, p.at, place === 'inland' ? () => null : week.seaCAt)) if (strong(s)) found.push({ s, place: p })
  }
  const nearest = places[0]
  if (nearest !== undefined) {
    const events = nextEvents(new Date(now), nearest.at)
    for (const kind of ['sunrise', 'sunset'] as const) {
      const event = events[kind]
      if (event === null || event.getTime() < now || event.getTime() > now + BANNER_AHEAD_MS) continue
      const data = await fetchFirePaths(nearest.at, getSunPosition(event, nearest.at.lat, nearest.at.lon).azimuth, event.toISOString().slice(0, 10))
      const paths = data === null ? [] : pathsAt(data, nearestHour(event))
      const v = paths.length === 0 ? null : fireVerdict(paths, { event, kind, venue: nearest.at })
      if (v !== null && v.word !== 'unlikely') found.push({ s: { kind: 'fire', event: kind, from: event, to: event, agree: v.agree, of: v.of, word: v.word, why: '' }, place: nearest })
    }
  }
  return pickNear(found, now, clock, place, timeZone)
}

/* ------------------------------------------------------- one banner at most */

/** The items whose event has not ended at `now`; null when none is left (the card goes). */
export function nearStill(items: readonly NearItem[] | null, now: number): NearItem[] | null {
  if (items === null) return null
  const left = items.filter((i) => i.until.getTime() > now)
  return left.length === 0 ? null : left
}

/*
 * THE BANNER FOLLOWS THE SPOT (Batch SIMPLE-4, Section 5.9). The map opened
 * from Sky, the spot where the phone was (Pembroke), and the card said "God
 * rays · Sandbridge Beach": 3D Section 3.4 (7d8c188) let an item show when its
 * place was within BANNER_MI (25 mi) of the map's middle, and Sandbridge is
 * about 12 mi from Pembroke. A banner over the map now speaks only of the
 * current spot: its place within SAME_PLACE_M of it (the same 1 km at which
 * placesNear calls a saved spot "where you are").
 */
export const SAME_PLACE_M = 1000

/** The items about the current spot (`spot`, the venue) whose event has not ended; null when none is left or there is no spot. */
export function nearHere(items: readonly NearItem[] | null, now: number, spot: LatLon | null): NearItem[] | null {
  const left = (items ?? []).filter((i) => aboutHere(i.place.at, spot, i.until, now) && spot !== null && distanceMeters(i.place.at, spot) <= SAME_PLACE_M)
  return left.length === 0 ? null : left
}

/*
 * ONE BANNER OVER THE MAP (Batch FIX, Section 2.2; ux-rules 2). Over the map
 * there is the status line under the chips and the "Near you" card, and on
 * the phone both were up at once. At most one shows:
 *
 *   a layer's bar up     none: the layer is the whole map (wind mode and
 *                        every other layer the bar plays), and its source
 *                        pill is the one line
 *   a hard status        it: where you are failed, no signal, the weather
 *                        service busy; the user needs these to act
 *   Near you             it, and the status line's soft lines (the backup
 *                        nudge, special light now) wait
 *   a soft status        it
 */
export type MapBanner = 'none' | 'status' | 'near'

export function mapBanner(o: { layerUp: boolean; hardStatus: boolean; softStatus: boolean; near: boolean }): MapBanner {
  if (o.layerUp) return 'none'
  if (o.hardStatus) return 'status'
  if (o.near) return 'near'
  return o.softStatus ? 'status' : 'none'
}

/*
 * ONLY OVER THE MAP (Batch SIMPLE-4, Section 5.9). The card is App's and
 * position: fixed, and it was up whenever the planner was the mode: with the
 * home or the Sky page drawn over a mounted map, it floated over that page's
 * own buttons. It shows only when the map is what is on screen.
 */
export function nearOnMap(o: { plan: boolean; pageOver: boolean }): boolean {
  return o.plan && !o.pageOver
}
