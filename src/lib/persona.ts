/*
 * WHAT YOU DO OUTSIDE, ONE ANSWER (Batch SIMPLE-2, Section 2). The first
 * run asks "What do you do outside?" and one tap picks: Surf, Shoot, Fish,
 * Drone or Just weather. It orders the home's tiles and decides which moment
 * gets the top card (src/core/homeTiles.ts). Kept on this phone only
 * (localStorage), never sent; changed in Settings.
 *
 * THE ONE SOURCE. Batch M's picker kept a list of activities
 * (scoutngo.activities.v1). That list is read once, here, as a migration: a
 * phone that picked before keeps its first pick as its persona (the home
 * already led with it), and the list is not written again. src/lib/activities.ts
 * answers from this store, so every screen that asked "what was picked?"
 * reads the persona.
 *
 * Not yet answered (null): the Surf order (board Home_P_Surf), and the
 * question is asked again the next time a spot is picked.
 */
import { useCallback, useSyncExternalStore } from 'react'
import { ACTIVITIES, type Activity } from '../core/homeDay.ts'
import { HOME_FISH_TILE } from '../config/flags.ts'
import { everythingTiles, showForPicks, type HomeShow, type HomeTile, type Pick } from '../core/homePicks.ts'

export type Persona = Activity
export const PERSONAS: readonly Persona[] = ['surf', 'shoot', 'fish', 'drone', 'weather']

/*
 * FISH IS OFF, EVERYWHERE (Batch SIMPLE-5, addendum 6, G3). Section 2 hid the
 * home's Fish tile behind HOME_FISH_TILE (src/config/flags.ts) and left Fish
 * in "What do you do outside?" and Settings › What I do. With the flag off
 * the pickers offer the other four, and a phone that picked Fish before
 * reads as not yet answered (null): the home's pill says "Pick yours", the
 * tiles are the one order every persona gets, and the question comes back
 * with the next spot picked. What is stored is left as it is, so the flag
 * turned on brings Fish back as it was picked.
 */
export function personasShown(fishOn: boolean = HOME_FISH_TILE): readonly Persona[] {
  return fishOn ? PERSONAS : PERSONAS.filter((p) => p !== 'fish')
}

/** A persona as the app may show it: one the flag hides is not answered yet. */
export function shownPersona(p: Persona | null, fishOn: boolean = HOME_FISH_TILE): Persona | null {
  return p !== null && personasShown(fishOn).includes(p) ? p : null
}

export const PERSONA_KEY = 'scoutngo.persona.v1'
/** Batch M's list, read for the migration only. */
export const LEGACY_ACTIVITIES_KEY = 'scoutngo.activities.v1'

/** A stored persona, or null for anything else. */
export function revivePersona(raw: string | null): Persona | null {
  if (raw === null) return null
  const v = raw.trim().replace(/^"|"$/g, '')
  return (PERSONAS as readonly string[]).includes(v) ? (v as Persona) : null
}

/** Batch M's list, its first pick: the activity the old home led with. */
export function personaFromLegacy(raw: string | null): Persona | null {
  if (raw === null) return null
  try {
    const v = JSON.parse(raw) as unknown
    if (!Array.isArray(v)) return null
    const first = v.find((x): x is Activity => ACTIVITIES.includes(x as Activity))
    return first ?? null
  } catch {
    return null
  }
}

/*
 * PICK ALL THAT APPLY (Batch SIMPLE-6, H4 and H1.3). What is kept now is the
 * picks, in the order tapped, and the tiles the home shows (src/core/
 * homePicks.ts): HOME_SHOW_KEY. "Show on home" in Settings is the same list.
 * The persona is read from it: the first pick; "weather" when nothing but
 * Weather is on; null when not yet asked, or everything with nothing picked.
 *
 * THE MIGRATION. A phone with no HOME_SHOW_KEY reads its old one answer
 * (PERSONA_KEY, else Batch M's list) as that one pick, and keeps the home it
 * had: Surf, Shoot or Drone → that pick leading, the five tiles it already
 * showed in their one order (a home is never cut down without being asked);
 * Just weather → nothing but Weather (H1.1: the home is the Weather page);
 * Fish while Fish is off → not yet answered, as G3 had it. Nothing is
 * written until the next edit, and the old keys are never written again.
 */
export const HOME_SHOW_KEY = 'scoutngo.homeShow.v1'

const PICKS_ALL: readonly Pick[] = ['surf', 'shoot', 'drone', 'fish']
const TILES_ALL: readonly HomeTile[] = ['sky', 'drone', 'wind', 'tide', 'surf', 'fish']

const listeners = new Set<() => void>()
let memory: HomeShow | undefined
let cache: { raw: string; fishOn: boolean; value: HomeShow | null } | undefined

/** A stored home, or null for anything unreadable. */
export function reviveHomeShow(raw: string | null): HomeShow | null {
  if (raw === null) return null
  try {
    const v = JSON.parse(raw) as { picks?: unknown; tiles?: unknown } | null
    if (v === null || typeof v !== 'object' || !Array.isArray(v.picks) || !Array.isArray(v.tiles)) return null
    const picks = [...new Set(v.picks.filter((x): x is Pick => PICKS_ALL.includes(x as Pick)))]
    const tiles = [...new Set(v.tiles.filter((x): x is HomeTile => TILES_ALL.includes(x as HomeTile)))]
    return { picks, tiles }
  } catch {
    return null
  }
}

/** The old one answer as the new home (THE MIGRATION above). */
export function homeShowFromPersona(p: Persona | null, fishOn: boolean = HOME_FISH_TILE): HomeShow | null {
  if (p === null) return null
  if (p === 'weather') return { picks: [], tiles: [] }
  if (p === 'fish' && !fishOn) return null
  return { picks: [p], tiles: everythingTiles(fishOn) }
}

/** What the app may show: Fish's pick and tile only with its flag on (G3); what is stored is kept. */
export function shownHomeShow(s: HomeShow | null, fishOn: boolean = HOME_FISH_TILE): HomeShow | null {
  if (s === null || fishOn) return s
  if (!s.picks.includes('fish') && !s.tiles.includes('fish')) return s
  const picks = s.picks.filter((x) => x !== 'fish')
  /* A phone whose only pick was Fish is not answered while Fish is off. */
  if (picks.length === 0 && s.picks.length > 0) return null
  return { picks, tiles: s.tiles.filter((x) => x !== 'fish') }
}

function readStored(): HomeShow | null {
  try {
    const own = localStorage.getItem(HOME_SHOW_KEY)
    const old = own === null ? (revivePersona(localStorage.getItem(PERSONA_KEY)) ?? personaFromLegacy(localStorage.getItem(LEGACY_ACTIVITIES_KEY))) : null
    const raw = own ?? `persona:${old}`
    /* One object per stored value: useSyncExternalStore needs the same answer for the same store. */
    if (cache !== undefined && cache.raw === raw && cache.fishOn === HOME_FISH_TILE) return cache.value
    const mine = reviveHomeShow(own)
    const value = shownHomeShow(mine ?? homeShowFromPersona(old))
    cache = { raw, fishOn: HOME_FISH_TILE, value }
    return value
  } catch {
    return null
  }
}

/** The home on this phone: what was picked and the tiles it shows; null when never asked. */
export function readHomeShow(): HomeShow | null {
  if (memory !== undefined) return shownHomeShow(memory)
  return readStored()
}

export function writeHomeShow(s: HomeShow): void {
  try {
    localStorage.setItem(HOME_SHOW_KEY, JSON.stringify({ picks: s.picks, tiles: s.tiles }))
    memory = undefined
  } catch {
    /* Private browsing: this session still has it. */
    memory = s
  }
  for (const f of [...listeners]) f()
}

/** H4.6: "What do you do outside?" comes up by itself only on a phone that never answered it (Done or "Show me everything"), once. */
export function pickerDue(): boolean {
  return readHomeShow() === null
}

/** The persona: the first pick; "weather" with nothing on but Weather; null when not asked or nothing picked. */
export function personaOf(s: HomeShow | null): Persona | null {
  if (s === null) return null
  return s.picks[0] ?? (s.tiles.length === 0 ? 'weather' : null)
}

/** The persona on this phone (personaOf), the old answer read through the migration. */
export function readPersona(): Persona | null {
  return personaOf(readHomeShow())
}

/** One answer (the old picker's API): that pick and the tiles it brings; Just weather, nothing but Weather. */
export function writePersona(p: Persona): void {
  writeHomeShow(p === 'weather' ? { picks: [], tiles: [] } : showForPicks([p]))
}

export function subscribePersona(f: () => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}

export function usePersona(): [Persona | null, (next: Persona) => void] {
  const value = useSyncExternalStore(subscribePersona, readPersona, () => null)
  return [value, useCallback((next: Persona) => writePersona(next), [])]
}

export function useHomeShow(): [HomeShow | null, (next: HomeShow) => void] {
  const value = useSyncExternalStore(subscribePersona, readHomeShow, () => null)
  return [value, useCallback((next: HomeShow) => writeHomeShow(next), [])]
}

/** The picker's words: the persona's name (board Home_P_*). */
export const PERSONA_WORDS: Record<Persona, string> = {
  surf: 'Surf',
  shoot: 'Shoot',
  fish: 'Fish',
  drone: 'Drone',
  weather: 'Just weather',
}

/** The line under each choice. */
export const PERSONA_LINES: Record<Persona, string> = {
  surf: 'waves, wind, tide, cams',
  shoot: 'sunset color, light, viewfinder',
  fish: 'tide turns, calm water, the moon',
  drone: 'wind at 400 ft, airspace',
  weather: 'today, the hours, radar',
}

/** The home's pill ("Surf first"; drawn in capitals by the stylesheet). */
export const PERSONA_PILL: Record<Persona, string> = {
  surf: 'Surf first',
  shoot: 'Shoot first',
  fish: 'Fish first',
  drone: 'Drone first',
  weather: 'Weather first',
}

/** SIMPLE-8d-2, 3 (POLISH-3b, 4: and the tide it reads): the Surf home, Surf among the picks, or the old one answer Surf where the new picker never answered. */
export const surfHomeOf = (show: HomeShow | null, persona: Persona | null): boolean => (show !== null ? show.picks.includes('surf') : persona === 'surf')
