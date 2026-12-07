/*
 * WHAT YOU DO OUTSIDE (Batch M, Sections 2 and 3): surf, shoot photo or
 * video, fly a drone, fish or boat, or just the weather. Kept on this phone
 * only (localStorage), never sent. It orders the home and shows or hides
 * cards and tools; it never removes data.
 *
 * Not yet asked (null): everything shows, in the default order, as before
 * the picker existed.
 */
import { useCallback, useSyncExternalStore } from 'react'
import { ACTIVITIES, type Activity } from '../core/homeDay.ts'
import { readHomeShow, subscribePersona, writeHomeShow, writePersona } from './persona.ts'
import { showForPicks, type Pick } from '../core/homePicks.ts'
import { HOME_FISH_TILE } from '../config/flags.ts'

/** The choices the multi-pick offers: Fish only with its flag on (Batch SIMPLE-5, addendum 6, G3; src/lib/persona.ts personasShown). */
export function activitiesShown(fishOn: boolean = HOME_FISH_TILE): readonly Activity[] {
  return fishOn ? ACTIVITIES : ACTIVITIES.filter((a) => a !== 'fish')
}

export const ACTIVITIES_KEY = 'scoutngo.activities.v1'

let cache: { raw: string | null; value: Activity[] | null } = { raw: undefined as unknown as null, value: null }

/** What was stored, as a list of known activities in the order picked; null when never asked or unreadable. */
export function reviveActivities(raw: string | null): Activity[] | null {
  if (raw === null) return null
  try {
    const v = JSON.parse(raw) as unknown
    if (!Array.isArray(v)) return null
    const list = v.filter((x): x is Activity => ACTIVITIES.includes(x as Activity))
    return [...new Set(list)]
  } catch {
    return null
  }
}

/*
 * Batch SIMPLE-2, Section 2: ONE SOURCE. What was picked is the persona
 * (src/lib/persona.ts), one activity; Batch M's list is read there once, as
 * a migration, and never written again. Every screen that asked "what was
 * picked?" (the Surf page's light, the map's photo tools) reads the persona.
 */
/*
 * Batch SIMPLE-6, H4: the picks, several, in the order tapped (src/lib/persona.ts
 * readHomeShow). Nothing picked and nothing on but Weather is ['weather'];
 * nothing picked with tiles on ("Show me everything") is null, as never asked:
 * every tool shows.
 */
export function readActivities(): Activity[] | null {
  const s = readHomeShow()
  const list: Activity[] | null = s === null ? null : s.picks.length > 0 ? [...s.picks] : s.tiles.length === 0 ? ['weather'] : null
  const raw = list === null ? null : list.join(' ')
  if (cache.raw !== raw) cache = { raw, value: list }
  return cache.value
}

/** The picks, in order; "weather" in the list picks nothing more (Just weather). */
export function writeActivities(list: readonly Activity[]): void {
  const picks = list.filter((a): a is Pick => a !== 'weather')
  if (picks.length > 0) writeHomeShow(showForPicks(picks))
  else if (list.includes('weather')) writePersona('weather')
}

export function useActivities(): [Activity[] | null, (next: readonly Activity[]) => void] {
  const value = useSyncExternalStore(subscribePersona, readActivities, () => null)
  return [value, useCallback((next: readonly Activity[]) => writeActivities(next), [])]
}

/**
 * The order the home uses: what was picked, else everything. A drone in the
 * kit brings the drone in only while nothing is picked: once the picker is
 * answered, Drone is in when Drone was picked (Batch QA, Section 0B: "Just
 * weather" said "Next: drone calm now" and marked days "Drone").
 */
export function homeOrder(picked: readonly Activity[] | null, droneInKit: boolean): Activity[] {
  const none = picked === null || picked.length === 0
  const base: Activity[] = none ? ['surf', 'shoot', 'fish', 'weather'] : [...picked]
  return none && droneInKit && !base.includes('drone') ? [...base, 'drone'] : base
}

/** Photo tools (Viewfinder, Cones, Shadows, Sky color detail, Light map) in the home and the menu: when Shoot is picked, or nothing has been picked yet. */
export function showsPhotoTools(picked: readonly Activity[] | null): boolean {
  return picked === null || picked.length === 0 || picked.includes('shoot')
}

/** Batch Beach, Section 2: the Surf page's light on the face, only when Shoot is picked (not before the picker is answered). */
export const shootPicked = (picked: readonly Activity[] | null): boolean => picked !== null && picked.includes('shoot')

/** The menu's drone card and drone tools: Fly a drone picked, or a drone in My kit; and, before the picker is answered, as before (always). */
export function showsDrone(picked: readonly Activity[] | null, droneInKit: boolean): boolean {
  return droneInKit || picked === null || picked.length === 0 || picked.includes('drone')
}

/** The home's one primary button: Viewfinder for Shoot, Preflight for a drone, Radar for the rest; the first picked decides. */
export function primaryFor(order: readonly Activity[]): 'viewfinder' | 'preflight' | 'radar' {
  const first = order[0]
  return first === 'shoot' ? 'viewfinder' : first === 'drone' ? 'preflight' : 'radar'
}

export const ACTIVITY_WORDS: Record<Activity, string> = {
  surf: 'Surf',
  shoot: 'Shoot photo or video',
  drone: 'Fly a drone',
  fish: 'Fish or boat',
  weather: 'Just weather',
}

/** The line under each choice (board Home8P). */
export const ACTIVITY_LINES: Record<Activity, string> = {
  surf: 'waves, wind, tide, cams',
  shoot: 'light, sunset color, viewfinder',
  drone: 'wind up high, airspace',
  fish: 'marine forecast, wind, tide',
  weather: 'today, radar, the week',
}
