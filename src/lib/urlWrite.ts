/*
 * EVERY ADDRESS WRITE GOES THROUGH HERE (Batch SIMPLE-8d-0, Section 1).
 *
 * 12 Dec 7:52 AM and 4:05 PM on Jwilly's iPhone: "Planner didn't load ·
 * SecurityError: Attempt to use history.replaceState() more than 100 times
 * per 10 seconds". Safari throws once a page writes its address 100 times in
 * 10 s, and a throw inside an effect takes the whole Planner screen down
 * (src/components/ScreenBoundary.tsx). The writer was the Weather map's
 * address (?layer=…&t=…, PlanMode's route effect): its time moves in 10-min
 * slots, so a slider drag or Play across 3 days wrote it on every slot.
 *
 * So:
 *  - replaceUrl: trailing debounce (URL_WRITE_DEBOUNCE_MS), the last address
 *    asked for wins, and nothing is written when it equals the one already
 *    there. A slider drag is one write, after the finger stops.
 *  - pushUrl: real navigation only (a page, the map opening). Immediate, and
 *    it drops any replace still waiting, which belonged to the entry before.
 *  - cancelUrlWrite: before a history.back(), so a waiting replace never lands
 *    on the entry Back goes to.
 *  - Every write is in try/catch. A refusal is logged to Debug › Last errors
 *    once per page and the screen carries on: the address is a convenience,
 *    the screen is the thing.
 *
 * Never call these from render or from per-frame work; an effect keyed on
 * the saved values is the place.
 */
import { describe as describeError, recordError } from './errorLog.ts'

export const URL_WRITE_DEBOUNCE_MS = 600

export interface UrlEnv {
  history: Pick<History, 'replaceState' | 'pushState' | 'state'>
  /** The address as it stands: path + search + hash. */
  current: () => string
  later: (fn: () => void, ms: number) => unknown
  cancel: (handle: unknown) => void
  log: (message: string) => void
}

const browserEnv = (): UrlEnv | null =>
  typeof window === 'undefined'
    ? null
    : {
        history: window.history,
        current: () => window.location.pathname + window.location.search + window.location.hash,
        later: (fn, ms) => window.setTimeout(fn, ms),
        cancel: (h) => window.clearTimeout(h as number),
        log: (m) => recordError('address', m),
      }

let pending: { url: string; state: unknown; handle: unknown; env: UrlEnv } | null = null
let logged = false

const refused = (env: UrlEnv, e: unknown) => {
  if (logged) return
  logged = true
  env.log(`address write refused, carrying on · ${describeError(e)}`)
}

/** Writes now, unless the address is already that. True when a write happened. */
function writeNow(env: UrlEnv, url: string, state: unknown): boolean {
  if (env.current() === url) return false
  try {
    env.history.replaceState(state, '', url)
    return true
  } catch (e) {
    refused(env, e)
    return false
  }
}

/** Replaces the address after the writes stop for URL_WRITE_DEBOUNCE_MS. `state` undefined keeps the entry's own. */
export function replaceUrl(url: string, state?: unknown, env: UrlEnv | null = browserEnv()): void {
  if (env === null) return
  if (pending !== null) env.cancel(pending.handle)
  const keep = state === undefined ? env.history.state : state
  const handle = env.later(() => {
    const p = pending
    pending = null
    if (p !== null) writeNow(p.env, p.url, state === undefined ? p.env.history.state : p.state)
  }, URL_WRITE_DEBOUNCE_MS)
  pending = { url, state: keep, handle, env }
}

/** Replaces the address now (a one-off: a launch path put back, a plan link read). Skips an equal address; never throws. */
export function replaceUrlNow(url: string, state: unknown = null, env: UrlEnv | null = browserEnv()): void {
  if (env === null) return
  cancelUrlWrite(env)
  writeNow(env, url, state)
}

/** A real navigation: a new entry, now. Drops a replace still waiting. Never throws. */
export function pushUrl(url: string, state: unknown, env: UrlEnv | null = browserEnv()): void {
  if (env === null) return
  cancelUrlWrite(env)
  try {
    env.history.pushState(state, '', url)
  } catch (e) {
    refused(env, e)
  }
}

/** Drops a replace still waiting (before history.back()). */
export function cancelUrlWrite(env: UrlEnv | null = browserEnv()): void {
  if (pending === null) return
  ;(env ?? pending.env).cancel(pending.handle)
  pending = null
}

/** The address a waiting replace will write, or null. */
export const pendingUrl = (): string | null => pending?.url ?? null

/** Tests only: forget the waiting write and the once-only log. */
export function resetUrlWrite(): void {
  pending = null
  logged = false
}
