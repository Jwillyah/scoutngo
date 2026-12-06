/*
 * THE REQUESTS THAT FAILED, KEPT ON THIS PHONE (Batch SIMPLE-5, Section 0.8).
 *
 * WHY. 4 Dec, 4:09 PM on Wi-Fi, every tile said "couldn't refresh" and nothing
 * on the phone could say why: the network log (src/lib/netLog.ts) lives in
 * memory and was gone with the page, and Last errors never saw a failed
 * request. docs/batches/simple5-causes.md, S0.
 *
 * WHAT. Every request the page makes that fails (an HTTP status of 400 or
 * more, or no answer: the error's name, "TimeoutError", "TypeError") is noted
 * here as it finishes: when, the host, the path with every decimal number
 * masked (a path can hold a place), the status, and whether the phone said it
 * was online. Never the query string, never a body or a header. The last
 * FETCH_LOG_MAX, in localStorage, so they survive the page going.
 * Settings › Debug › Last errors shows them. Nothing is sent anywhere.
 */
export const FETCH_LOG_KEY = 'scoutngo.fetchErrors.v1'
export const FETCH_LOG_MAX = 30
const EVENT = 'scoutngo:fetch-errors'

export interface FailedFetch {
  /** ms since 1970. */
  at: number
  host: string
  /** The path, decimals masked ("/points/#,#"), never the query. */
  path: string
  /** HTTP status, or the error's name. */
  status: number | string
  /** navigator.onLine when it failed. */
  online: boolean
}

export function readFailedFetches(): FailedFetch[] {
  try {
    const v = JSON.parse(localStorage.getItem(FETCH_LOG_KEY) ?? '[]') as unknown
    return Array.isArray(v) ? (v.filter((e) => typeof e === 'object' && e !== null && typeof (e as FailedFetch).host === 'string') as FailedFetch[]) : []
  } catch {
    return []
  }
}

/** A request that failed. The path must already be masked (src/lib/netLog.ts wherePart). */
export function noteFailedFetch(e: FailedFetch): void {
  /* Defence: whatever the caller passed, no query and no decimals leave this function into storage. */
  const path = e.path.split('?')[0].replace(/-?\d+\.\d+/g, '#')
  const entry: FailedFetch = { at: e.at, host: e.host, path, status: e.status, online: e.online }
  try {
    const list = [...readFailedFetches(), entry].slice(-FETCH_LOG_MAX)
    localStorage.setItem(FETCH_LOG_KEY, JSON.stringify(list))
  } catch {
    /* Full or refused: nothing to keep it in. */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT))
}

export function clearFailedFetches(): void {
  try {
    localStorage.removeItem(FETCH_LOG_KEY)
  } catch {
    /* Nothing kept. */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT))
}

export const onFailedFetches = (f: () => void): (() => void) => {
  window.addEventListener(EVENT, f)
  return () => window.removeEventListener(EVENT, f)
}

/** One line for the Debug page: "4:09:12 PM · api.open-meteo.com/v1/forecast → 429 · online". */
export function failedFetchLine(e: FailedFetch, clock: (d: Date) => string): string {
  return `${clock(new Date(e.at))} · ${e.host}${e.path} → ${e.status} · ${e.online ? 'online' : 'OFFLINE'}`
}
