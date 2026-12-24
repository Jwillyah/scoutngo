/*
 * THE NETWORK, AS THIS PHONE SAW IT (Batch N, Section 0 E1: "cellular still
 * fails"). Every fetch the page makes is noted here as it finishes: when,
 * which host and path, the status or the error's name, how long. In memory
 * only, for this session, and never the query string (it can hold the
 * rounded spot): nothing is kept or sent. A hidden triple tap on the home's
 * date shows the last few (NetDebug in Home.tsx), so a screenshot on
 * cellular says which request failed and how.
 */
import { noteFailedFetch } from './fetchLog.ts'

/*
 * SIMPLE-8c, P0 (a): what kind of failure, in one word, so a pasted log reads
 * at a glance. On 10 Dec every call failed on LTE and nothing on the phone said
 * how; the cause (11 Dec 8:32) was Settings › Cellular › Safari switched off,
 * which a Home Screen app obeys: every fetch rejects at once, no answer.
 *   ok       an answer under 400 (an opaque redirect, status 0, is an answer)
 *   http     an answer of 400 or more
 *   timeout  no answer in time (AbortSignal.timeout's TimeoutError)
 *   abort    the app cancelled it (AbortError: a screen closed, a newer ask)
 *   offline  no answer, and the phone said it had no network
 *   network  no answer while the phone said it had one: DNS, TLS, CORS, the
 *            radio's permission (the browser does not say which)
 */
export type NetKind = 'ok' | 'http' | 'timeout' | 'abort' | 'offline' | 'network'
export function netKind(status: number | string, deviceOnline: boolean): NetKind {
  if (typeof status === 'number') return status >= 400 ? 'http' : 'ok'
  if (status === 'TimeoutError') return 'timeout'
  if (status === 'AbortError') return 'abort'
  return deviceOnline ? 'network' : 'offline'
}

/*
 * SIMPLE-8c, P0 (a): whether the service worker answered. By the worker's own
 * rule (src/sw/shellRoutes.ts routeOf), not a guess: 'sw' it answered (the
 * app's own files), 'net' it passed the request to the network (every /api,
 * Open-Meteo, radar, NOAA, NWS call), 'none' no worker controls the page.
 * The rule is restated here, not imported: a module the page and the worker
 * share becomes a chunk sw.js imports, and the build refuses that (vite.config.ts).
 * tests/netLogKinds.test.ts holds the two to the same answers.
 */
export type NetSw = 'sw' | 'net' | 'none'
/** The worker's public files, the same list as src/sw/shellRoutes.ts SHELL_PUBLIC. */
export const SW_PUBLIC: readonly string[] = ['/favicon.svg', '/icons.svg', '/manifest.json', '/icons/apple-touch-icon.png', '/icons/icon-192.png', '/fonts/manrope-wordmark.woff2', '/home/band-light.webp', '/home/band-tide.webp', '/home/band-surf.webp', '/home/band-wind.webp']
export function swPart(url: string, origin: string, controlled: boolean, method = 'GET'): NetSw {
  if (!controlled) return 'none'
  try {
    const u = new URL(url, origin)
    if (method.toUpperCase() !== 'GET' || u.origin !== origin || u.pathname.startsWith('/api/') || u.pathname === '/sw.js') return 'net'
    return u.pathname.startsWith('/assets/') || SW_PUBLIC.includes(u.pathname) ? 'sw' : 'net'
  } catch {
    return 'net'
  }
}

export interface NetEntry {
  at: number
  host: string
  path: string
  /** HTTP status, or the error's name ("TypeError", "TimeoutError", "AbortError"). */
  status: number | string
  ms: number
  /** SIMPLE-8c, P0 (a): the failure's kind (netKind); from the status when not given. */
  kind?: NetKind
  /** SIMPLE-8c, P0 (a): whether the service worker answered (swPart). */
  sw?: NetSw
}

const MAX = 60
const listeners = new Set<() => void>()
let version = 0
/** SIMPLE-8c, P0 (b): a screen that reads the log redraws when it grows. */
export function onNet(f: () => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}
export const netVersion = (): number => version
const entries: NetEntry[] = []
let installed = false

export function netEntries(): readonly NetEntry[] {
  return entries
}

export function noteNet(e: NetEntry): void {
  entries.push({ ...e, kind: e.kind ?? netKind(e.status, true) })
  if (entries.length > MAX) entries.splice(0, entries.length - MAX)
  version += 1
  for (const f of [...listeners]) f()
}

/** For tests. */
export function clearNet(): void {
  entries.length = 0
  version += 1
  for (const f of [...listeners]) f()
}

/*
 * SIMPLE-8c, P0 (b): HOW MANY OF THE LAST REQUESTS GOT NO ANSWER AT ALL, in a
 * row, newest first: a network failure or a timeout. Any answer (even a 404 or
 * the connectivity check's 400) ends the run; an abort (the app's own cancel)
 * says nothing either way and is skipped.
 */
export function noAnswerRun(list: readonly NetEntry[] = entries): number {
  let n = 0
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const k = list[i].kind ?? netKind(list[i].status, true)
    if (k === 'abort') continue
    if (k === 'network' || k === 'timeout') n += 1
    else break
  }
  return n
}

/** Host and path of a request, never its query. */
export function wherePart(url: string, origin: string): { host: string; path: string } {
  try {
    const u = new URL(url, origin)
    /* Batch MAP2, Section 4: a path can hold a place (weather.gov's /points/36.84,-75.97); its decimals are masked, so a screenshot of these lines says nothing about where. */
    const path = u.pathname.replace(/-?\d+\.\d+/g, '#')
    return { host: u.origin === origin ? 'this app' : u.host, path: path.length > 28 ? `${path.slice(0, 27)}…` : path }
  } catch {
    return { host: '?', path: '' }
  }
}

/*
 * SIMPLE-8d-0, 3: CANCELLED IS NOT FAILED. A pan or a zoom cancels the map's
 * tiles still in flight (MapLibre aborts them, AbortError); on 12 Dec 4:05 PM
 * those filled Settings › Debug › Requests that failed with GIBS rows. They stay
 * in the request log as kind 'abort', and never in the failed list.
 */
export const cancelled = (status: number | string): boolean => netKind(status, true) === 'abort'
/* Addresses asked knowing a 404 is a likely answer (src/lib/gibsNewest.ts probes): a miss there is an answer, not a failure. */
const expectedMisses = new Set<string>()
export function expectMiss(url: string): void {
  expectedMisses.add(url)
  if (expectedMisses.size > 64) expectedMisses.delete(expectedMisses.values().next().value as string)
}

/** Wraps the page's fetch once, at start-up (main.tsx). */
export function watchNet(): void {
  if (installed || typeof window === 'undefined' || typeof window.fetch !== 'function') return
  installed = true
  const real = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const t0 = performance.now()
    const where = wherePart(url, location.origin)
    const method = init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')
    const sw = swPart(url, location.origin, navigator.serviceWorker?.controller != null, method)
    try {
      const r = await real(input, init)
      noteNet({ at: Date.now(), ...where, status: r.status, ms: Math.round(performance.now() - t0), kind: netKind(r.status, navigator.onLine !== false), sw })
      /* Batch SIMPLE-5, Section 0.8: a failed request is kept on the phone for Last errors (src/lib/fetchLog.ts). */
      /* Not the connectivity check, which is answered 400 on purpose (src/lib/connectivity.ts PROBE_URL). */
      /* SIMPLE-8d-0, 3: a probe for the newest satellite slot is ASKED to miss (expectMiss): not a request that failed. */
      if (r.status >= 400 && !/\/api\/forecast$/.test(url) && !(r.status === 404 && expectedMisses.has(url))) noteFailedFetch({ at: Date.now(), ...where, status: r.status, online: navigator.onLine })
      return r
    } catch (error) {
      const status = error instanceof Error ? error.name : 'error'
      noteNet({ at: Date.now(), ...where, status, ms: Math.round(performance.now() - t0), kind: netKind(status, navigator.onLine !== false), sw })
      if (!cancelled(status)) noteFailedFetch({ at: Date.now(), ...where, status, online: navigator.onLine })
      throw error
    }
  }
}

/** The debug lines: the network as the phone reports it, then the last requests, newest first. */
export function netLines(now: number, deviceOnline: boolean, appOnline: boolean, swControlled: boolean, connection: string | null, n = 8): string[] {
  const ok = entries.filter((e) => typeof e.status === 'number' && e.status < 400).length
  const head = `device ${deviceOnline ? 'online' : 'OFFLINE'} · app ${appOnline ? 'online' : 'OFFLINE'} · sw ${swControlled ? 'on' : 'off'}${connection === null ? '' : ` · ${connection}`} · ${ok}/${entries.length} ok`
  const rows = [...entries]
    .reverse()
    .slice(0, n)
    .map((e) => `${Math.round((now - e.at) / 1000)}s ago ${e.host}${e.path} → ${e.status} ${e.ms}ms`)
  return [head, ...rows]
}

/*
 * BATCH MAP2, SECTION 4: "COPY DEBUG". The last COPY_N requests as plain
 * text to paste into a message: how long ago, the host, the status and how
 * long it took. Not the path (a map tile's path is a map cell) and never the
 * query: nothing about where the phone or the spot is.
 * SIMPLE-8c, P0 (a): the last 50 (Settings › Debug shows the same 50), each
 * with its kind (netKind) and whether the service worker answered (swPart).
 */
export const COPY_N = 50
const SW_WORDS: Record<NetSw, string> = { sw: 'service worker', net: 'network', none: 'no worker' }
/** One request, for the copy and for Settings › Debug: "12s ago · api.open-meteo.com · TypeError · network · 31 ms · network". */
export function netRow(e: NetEntry, now: number): string {
  const kind = e.kind ?? netKind(e.status, true)
  return [`${Math.round((now - e.at) / 1000)}s ago`, e.host, String(e.status), kind === 'ok' || kind === 'http' ? null : kind, `${e.ms} ms`, e.sw === undefined ? null : SW_WORDS[e.sw]].filter((x) => x !== null).join(' · ')
}
export function netCopyText(now: number, head: string, n = COPY_N): string {
  const rows = [...entries]
    .reverse()
    .slice(0, n)
    .map((e) => netRow(e, now))
  return [head, ...rows].join('\n')
}
