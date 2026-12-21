/*
 * ===========================================================================
 * WEATHER.GOV AND NOWCOAST, FOR A PLACE. THIS FUNCTION LOGS NOTHING, READS
 * NOTHING ABOUT THE PHONE AND PASSES NOTHING OF IT ON.
 *
 * SIMPLE-8d-1e, Section 5 (docs/design/privacy-location.md, "Go through our
 * edge function"): every weather.gov and nowCOAST request that carries a
 * place comes here, so the National Weather Service sees this server, never
 * the phone's address. The phone builds the question in the location gate
 * (src/core/locationGate.ts: nwsPointsUrl, nwsZonesUrl, nwsAlertsUrl,
 * lightningUrl).
 *
 * WHAT IT RECEIVES, AS A POST BODY (never the URL: Vercel keeps request
 * paths, query strings included; tests/apiBodies.test.ts): `ask`, one of
 * five shapes, and a place already snapped by the phone: `at`, the centre of a 0.02° cell (odd hundredths: 36.85,
 * -75.99), or `bbox`, a box on the 0.02° grid (even hundredths). Anything
 * finer, or off the grid, is refused here, so a precise pin can never be
 * passed on. The upstream request carries the project's
 * User-Agent and an Accept, and nothing from the phone's request: no header,
 * no address.
 *
 * Requests by an id (a station, a zone, a product, an office's grid square)
 * are not asked here: they go to weather.gov directly, for launch
 * (docs/privacy/requests.md).
 * ===========================================================================
 */
export const config = { runtime: 'edge' }

const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
export const NWS_HOST = 'https://api.weather.gov'
export const NOWCOAST_WMS = 'https://nowcoast.noaa.gov/geoserver/ows'
export const LIGHTNING_LAYER = 'lightning_detection:ldn_lightning_strike_density'
/** The lightning box is at most this many degrees on a side (the app asks 3, snapped outward). */
export const MAX_BOX_DEG = 3.2
const LIGHTNING_PX = '40'

const TWO = /^-?\d{1,3}\.\d{2}$/
const hundredths = (v: string) => Math.round(Number(v) * 100)
/** A 0.02° cell centre: 2 decimals, odd hundredths (36.85, -75.99); never 36.84 or 36.845. */
export const onCell = (v: string): boolean => TWO.test(v) && Math.abs(hundredths(v)) % 2 === 1
/** On the 0.02° grid: 2 decimals, even hundredths (35.34, -77.50). */
export const onGrid = (v: string): boolean => TWO.test(v) && Math.abs(hundredths(v)) % 2 === 0

export type Checked = { ok: true; upstream: string; accept: string } | { ok: false; status: number; message: string }

function point(at: string | null): string | null {
  const p = (at ?? '').split(',')
  if (p.length !== 2 || !p.every(onCell)) return null
  if (Math.abs(Number(p[0])) > 90 || Math.abs(Number(p[1])) > 180) return null
  return `${p[0]},${p[1]}`
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.length < 64 ? v : null)

/** The upstream URL to ask for this body, or why not. Pure: no network. */
export function upstreamFor(body: unknown): Checked {
  const q = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const ask = str(q.ask) ?? ''
  const geo = 'application/geo+json'
  if (ask === 'points' || ask === 'zones-marine' || ask === 'zones-public' || ask === 'alerts') {
    const at = point(str(q.at))
    if (at === null) return { ok: false, status: 400, message: 'Expected at=lat,lon, each the centre of a 0.02° cell.' }
    if (ask === 'points') return { ok: true, upstream: `${NWS_HOST}/points/${at}`, accept: geo }
    if (ask === 'alerts') return { ok: true, upstream: `${NWS_HOST}/alerts/active?point=${at}`, accept: geo }
    return { ok: true, upstream: `${NWS_HOST}/zones?type=${ask.slice(6)}&point=${at}`, accept: geo }
  }
  if (ask === 'lightning') {
    const b = (str(q.bbox) ?? '').split(',')
    const time = str(q.time) ?? ''
    if (b.length !== 4 || !b.every(onGrid)) return { ok: false, status: 400, message: 'Expected bbox=s,w,n,e on the 0.02° grid.' }
    const [s, w, n, e] = b.map(Number)
    if (!(n > s && e > w && n - s <= MAX_BOX_DEG && e - w <= MAX_BOX_DEG && Math.abs(s) <= 90 && Math.abs(n) <= 90)) return { ok: false, status: 400, message: 'Not a lightning box this app asks for.' }
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/.test(time)) return { ok: false, status: 400, message: 'Expected a frame time.' }
    const p = new URLSearchParams({ service: 'WMS', version: '1.3.0', request: 'GetMap', layers: LIGHTNING_LAYER, styles: '', crs: 'EPSG:4326', bbox: b.join(','), width: LIGHTNING_PX, height: LIGHTNING_PX, format: 'image/png', transparent: 'true', time })
    return { ok: true, upstream: `${NOWCOAST_WMS}?${p.toString()}`, accept: 'image/png' }
  }
  return { ok: false, status: 400, message: 'Not a question this app asks.' }
}

/*
 * A Vercel Web Handler. POST is the only export, reading a JSON body; Vercel
 * answers any other method with 405 before this module is reached.
 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown = null
  try {
    body = await request.json()
  } catch {
    /* refused below */
  }
  const checked = upstreamFor(body)
  if (!checked.ok) return new Response(JSON.stringify({ error: true, reason: checked.message }), { status: checked.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  let r: Response
  try {
    /* The project's identity and an Accept: nothing from the phone's request. */
    r = await fetch(checked.upstream, { headers: { 'user-agent': UA, accept: checked.accept }, signal: AbortSignal.timeout(9000) })
  } catch {
    return new Response(JSON.stringify({ error: true, reason: 'The weather service did not answer.' }), { status: 504, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  }
  /* A POST is not kept by the CDN; the phone keeps its own answers (a point's office for the session, alerts for minutes). */
  return new Response(await r.arrayBuffer(), { status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream', 'cache-control': 'no-store' } })
}
