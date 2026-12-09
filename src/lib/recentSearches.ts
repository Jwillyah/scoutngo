/*
 * THE LAST 10 PLACES PICKED FROM THE SEARCH, ON THIS PHONE ONLY (SIMPLE-8, 4.14).
 *
 * Shown under the empty search box and searched with your own spots, before
 * anything is asked, so a place found once is found again offline. Kept in
 * localStorage and nowhere else: never sent, never in a request. "Clear"
 * under the list empties it.
 */
import type { LatLon } from '../core/geo.ts'

export const RECENT_KEY = 'scoutngo.recentSearches.v1'
export const RECENT_MAX = 10

export interface Recent {
  name: string
  /** "Virginia Beach, VA", or ''. */
  where: string
  at: LatLon
  /** "Beach", "Address" ...; null when the row said none. */
  type: string | null
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const store = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

const isRecent = (r: unknown): r is Recent => {
  const x = r as Recent | null
  return x !== null && typeof x === 'object' && typeof x.name === 'string' && typeof x.where === 'string' && typeof x.at?.lat === 'number' && typeof x.at?.lon === 'number' && Number.isFinite(x.at.lat) && Number.isFinite(x.at.lon)
}

export function readRecents(s: Store | null = store()): Recent[] {
  try {
    const raw = s?.getItem(RECENT_KEY)
    const list: unknown = raw === null || raw === undefined ? [] : JSON.parse(raw)
    return Array.isArray(list) ? list.filter(isRecent).map((r) => ({ ...r, type: typeof r.type === 'string' ? r.type : null })).slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}

/** The pick first; the same place (same name within 100 m) once; ten at most. Returns the new list. */
export function addRecent(r: Recent, s: Store | null = store()): Recent[] {
  const same = (o: Recent) => o.name === r.name && Math.abs(o.at.lat - r.at.lat) < 0.001 && Math.abs(o.at.lon - r.at.lon) < 0.001
  const next = [r, ...readRecents(s).filter((o) => !same(o))].slice(0, RECENT_MAX)
  try {
    s?.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    /* Not kept: storage full or refused. The pick still happens. */
  }
  return next
}

export function clearRecents(s: Store | null = store()): void {
  try {
    s?.removeItem(RECENT_KEY)
  } catch {
    /* Nothing kept to clear. */
  }
}
