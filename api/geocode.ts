/*
 * ===========================================================================
 * THIS FUNCTION LOGS NOTHING. DELIBERATELY.
 *
 * THE QUESTION IS IN THE BODY, NOT THE URL. Vercel keeps the request path of
 * every call, query string included; what a person types into the place
 * search is as personal as the venue. A POST body is not logged.
 *
 * WHY IT EXISTS (SIMPLE-8, 4.14). The place search asked Photon and Nominatim
 * from the phone, so both saw the phone's IP address with every search. Now
 * the phone asks this function and the function asks them: Photon and
 * Nominatim see this app's server, not the person. It identifies as
 * `ScoutNGo (+https://github.com/Jwillyah/scoutngo)`, as Nominatim's policy
 * asks (a page cannot set a User-Agent; a function can).
 *
 * NOT AN OPEN PROXY. Three questions only, each to one fixed address:
 *   photon   https://photon.komoot.io/api/                 (search as you type)
 *   search   https://nominatim.openstreetmap.org/search    (on Enter, or when Photon has not the name)
 *   reverse  https://nominatim.openstreetmap.org/reverse   (naming a dropped pin)
 * Each takes a fixed list of parameters, every value checked; anything else is
 * a 400. A position, where one is allowed, is at most 2 decimals (about a
 * kilometre): the most the app ever sends (a typed town's centre, a pin named
 * to 2 decimals), so nothing finer can pass through here even by mistake.
 *
 * NOMINATIM'S RULES: one request a second for the whole application, and
 * answers cached. WHAT A SERVERLESS FUNCTION CAN PROMISE, SAID PLAINLY:
 *   - the one-a-second clock and the cache live in this instance's memory.
 *     One warm instance keeps one a second and answers a repeat from memory;
 *     a cold start begins with an empty cache, and two instances running at
 *     once each keep their own clock. A truly global clock and a 30-day cache
 *     that outlives an instance need a shared store, which this app does not
 *     have (no database, CLAUDE.md), so they are not claimed.
 *   - the phone keeps its own one-a-second clock too (src/lib/search.ts), and
 *     asks Nominatim only on Enter or when Photon has not the name, so the
 *     load is a person pressing Enter, not keystrokes.
 *   - not a CDN cache: that needs a GET, and a GET puts the words in the URL,
 *     which the log keeps (tests/apiBodies.test.ts).
 *
 * WHAT IS KEPT: a Nominatim SEARCH answer, by its parameters alone (the words
 * typed, and a typed town's box when one was), in this instance's memory, at
 * most 30 days and 500 answers. Nothing about who asked: no IP, no header, no
 * time of asking beyond the answer's age. A REVERSE answer is not kept: its
 * key is a position.
 * ===========================================================================
 */

const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'

type Service = 'photon' | 'search' | 'reverse'

const COORD = /^-?\d{1,3}(\.\d{1,2})?$/
const SMALL_INT = /^\d{1,2}$/
const FLAG = /^[01]$/
const words = (v: string) => v.trim() !== '' && v.length <= 200

/** Each question: its one address, and the parameters it may carry with a check for each value. */
const SERVICES: Record<Service, { url: string; params: Record<string, (v: string) => boolean> }> = {
  photon: {
    url: 'https://photon.komoot.io/api/',
    params: {
      q: words,
      limit: (v) => SMALL_INT.test(v) && Number(v) <= 20,
      lat: (v) => COORD.test(v) && Math.abs(Number(v)) <= 90,
      lon: (v) => COORD.test(v) && Math.abs(Number(v)) <= 180,
      zoom: (v) => SMALL_INT.test(v) && Number(v) <= 18,
      location_bias_scale: (v) => /^(0(\.\d{1,2})?|1)$/.test(v),
      lang: (v) => /^[a-z]{2}$/.test(v),
    },
  },
  search: {
    url: 'https://nominatim.openstreetmap.org/search',
    params: {
      q: words,
      format: (v) => v === 'json' || v === 'jsonv2',
      limit: (v) => SMALL_INT.test(v) && Number(v) <= 20,
      countrycodes: (v) => /^[a-z]{2}(,[a-z]{2}){0,4}$/.test(v),
      viewbox: (v) => {
        const p = v.split(',')
        return p.length === 4 && p.every((x) => COORD.test(x))
      },
      bounded: (v) => FLAG.test(v),
      addressdetails: (v) => FLAG.test(v),
    },
  },
  reverse: {
    url: 'https://nominatim.openstreetmap.org/reverse',
    params: {
      format: (v) => v === 'json' || v === 'jsonv2',
      lat: (v) => COORD.test(v) && Math.abs(Number(v)) <= 90,
      lon: (v) => COORD.test(v) && Math.abs(Number(v)) <= 180,
      zoom: (v) => SMALL_INT.test(v) && Number(v) <= 18,
      addressdetails: (v) => FLAG.test(v),
    },
  },
}

/**
 * The upstream URL for a question, or null when it is not one this function
 * asks. Pure; the parameters in the order sent, so the same question is the
 * same URL (the cache key, and the key the tests' saved answers are under).
 */
export function upstreamFor(body: unknown): string | null {
  const b = body as { service?: unknown; params?: unknown } | null
  if (b === null || typeof b !== 'object') return null
  const service = b.service
  if (service !== 'photon' && service !== 'search' && service !== 'reverse') return null
  const spec = SERVICES[service]
  const params = b.params
  if (params === null || typeof params !== 'object' || Array.isArray(params)) return null
  const out = new URLSearchParams()
  for (const [k, v] of Object.entries(params as Record<string, unknown>)) {
    const check = spec.params[k]
    if (check === undefined || typeof v !== 'string' || !check(v)) return null
    out.set(k, v)
  }
  /* A search with no words, or a reverse with no point, is not a question. */
  if (service !== 'reverse' && !out.has('q')) return null
  if (service === 'reverse' && (!out.has('lat') || !out.has('lon'))) return null
  return `${spec.url}?${out}`
}

/** How long each service gets before this answers "did not answer". */
export const PHOTON_TIMEOUT_MS = 5000
export const NOMINATIM_TIMEOUT_MS = 8000

/* ------------------------------------------------------- Nominatim's clock */
export const NOMINATIM_GAP_MS = 1000
/** Longer than this in the queue and the answer is "busy" rather than a function left waiting. */
const MAX_WAIT_MS = 4000
let nextSlot = 0

/** The wait before this request may go, the slot taken; null when the queue is too long. */
export function takeSlot(now: number = Date.now()): number | null {
  const at = Math.max(now, nextSlot)
  if (at - now > MAX_WAIT_MS) return null
  nextSlot = at + NOMINATIM_GAP_MS
  return at - now
}

/* ------------------------------------------------------------- the cache */
export const CACHE_MS = 30 * 86_400_000
const CACHE_MAX = 500
const cache = new Map<string, { at: number; body: string }>()

export function cached(key: string, now: number = Date.now()): string | null {
  const hit = cache.get(key)
  if (hit === undefined) return null
  cache.delete(key)
  if (now - hit.at > CACHE_MS) return null
  /* Most recently used last: the oldest goes first when full. */
  cache.set(key, hit)
  return hit.body
}

function keep(key: string, body: string, now: number): void {
  cache.set(key, { at: now, body })
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string)
}

/** For the tests: an empty cache and a free clock. */
export function resetGeocode(): void {
  cache.clear()
  nextSlot = 0
}

const json = (body: string, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function POST(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ status: 'error', message: 'Expected a JSON body.' }, { status: 400 })
  }
  const url = upstreamFor(body)
  if (url === null) return Response.json({ status: 'error', message: 'Not a question this function asks.' }, { status: 400 })
  const nominatim = !url.startsWith(SERVICES.photon.url)
  const isSearch = url.startsWith(SERVICES.search.url)
  if (isSearch) {
    const hit = cached(url)
    if (hit !== null) return json(hit)
  }
  if (nominatim) {
    const wait = takeSlot()
    if (wait === null) return Response.json({ status: 'error', message: 'Busy: the place search allows one question a second.' }, { status: 503 })
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  }
  try {
    /* English names where the service has them ("Lisbon", not "Lisboa"), as the app is written in English. */
    /*
     * A time limit, so a stalled service is a quick "did not answer" and the phone moves on (to
     * Nominatim when Photon is the one stalled). 9 Dec, 09:55: Photon took every request and
     * answered none for over 40 s (its front page answered at once).
     */
    const response = await fetch(url, { signal: AbortSignal.timeout(nominatim ? NOMINATIM_TIMEOUT_MS : PHOTON_TIMEOUT_MS), headers: { 'User-Agent': UA, Accept: 'application/json', 'Accept-Language': 'en' } })
    const text = await response.text()
    if (!response.ok) return Response.json({ status: 'error', message: `The place search said ${response.status}.` }, { status: 502 })
    JSON.parse(text)
    if (isSearch) keep(url, text, Date.now())
    return json(text)
  } catch {
    return Response.json({ status: 'error', message: 'Could not reach the place search.' }, { status: 502 })
  }
}
