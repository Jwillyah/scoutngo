import { useSyncExternalStore } from 'react'
import { forgiveBusy, onWeatherChange, weatherBusy, weatherEpoch } from './weatherStore.ts'

/*
 * THE ONE REFRESH ENGINE (Batch SIMPLE-5, Section 0; it replaces the per-tile
 * rule SIMPLE-4 put here in 098741a).
 *
 * WHY. 4 Dec on Wi-Fi: every tile "3 h ago · couldn't refresh · Retry" at
 * 4:09; Sky held "3 h ago · overcast now · clears 2p" at 4:24; at 5:01 Wind,
 * Tide and Fish "1 min ago · couldn't refresh" and the Wind tile had lost the
 * numbers under its arrows. The causes, each printed, are in
 * docs/batches/simple5-causes.md (S0):
 *   - an ask out over 10 s was said as failed while its request was alive;
 *   - three retries (5, 20, 60 s) then nothing until the 10-minute tick, so a
 *     refusal or a blip on return left every tile failed for minutes;
 *   - an ask that never settled held its source "asking" for 45 s at a time,
 *     and the Sky part unsettled (a satellite tile had no timeout);
 *   - the tide table, answered from the phone's copy, said "ok" with old data
 *     and was then called failed with no retry;
 *   - a tile over a store with no data yet was stamped "now".
 *
 * WHAT IT IS. One store of SOURCES. A source is one question a screen needs
 * answered (the forecast for a spot, its sea, the sky lines, the tide table,
 * the station now, the observations before an event). Hooks register their
 * source with keepFresh while a screen shows it; nothing else decides when a
 * question is asked. Each source has its own last-good time and its own
 * status. Tiles read the sources; they never fetch.
 *
 * WHEN EVERY SOURCE ON SHOW IS ASKED:
 *   - on open (a source's first screen), unless asked under OPEN_GAP_MS ago and answered;
 *   - on return: visibilitychange to visible, pageshow (persisted or not), focus;
 *   - when the network comes back (online);
 *   - every REFRESH_EVERY_MS while the app is in front;
 *   - on a tap on the home when what it shows is older than TAP_STALE_MS (nudgeFresh): a
 *     passive ask, inside the weather back-off;
 *   - on pull to refresh and the one Retry (requestRefresh): every source, Sky's too, the
 *     back-off lifted first (the only two that lift it, SIMPLE-8d-2g Section 1);
 *   - when the weather service's back-off ends (opts.weather).
 *
 * RELIABLE ASKING:
 *   - every request has FETCH_TIMEOUT_MS (8 s) with an AbortController
 *     (src/lib/weatherStore.ts and the fetchers);
 *   - and every ask has ASK_DEADLINE_MS as a whole: one that has not settled
 *     by then is a failed attempt, so nothing can hold a source for ever;
 *   - a failed attempt is retried after 1 s, 3 s, 9 s (RETRY_BACKOFF_MS), or
 *     later when the service said when (Retry-After, a 429's back-off);
 *   - a source is FAILED only when those retries are spent: until then it is
 *     refreshing. After that, any trigger above asks again.
 *   - two asks of one source are never out at once (in-flight dedupe; the
 *     weather store also dedupes identical requests across sources).
 *
 * DATA THAT DOES NOT GO STALE. A 'steady' source (the tide predictions:
 * NOAA publishes them a month ahead, src/lib/useBriefing.ts watchBriefTides)
 * is never called failed while it holds data; it asks the network only when
 * its kept table runs short. Sun, moon and twilight are computed on the
 * phone and are not sources at all.
 *
 * WHAT THE SCREEN SAYS (engineView): refreshing (a thin line at the top), or
 * ONE line "Couldn't refresh · showing 4:02 PM · Retry", or offline "Offline
 * · forecast from 4:02 PM · may have changed" (A4). Tiles say nothing about age; a tile with no value at
 * all says "Didn't load" and why (tileSays).
 *
 * Nothing leaves the phone from here: it only decides when the sources ask
 * the questions they already ask.
 */

export const REFRESH_EVERY_MS = 10 * 60_000
/** A forecast older than this is not fresh: a refresh is due, and one that answers older than this has failed. */
export const STALE_AFTER_MS = 30 * 60_000
/** The timeout of one request (src/lib/weatherStore.ts and the fetchers use it). */
export const FETCH_TIMEOUT_MS = 8_000
/** An ask (a source's whole question, several requests) not settled by then is a failed attempt. */
export const ASK_DEADLINE_MS = 30_000
/** After a failed attempt: 1 s, 3 s, 9 s, then failed until the next trigger. */
export const RETRY_BACKOFF_MS: readonly number[] = [1_000, 3_000, 9_000]
/** A source asked this recently, and answered, is not asked again because a screen opened. */
export const OPEN_GAP_MS = 60_000
/** visibilitychange, pageshow and focus on one return are one return. */
export const RETURN_GAP_MS = 2_000
/** A tap on the home asks again when what it shows is older than this. */
export const TAP_STALE_MS = 10 * 60_000
/** The longest a 429's Retry-After is waited before the next attempt (the weather store's back-off holds requests past it anyway). */
const RETRY_AFTER_CAP_MS = 5 * 60_000
const TICK_MS = 60_000

export type Answer = { ok: true; dataAt: number } | { ok: false; reason: string; dataAt?: number | null; retryAfterMs?: number | null }

export type SourceStatus = 'idle' | 'refreshing' | 'ok' | 'failed'

export interface Track {
  askedAt: number | null
  /** The fetch time of the data the source holds (its last-good time); null before any. */
  dataAt: number | null
  asking: boolean
  /** Why the last attempt failed; null after an answer. */
  failed: string | null
  /** 'failed' only once the retries are spent. */
  status: SourceStatus
  /** A steady source (tide predictions): never said failed while it holds data. */
  steady: boolean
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
  deadline: ReturnType<typeof setTimeout> | null
  /** The ask out now began inside the weather back-off: it is answered from the kept copy, never the network. */
  underBusy: boolean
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

/** When anything last changed: the tiles' clock between the minute's ticks. */
let changedAt = 0
const tell = () => {
  changedAt = Date.now()
  version += 1
  for (const l of [...listeners]) l()
}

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
/** For a store kept in a screen's own state (the fog, the storm, the water): changes on every refresh, for an effect's dependencies. */
export function useRefreshGeneration(): number {
  return useSyncExternalStore(onFreshness, refreshGeneration, refreshGeneration)
}

function visible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden'
}

function clearTimers(s: Source): void {
  if (s.retry !== null) clearTimeout(s.retry)
  if (s.deadline !== null) clearTimeout(s.deadline)
  s.retry = null
  s.deadline = null
}

/** A failed attempt: retried on the back-off (or when the service said), or failed once the retries are spent. */
function attemptFailed(s: Source, reason: string, retryAfterMs: number | null): void {
  s.asking = false
  s.failed = reason
  s.failures += 1
  const step = RETRY_BACKOFF_MS[s.failures - 1] ?? null
  const busy = s.weather ? weatherBusy() : null
  const wait = Math.max(retryAfterMs ?? 0, busy === null ? 0 : busy.until - Date.now())
  if (step === null || s.users === 0) {
    s.status = 'failed'
    return
  }
  const delay = Math.max(step, Math.min(RETRY_AFTER_CAP_MS, wait))
  /*
   * The service said to wait longer than the whole back-off (a 429's
   * Retry-After, the weather store's refusal back-off of a minute or more):
   * that is a failed refresh NOW, said at once, and asked again when it may be.
   */
  s.status = delay > RETRY_BACKOFF_MS[RETRY_BACKOFF_MS.length - 1] ? 'failed' : 'refreshing'
  s.retry = setTimeout(() => {
    s.retry = null
    if (s.users > 0) run(s, false)
  }, delay)
}

function run(s: Source, fresh: boolean): void {
  /* One ask of a source at a time: a trigger while it is out is that ask's. */
  if (s.asking) return
  clearTimers(s)
  /* A new round (a trigger, not a retry) gets the whole back-off again. */
  if (fresh) s.failures = 0
  s.token += 1
  const token = s.token
  s.asking = true
  s.underBusy = s.weather && weatherBusy() !== null
  s.askedAt = Date.now()
  s.status = 'refreshing'
  s.deadline = setTimeout(() => {
    s.deadline = null
    if (s.token !== token || !s.asking) return
    /* The ask is abandoned: a late answer is ignored, the next attempt is a new ask. */
    s.token += 1
    attemptFailed(s, `No answer in ${Math.round(ASK_DEADLINE_MS / 1000)} s.`, null)
    tell()
  }, ASK_DEADLINE_MS)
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
    if (s.deadline !== null) clearTimeout(s.deadline)
    s.deadline = null
    if (a.ok) {
      s.dataAt = Math.max(s.dataAt ?? 0, a.dataAt)
      /* An answer older than a forecast may be is no refresh (a kept copy came back): retried like a failure. Steady data is not held to it. */
      if (!s.steady && Date.now() - a.dataAt > STALE_AFTER_MS) attemptFailed(s, 'Nothing newer came back.', null)
      else {
        s.asking = false
        s.failed = null
        s.failures = 0
        s.status = 'ok'
      }
    } else {
      if (a.dataAt != null) s.dataAt = Math.max(s.dataAt ?? 0, a.dataAt)
      attemptFailed(s, a.reason, a.retryAfterMs ?? null)
    }
    tell()
  })
}

/** Every source a screen shows, asked again now. */
function bump(): void {
  generation += 1
  lastBump = Date.now()
  for (const s of sources.values()) if (s.users > 0) run(s, true)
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
  const onReturn = () => back()
  const tick = setInterval(() => {
    if (visible() && Date.now() - lastBump >= REFRESH_EVERY_MS) bump()
    /* The tiles' clock moves on the minute even with no new data (Section 0.9). */
    tell()
  }, TICK_MS)
  const offWeather = onWeatherChange(() => {
    const e = weatherEpoch()
    if (e === seenEpoch) return
    seenEpoch = e
    /* The back-off ended: the weather sources that are not out now ask again, with the whole back-off. */
    for (const s of sources.values()) if (s.users > 0 && s.weather && !s.asking && s.status !== 'ok') run(s, true)
  })
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onReturn)
  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', onReturn)
    window.addEventListener('focus', onReturn)
    window.addEventListener('online', onReturn)
  }
  installed = () => {
    clearInterval(tick)
    offWeather()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onReturn)
    if (typeof window !== 'undefined') {
      window.removeEventListener('pageshow', onReturn)
      window.removeEventListener('focus', onReturn)
      window.removeEventListener('online', onReturn)
    }
  }
}

/**
 * Keep a source fresh while a screen shows it; returns the stop, for an effect's cleanup. `id` names the source,
 * `spot` everything that makes it a different question (a place, a day, an event). The latest `ask` is the one
 * asked. `opts.weather`: asked again when the weather store's back-off ends, and its retries wait for it.
 * `opts.steady`: data that does not go stale (tide predictions): never said failed while it holds some.
 */
export function keepFresh(id: string, spot: string, ask: () => Promise<Answer>, opts: { weather?: boolean; steady?: boolean } = {}): () => void {
  install()
  const k = freshKey(id, spot)
  let s = sources.get(k)
  if (s === undefined) {
    s = { id, spot, ask, users: 0, weather: opts.weather === true, steady: opts.steady === true, token: 0, failures: 0, retry: null, deadline: null, underBusy: false, askedAt: null, dataAt: null, asking: false, failed: null, status: 'idle' }
    sources.set(k, s)
  }
  s.ask = ask
  s.weather ||= opts.weather === true
  s.steady ||= opts.steady === true
  s.users += 1
  const src = s
  if (src.users === 1 && (src.askedAt === null || src.status === 'failed' || src.failed !== null || Date.now() - src.askedAt >= OPEN_GAP_MS)) run(src, true)
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    src.users = Math.max(0, src.users - 1)
    if (src.users === 0 && src.retry !== null) {
      clearTimeout(src.retry)
      src.retry = null
      if (!src.asking && src.status === 'refreshing') src.status = src.failed === null ? 'ok' : 'failed'
    }
  }
}

/*
 * THE BACK-OFF RULE (SIMPLE-8d-2g, Section 1, decided by Jwilly): passive taps and page opens never lift the
 * weather back-off; they respect it, and nothing extra goes out. Only an explicit action lifts it, the Retry
 * button or pull to refresh, and it lifts it FIRST, then asks.
 *
 * Why the order (printed 23 Dec, the refresh audit's "failed" case with the tap made passive): the Retry
 * button sits inside the home, whose onClickCapture ran nudgeFresh first. Its bump set every source
 * refreshing, the line redrew from "Couldn't refresh · Retry" to the thin refreshing line, and the Retry
 * button was gone before its own onClick: requestRefresh and forgiveBusy never ran, every weather ask found
 * the back-off on (busy=true) and each source failed for 5 min. So a tap on an explicit control is not a
 * passive tap (tapNudges, the data-explicit-refresh mark), and requestRefresh takes over any ask that began
 * inside the back-off, so the explicit action always ends in one fresh ask per source.
 */

/** Pull to refresh and the one Retry: the back-off lifted, then every source on show, Sky's too, asked now. */
export function requestRefresh(): void {
  /* A person asked: one attempt now, past any back-off (the refusal count stays). First, before anything asks. */
  forgiveBusy()
  /* An ask that began inside the back-off gets only the kept copy: it is dropped (a late answer is ignored) and asked again now. */
  for (const s of sources.values()) {
    if (s.users === 0 || !s.asking || !s.underBusy) continue
    clearTimers(s)
    s.token += 1
    s.asking = false
  }
  bump()
}

/*
 * BACK ONLINE (SIMPLE-8d-2h step 1; Jwilly, run 23 Dec: "Back online" stays a back-off clear): the connection
 * coming back is an explicit refresh, requestRefresh, the back-off lifted, but once per BACK_ONLINE_GAP_MS: a
 * connection that flaps (a lift, a tunnel) clears the back-off once, not on every return.
 */
export const BACK_ONLINE_GAP_MS = 30_000
let backOnlineAt = -Infinity
/** The connection came back: requestRefresh, at most once in BACK_ONLINE_GAP_MS. True when it asked. */
export function backOnline(now: number = Date.now()): boolean {
  if (now - backOnlineAt < BACK_ONLINE_GAP_MS) return false
  backOnlineAt = now
  requestRefresh()
  return true
}
/** Tests: forget the last return. */
export const resetBackOnline = (): void => {
  backOnlineAt = -Infinity
}

/** A tap on the home: when what it shows is older than TAP_STALE_MS (or a source has nothing), everything is asked again, inside the back-off. */
export function nudgeFresh(now: number = Date.now()): boolean {
  const on = [...sources.values()].filter((s) => s.users > 0 && !s.steady)
  if (on.length === 0 || on.some((s) => s.asking)) return false
  const stale = on.some((s) => s.dataAt === null || now - s.dataAt > TAP_STALE_MS)
  /* A passive ask: it never lifts the weather back-off (only pull and Retry do), so during one nothing reaches the network. */
  if (stale) bump()
  return stale
}

/** The mark on an explicit refresh control (Retry): a tap on it is the explicit action, not also a passive tap. */
export const EXPLICIT_REFRESH_ATTR = 'data-explicit-refresh'

/** The home's tap (src/components/TileHome.tsx onClickCapture): a passive nudge, unless the tap is on an explicit refresh control. */
export function tapNudges(target: EventTarget | null, now: number = Date.now()): boolean {
  const el = target as { closest?: (sel: string) => unknown } | null
  if (el !== null && typeof el.closest === 'function' && el.closest(`[${EXPLICIT_REFRESH_ATTR}]`) !== null) return false
  return nudgeFresh(now)
}

export function freshTrack(key: string): Track | null {
  const s = sources.get(key)
  return s === undefined ? null : { askedAt: s.askedAt, dataAt: s.dataAt, asking: s.asking, failed: s.failed, status: s.status, steady: s.steady }
}

export type Freshness = { state: 'fresh'; dataAt: number | null } | { state: 'loading'; dataAt: number | null } | { state: 'failed'; dataAt: number | null; reason: string }

/**
 * WHAT A PART'S SOURCES SAY, pure. Any source with its retries spent and nothing to show for it
 * (or a forecast's): failed, with the reason; any out or retrying: loading; else fresh. dataAt is the
 * OLDEST last-good time of the sources that have one (a source with none yet does not make the part
 * "now": that stamped 3 h old data "1 min ago", S0 cause 4). No source: fresh.
 */
export function partFreshness(tracks: readonly (Track | null)[], _now: number): Freshness {
  const ts = tracks.filter((t): t is Track => t !== null)
  if (ts.length === 0) return { state: 'fresh', dataAt: null }
  const times = ts.map((t) => t.dataAt).filter((x): x is number => x !== null)
  const dataAt = times.length === 0 ? null : Math.min(...times)
  const failed = ts.find((t) => t.status === 'failed' && !(t.steady && t.dataAt !== null))
  if (failed !== undefined) return { state: 'failed', dataAt, reason: failed.failed ?? "Couldn't refresh." }
  if (ts.some((t) => t.status === 'refreshing' || t.status === 'idle')) return { state: 'loading', dataAt }
  return { state: 'fresh', dataAt }
}

export function freshnessOf(keys: readonly string[], now: number): Freshness {
  return partFreshness(keys.map(freshTrack), now)
}

/*
 * THE ONE LINE AT THE TOP (Section 0.8), pure over the sources on show
 * (src/components/RefreshLine.tsx draws it):
 *   - 'refreshing': a source is out or waiting for its retry; a thin line;
 *   - 'failed': a source spent its retries; "Couldn't refresh · showing 4:02 PM · Retry",
 *     the time the oldest such source last answered (null: it never did);
 *   - 'ok': nothing.
 * A steady source holding data never fails the line. Offline is the caller's (src/lib/useOnline.ts).
 */
export interface EngineView {
  state: 'ok' | 'refreshing' | 'failed'
  /** The oldest last-good time among the failed sources, else among all; null when none has answered. */
  shownAt: number | null
  /** Each failed source's reason, for Settings › Debug and the line's label. */
  reasons: string[]
  /** The oldest last-good time of the sources that go stale (not the steady ones); null while any has none. For the refresh audit: every source fresh means this is after the return. */
  oldestAt?: number | null
}

export function viewOf(tracks: readonly Track[]): EngineView {
  const stale = tracks.filter((t) => !t.steady)
  const oldestAt = stale.length === 0 || stale.some((t) => t.dataAt === null) ? null : Math.min(...stale.map((t) => t.dataAt as number))
  return { ...viewCore(tracks), oldestAt }
}
function viewCore(tracks: readonly Track[]): EngineView {
  const counted = tracks.filter((t) => !(t.steady && t.dataAt !== null && t.status === 'failed'))
  const failed = counted.filter((t) => t.status === 'failed')
  const oldest = (ts: readonly Track[]) => {
    const xs = ts.map((t) => t.dataAt).filter((x): x is number => x !== null)
    return xs.length === 0 ? null : Math.min(...xs)
  }
  if (failed.length > 0) return { state: 'failed', shownAt: oldest(failed), reasons: [...new Set(failed.map((t) => t.failed ?? "Couldn't refresh."))] }
  const refreshing = counted.some((t) => t.status === 'refreshing')
  return { state: refreshing ? 'refreshing' : 'ok', shownAt: oldest(tracks), reasons: [] }
}

export function engineView(): EngineView {
  return viewOf([...sources.values()].filter((s) => s.users > 0).map((s) => freshTrack(freshKey(s.id, s.spot)) as Track))
}

export type LineSays = { kind: 'none' } | { kind: 'refreshing' } | { kind: 'failed'; words: string } | { kind: 'offline'; words: string }

/** The one line's words (src/components/RefreshLine.tsx), pure: offline first, then a spent refresh; a time only when one is known. */
export function lineSays(view: EngineView, online: boolean, clock: (d: Date) => string, savedWhen: (d: Date) => string = clock): LineSays {
  /* Addendum A4: what the home shows offline is the saved forecast, said as one (src/core/offlineForecast.ts offlineLine; savedWhen adds the day when it is not today). */
  if (!online) return { kind: 'offline', words: view.shownAt === null ? 'Offline' : `Offline · forecast from ${savedWhen(new Date(view.shownAt))} · may have changed` }
  if (view.state === 'failed') return { kind: 'failed', words: view.shownAt === null ? "Couldn't refresh" : `Couldn't refresh · showing ${clock(new Date(view.shownAt))}` }
  if (view.state === 'refreshing') return { kind: 'refreshing' }
  return { kind: 'none' }
}

/*
 * SIMPLE-8c, P0 (b): THE INSTALLED APP WITH NO WAY OUT. 10 Dec on LTE and 5G
 * every request from the Home Screen app failed while a Firefox tab on the
 * same phone worked; the cause (11 Dec 8:32) was Settings › Cellular › Safari
 * switched off, which Home Screen apps obey. The phone says it is online, so
 * it is not Offline; the line said "Couldn't refresh", which points nowhere.
 * In the installed app, with the phone online and the last NO_ANSWER_RUN
 * requests getting no answer at all (src/lib/netLog.ts noAnswerRun), the
 * failed line says where to look instead. In a browser tab the words stay:
 * a tab has its own browser's switch, and nothing here can tell which.
 */
export const CANT_REACH_WORDS = "Can't reach the internet from the app. Check Settings › Cellular › Safari is on."
export const NO_ANSWER_RUN = 3
export function cantReachSays(says: LineSays, installed: boolean, deviceOnline: boolean, noAnswer: number): LineSays {
  if (says.kind !== 'failed' || !installed || !deviceOnline || noAnswer < NO_ANSWER_RUN) return says
  return { kind: 'failed', words: CANT_REACH_WORDS }
}

let viewCache: { v: number; view: EngineView } | null = null
const viewNow = (): EngineView => {
  if (viewCache === null || viewCache.v !== version) viewCache = { v: version, view: engineView() }
  return viewCache.view
}
/** The one line's state, redrawn on every change. */
export function useEngineView(): EngineView {
  return useSyncExternalStore(onFreshness, viewNow, viewNow)
}

/** For tests and Privacy › Clear this phone. */
export function resetFreshness(): void {
  for (const s of sources.values()) clearTimers(s)
  sources.clear()
  installed?.()
  installed = null
  generation = 0
  lastBump = 0
  lastReturn = 0
  viewCache = null
  tell()
}

/*
 * WHAT A TILE SAYS ABOUT ITS DATA (Section 0.8), pure: nothing, ever, while
 * it has a value (no age on tiles, no per-tile Retry: the one line at the top
 * says it); "Didn't load" and the reason only when it has no value at all and
 * its sources have spent their retries.
 */
export type TileSays = { kind: 'missing'; reason: string } | null

/** "12 min ago", "2 h ago" (the saved snapshot's words, src/lib/homeSnapshot.ts). */
export function agoWords(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  return min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`
}

export function tileSays(input: { fresh: Freshness; hasValue: boolean }): TileSays {
  const { fresh, hasValue } = input
  if (fresh.state === 'failed' && !hasValue) return { kind: 'missing', reason: fresh.reason }
  return null
}
