import { useSyncExternalStore } from 'react'
import { retryDelay } from './retrying.ts'
import { onWeatherChange, weatherEpoch } from './weatherStore.ts'

/*
 * ALWAYS FRESH: ONE REFRESH RULE FOR EVERY STORE THE HOME READS (Batch
 * SIMPLE-4, Section 1.1).
 *
 * WHY. 29 Nov 5:25 PM every home tile said "6 h ago"; 30 Nov 3:45 PM Sky and
 * Surf sat at "2 h ago" while the other tiles looked fresh. Since 38491e2
 * (24 Nov) each store asked once per spot and day and weather epoch
 * (useBriefing firstAsk, useSurfSea seaAsked, useSkyObs's promise per event),
 * so nothing asked again in a session but a new day or the end of a 429
 * back-off; a failed answer was kept as the answer; and the tiles that looked
 * fresh were stamped with the time they were drawn, not the time their data
 * arrived (homeSnapshot choosePart). docs/batches/simple4-causes.md.
 *
 * THE RULE. A store registers its question with keepFresh(id, spot, ask)
 * while a screen shows it. The question is asked:
 *   - on open (a store's first screen), unless it was asked under OPEN_GAP_MS ago and answered;
 *   - on return to the app (visibilitychange to visible, pageshow, online);
 *   - every REFRESH_EVERY_MS while the app is in front (a minute's check, so a
 *     phone that slept asks on its first minute back rather than ten later);
 *   - when the weather store's back-off ends (opts.weather);
 *   - after a failure, at 5 s, 20 s and 60 s (src/lib/retrying.ts retryDelay);
 *   - and when asked to (requestRefresh: pull to refresh, the age, Retry).
 * Forecast answers through the weather store are reused for STALE_AFTER_MS at
 * most, so data older than that goes to the network on the next ask.
 *
 * WHAT IT KNOWS, for the tiles: per store and spot, when it was last asked,
 * when the data it holds was fetched (dataAt: the data's own time, not the
 * draw's), and why the last ask failed. partFreshness turns that into the
 * one thing a tile says: nothing (fresh), its age while loading (at most
 * LOADING_SHOW_MS), or "2 h ago · couldn't refresh · Retry".
 *
 * Nothing leaves the phone from here: it only decides when the stores ask
 * the questions they already ask.
 */

export const REFRESH_EVERY_MS = 10 * 60_000
export const STALE_AFTER_MS = 30 * 60_000
/** A refresh slower than this is a failed refresh, as the tiles say it. */
export const LOADING_SHOW_MS = 10_000
/** A store asked this recently, and answered, is not asked again because a screen opened. */
export const OPEN_GAP_MS = 60_000
/** visibilitychange and pageshow on one return are one return. */
export const RETURN_GAP_MS = 2_000
/** An ask with no answer after this is given up: the next trigger asks again. */
export const ASK_GIVE_UP_MS = 45_000
const TICK_MS = 60_000

export type Answer = { ok: true; dataAt: number } | { ok: false; reason: string; dataAt?: number | null }

export interface Track {
  askedAt: number | null
  /** The fetch time of the data the store holds; null before any. */
  dataAt: number | null
  asking: boolean
  failed: string | null
}

interface Source extends Track {
  id: string
  spot: string
  ask: () => Promise<Answer>
  users: number
  weather: boolean
  token: number
  failures: number
  retry: ReturnType<typeof setTimeout> | null
  slow: ReturnType<typeof setTimeout> | null
}

const sources = new Map<string, Source>()
const listeners = new Set<() => void>()
let version = 0
let generation = 0
let lastBump = 0
let lastReturn = 0
let installed: (() => void) | null = null
let seenEpoch = 0

export const freshKey = (id: string, spot: string): string => `${id}|${spot}`

/** When anything last changed: the tiles' clock between the minute's ticks (a refresh turns failed at LOADING_SHOW_MS by a change here). */
let changedAt = 0
const tell = () => {
  changedAt = Date.now()
  version += 1
  for (const l of [...listeners]) l()
}

/** For the tiles: a number that moves whenever any store's freshness does. */
export function onFreshness(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const freshnessVersion = (): number => version
export const refreshGeneration = (): number => generation

export const freshnessChangedAt = (): number => changedAt
/** Redraws on every change; returns when the last one was, ms. */
export function useFreshnessClock(): number {
  return useSyncExternalStore(onFreshness, freshnessChangedAt, freshnessChangedAt)
}
/** For a store kept in a screen's own state: changes on every refresh, for an effect's dependencies. */
export function useRefreshGeneration(): number {
  return useSyncExternalStore(onFreshness, refreshGeneration, refreshGeneration)
}

function visible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden'
}

function run(s: Source): void {
  const now = Date.now()
  if (s.asking && s.askedAt !== null && now - s.askedAt < ASK_GIVE_UP_MS) return
  if (s.retry !== null) clearTimeout(s.retry)
  s.retry = null
  s.token += 1
  const token = s.token
  s.asking = true
  s.askedAt = now
  if (s.slow !== null) clearTimeout(s.slow)
  /* At LOADING_SHOW_MS a refresh still out is said as failed: one redraw then. */
  s.slow = setTimeout(() => {
    s.slow = null
    if (s.token === token && s.asking) tell()
  }, LOADING_SHOW_MS + 1)
  tell()
  let p: Promise<Answer>
  try {
    p = s.ask()
  } catch (error) {
    p = Promise.reject(error)
  }
  p.then(
    (a) => a,
    (error: unknown): Answer => ({ ok: false, reason: error instanceof Error && error.message !== '' ? error.message : 'Something went wrong asking.' }),
  ).then((a) => {
    if (s.token !== token) return
    s.asking = false
    if (s.slow !== null) clearTimeout(s.slow)
    s.slow = null
    if (a.ok) {
      s.dataAt = a.dataAt
      s.failed = null
      s.failures = 0
    } else {
      if (a.dataAt != null) s.dataAt = a.dataAt
      s.failed = a.reason
      s.failures += 1
      const delay = retryDelay(s.failures)
      if (delay !== null && s.users > 0) {
        s.retry = setTimeout(() => {
          s.retry = null
          if (s.users > 0) run(s)
        }, delay)
      }
    }
    tell()
  })
}

/** Every store a screen shows, asked again now. */
function bump(): void {
  generation += 1
  lastBump = Date.now()
  for (const s of sources.values()) if (s.users > 0) run(s)
  tell()
}

function back(): void {
  if (!visible()) return
  const now = Date.now()
  if (now - lastReturn < RETURN_GAP_MS) return
  lastReturn = now
  bump()
}

function install(): void {
  if (installed !== null) return
  lastBump = Date.now()
  seenEpoch = weatherEpoch()
  const onVisibility = () => back()
  const onShow = () => back()
  const tick = setInterval(() => {
    if (visible() && Date.now() - lastBump >= REFRESH_EVERY_MS) bump()
  }, TICK_MS)
  const offWeather = onWeatherChange(() => {
    const e = weatherEpoch()
    if (e === seenEpoch) return
    seenEpoch = e
    for (const s of sources.values()) if (s.users > 0 && s.weather) run(s)
  })
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', onShow)
    window.addEventListener('online', onShow)
  }
  installed = () => {
    clearInterval(tick)
    offWeather()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    if (typeof window !== 'undefined') {
      window.removeEventListener('pageshow', onShow)
      window.removeEventListener('online', onShow)
    }
  }
}

/**
 * Keep a store's question fresh while a screen shows it; returns the stop, for an effect's cleanup. `id` names the
 * store, `spot` everything that makes it a different question (a place, a day, an event). The latest `ask` is the
 * one asked. `opts.weather`: asked again when the weather store's back-off ends too.
 */
export function keepFresh(id: string, spot: string, ask: () => Promise<Answer>, opts: { weather?: boolean } = {}): () => void {
  install()
  const k = freshKey(id, spot)
  let s = sources.get(k)
  if (s === undefined) {
    s = { id, spot, ask, users: 0, weather: opts.weather === true, token: 0, failures: 0, retry: null, slow: null, askedAt: null, dataAt: null, asking: false, failed: null }
    sources.set(k, s)
  }
  s.ask = ask
  s.weather ||= opts.weather === true
  s.users += 1
  const src = s
  if (src.users === 1 && (src.askedAt === null || src.failed !== null || Date.now() - src.askedAt >= OPEN_GAP_MS)) run(src)
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    src.users = Math.max(0, src.users - 1)
    if (src.users === 0 && src.retry !== null) {
      clearTimeout(src.retry)
      src.retry = null
    }
  }
}

/** Pull to refresh, a tap on the age, Retry: every store on show, asked now. */
export function requestRefresh(): void {
  bump()
}

export function freshTrack(key: string): Track | null {
  const s = sources.get(key)
  return s === undefined ? null : { askedAt: s.askedAt, dataAt: s.dataAt, asking: s.asking, failed: s.failed }
}

export type Freshness = { state: 'fresh'; dataAt: number | null } | { state: 'loading'; dataAt: number | null } | { state: 'failed'; dataAt: number | null; reason: string }

/**
 * THE ONE THING A TILE SAYS ABOUT ITS AGE, pure (src/lib/freshness.test.ts). Over the stores a tile reads:
 * any still out under LOADING_SHOW_MS: loading; out longer, or the last ask failed: failed, with the reason;
 * answered but the data older than STALE_AFTER_MS: failed (nothing newer came); else fresh. dataAt is the
 * oldest of the stores' data, null while any has none. No store: fresh (the tile has no age to say).
 */
export function partFreshness(tracks: readonly (Track | null)[], now: number): Freshness {
  const ts = tracks.filter((t): t is Track => t !== null)
  if (ts.length === 0) return { state: 'fresh', dataAt: null }
  const dataAt = ts.some((t) => t.dataAt === null) ? null : Math.min(...ts.map((t) => t.dataAt as number))
  const out = ts.filter((t) => t.asking && t.askedAt !== null)
  if (out.length > 0) {
    const since = Math.min(...out.map((t) => t.askedAt as number))
    if (now - since <= LOADING_SHOW_MS) return { state: 'loading', dataAt }
    return { state: 'failed', dataAt, reason: 'No answer in 10 s.' }
  }
  const failed = ts.find((t) => t.failed !== null)
  if (failed !== undefined) return { state: 'failed', dataAt, reason: failed.failed as string }
  if (ts.some((t) => t.askedAt === null)) return { state: 'loading', dataAt }
  if (dataAt !== null && now - dataAt > STALE_AFTER_MS) return { state: 'failed', dataAt, reason: 'Nothing newer came back.' }
  return { state: 'fresh', dataAt }
}

export function freshnessOf(keys: readonly string[], now: number): Freshness {
  return partFreshness(keys.map(freshTrack), now)
}

/** For tests and Privacy › Clear this phone. */
export function resetFreshness(): void {
  for (const s of sources.values()) {
    if (s.retry !== null) clearTimeout(s.retry)
    if (s.slow !== null) clearTimeout(s.slow)
  }
  sources.clear()
  installed?.()
  installed = null
  generation = 0
  lastBump = 0
  lastReturn = 0
  tell()
}

/*
 * WHAT A TILE SAYS UNDER ITS DETAIL LINE (Batch SIMPLE-4, Sections 1.1, 1.2,
 * 1.6), pure (src/lib/freshness.test.ts). The detail line always stays; this
 * is the one extra line, or nothing:
 *   - nothing while the stores are fresh;
 *   - the age ("2 h ago", a tap refreshes) while a refresh is out (at most
 *     LOADING_SHOW_MS) and what is shown is older than STALE_AFTER_MS;
 *   - "2 h ago · couldn't refresh" and Retry after a failed refresh;
 *   - "Didn't load" and Retry, with the reason, when there is no value at all.
 * `shownAt` is when what is on the tile was fetched (or, kept from an earlier
 * open, resolved); null with nothing on show.
 */
export type TileSays = { kind: 'age'; words: string } | { kind: 'failed'; words: string; reason: string } | { kind: 'missing'; reason: string } | null

/** "12 min ago", "2 h ago". */
export function agoWords(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  return min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`
}

export function tileSays(input: { fresh: Freshness; shownAt: number | null; hasValue: boolean; now: number }): TileSays {
  const { fresh, shownAt, hasValue, now } = input
  if (fresh.state === 'failed') {
    if (!hasValue || shownAt === null) return { kind: 'missing', reason: fresh.reason }
    return { kind: 'failed', words: `${agoWords(now - shownAt)} · couldn't refresh`, reason: fresh.reason }
  }
  if (hasValue && shownAt !== null && now - shownAt > STALE_AFTER_MS) return { kind: 'age', words: agoWords(now - shownAt) }
  return null
}
