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
 * six shapes with a place (the sixth, zones-marine-near, SIMPLE-8d-2c 6.1, is answered
 * from 17 weather.gov questions round the cell, merged to zone ids) and, SIMPLE-8d-2c 5.3,
 * two with none (`gmgsi`, a world map tile at zoom 0 to 3, and `gmgsi-times`); the place
 * already snapped by the phone: `at`, the centre of a 0.02° cell (odd hundredths: 36.85,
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

/** `many`: the questions this one answer is made of (the marine zones near a cell), asked together and merged. */
export type Checked = { ok: true; upstream: string; accept: string; many?: string[] } | { ok: false; status: number; message: string }

function point(at: string | null): string | null {
  const p = (at ?? '').split(',')
  if (p.length !== 2 || !p.every(onCell)) return null
  if (Math.abs(Number(p[0])) > 90 || Math.abs(Number(p[1])) > 180) return null
  return `${p[0]},${p[1]}`
}

/*
 * SIMPLE-8d-2c, 6.1: the points round a cell centre whose marine zones are
 * asked, each snapped to its own 0.02° cell: the cell, then 8 bearings at
 * 20 and 40 km, each once. An Edge Function imports nothing from the repo
 * (tests/apiRuntime.test.ts), so this is src/core/marineAlerts.ts
 * marineZoneCells written again; tests/marineAlerts.test.ts holds the two
 * to the same cells.
 */
const NEAR_RINGS_M = [20_000, 40_000]
const EARTH_M = 6371008.8
const cellOf = (v: number) => (Math.floor(v / 0.02 + 1e-9) * 0.02 + 0.01).toFixed(2)
export function nearCells(lat: number, lon: number): string[] {
  const rad = Math.PI / 180
  const out = [`${cellOf(lat)},${cellOf(lon)}`]
  for (const m of NEAR_RINGS_M) {
    for (let b = 0; b < 360; b += 45) {
      const d = m / EARTH_M
      const p1 = lat * rad
      const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b * rad))
      const l2 = lon * rad + Math.atan2(Math.sin(b * rad) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2))
      const c = `${cellOf(p2 / rad)},${cellOf(l2 / rad)}`
      if (!out.includes(c)) out.push(c)
    }
  }
  return out
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.length < 64 ? v : null)

/** The upstream URL to ask for this body, or why not. Pure: no network. */
export function upstreamFor(body: unknown): Checked {
  const q = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const ask = str(q.ask) ?? ''
  const geo = 'application/geo+json'
  if (ask === 'points' || ask === 'zones-marine' || ask === 'zones-public' || ask === 'alerts' || ask === 'zones-marine-near') {
    const at = point(str(q.at))
    if (at === null) return { ok: false, status: 400, message: 'Expected at=lat,lon, each the centre of a 0.02° cell.' }
    if (ask === 'points') return { ok: true, upstream: `${NWS_HOST}/points/${at}`, accept: geo }
    if (ask === 'alerts') return { ok: true, upstream: `${NWS_HOST}/alerts/active?point=${at}`, accept: geo }
    if (ask === 'zones-marine-near') {
      /* SIMPLE-8d-2c, 6.1: the marine zones within 40 km of the cell, each point asked snapped to its own cell (src/core/marineAlerts.ts marineZoneCells), nearest first. */
      const [lat, lon] = at.split(',').map(Number)
      const many = nearCells(lat, lon).map((c) => `${NWS_HOST}/zones?type=marine&point=${c}`)
      return { ok: true, upstream: many[0], accept: geo, many }
    }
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
  /*
   * SIMPLE-8d-2c, 5.3: the Clouds layer at world zoom, NOAA/NESDIS's global
   * mosaic of the geostationary satellites (GMGSI, longwave infrared, hourly)
   * on nowCOAST. A map tile at zoom 0 to GMGSI_MAX_Z only: a quarter of the
   * world at its finest, never a place. `gmgsi-times` asks which hours are
   * published (the capabilities' time dimension), so the tag says the frame
   * really drawn.
   */
  if (ask === 'gmgsi') {
    const [z, x, y] = [q.z, q.x, q.y].map((v) => (typeof v === 'number' && Number.isInteger(v) ? v : -1))
    const time = str(q.time) ?? ''
    if (!(z >= 0 && z <= GMGSI_MAX_Z && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z)) return { ok: false, status: 400, message: `Expected a map tile at zoom 0 to ${GMGSI_MAX_Z}.` }
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:00:00Z$/.test(time)) return { ok: false, status: 400, message: 'Expected an hour.' }
    const p = new URLSearchParams({ service: 'WMS', version: '1.3.0', request: 'GetMap', layers: GMGSI_LAYER, styles: '', crs: 'EPSG:3857', bbox: tileBox3857(z, x, y), width: '256', height: '256', format: 'image/png', transparent: 'true', time })
    return { ok: true, upstream: `${NOWCOAST_SAT_WMS}?${p.toString()}`, accept: 'image/png' }
  }
  if (ask === 'gmgsi-times') return { ok: true, upstream: `${NOWCOAST_SAT_WMS}?service=WMS&version=1.3.0&request=GetCapabilities`, accept: 'application/xml' }
  return { ok: false, status: 400, message: 'Not a question this app asks.' }
}

/** nowCOAST's satellite WMS and its GMGSI longwave layer (verified 22 Dec: hourly time dimension, EPSG:3857, grey and alpha PNG). */
export const NOWCOAST_SAT_WMS = 'https://nowcoast.noaa.gov/geoserver/satellite/wms'
export const GMGSI_LAYER = 'global_longwave_imagery_mosaic'
/** The deepest zoom asked: at 4 and in the app draws GOES-East's 10-minute frames. */
export const GMGSI_MAX_Z = 3

/** A web-mercator tile's box, metres, as a WMS 1.3.0 EPSG:3857 bbox (minx,miny,maxx,maxy). */
export function tileBox3857(z: number, x: number, y: number): string {
  const half = 20037508.342789244
  const size = (2 * half) / 2 ** z
  return [-half + x * size, half - (y + 1) * size, -half + (x + 1) * size, half - y * size].map((v) => v.toFixed(2)).join(',')
}

/** The published hours of the GMGSI layer, newest last, from nowCOAST's capabilities. */
export function gmgsiTimes(xml: string): string[] {
  const at = xml.indexOf(`<Name>${GMGSI_LAYER}</Name>`)
  if (at < 0) return []
  const dim = /<Dimension name="time"[^>]*>([^<]*)<\/Dimension>/.exec(xml.slice(at))
  return (dim?.[1] ?? '').split(',').map((t) => t.trim().replace(/\.000Z$/, 'Z')).filter((t) => /^\d{4}-\d{2}-\d{2}T\d{2}:00:00Z$/.test(t))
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
  if (checked.many !== undefined) return mergedZones(checked.many)
  let r: Response
  try {
    /* The project's identity and an Accept: nothing from the phone's request. */
    r = await fetch(checked.upstream, { headers: { 'user-agent': UA, accept: checked.accept }, signal: AbortSignal.timeout(9000) })
  } catch {
    return new Response(JSON.stringify({ error: true, reason: 'The weather service did not answer.' }), { status: 504, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  }
  if ((body as { ask?: unknown } | null)?.ask === 'gmgsi-times') {
    /* The hours alone, not the 46 kB capabilities. */
    const times = r.ok ? gmgsiTimes(await r.text()) : []
    return new Response(JSON.stringify({ times }), { status: r.ok ? 200 : 502, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  }
  /* A POST is not kept by the CDN; the phone keeps its own answers (a point's office for the session, alerts for minutes). */
  return new Response(await r.arrayBuffer(), { status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream', 'cache-control': 'no-store' } })
}

/*
 * SIMPLE-8d-2c, 6.1: the marine zones near a cell, as one answer: each
 * point's /zones?type=marine answer, its zone ids kept in the order met
 * (nearest first), each once, and nothing else of them. 504 when none
 * answered; a point that did not answer is left out.
 */
async function mergedZones(urls: readonly string[]): Promise<Response> {
  const got = await Promise.all(
    urls.map(async (u) => {
      try {
        const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'application/geo+json' }, signal: AbortSignal.timeout(9000) })
        return r.ok ? ((await r.json()) as { features?: { properties?: { id?: unknown } }[] }) : null
      } catch {
        return null
      }
    }),
  )
  const headers = { 'content-type': 'application/geo+json', 'cache-control': 'no-store' }
  if (got.every((g) => g === null)) return new Response(JSON.stringify({ error: true, reason: 'The weather service did not answer.' }), { status: 504, headers })
  const ids: string[] = []
  for (const g of got) for (const f of g?.features ?? []) if (typeof f.properties?.id === 'string' && /^[A-Z]{3}\d{3}$/.test(f.properties.id) && !ids.includes(f.properties.id)) ids.push(f.properties.id)
  return new Response(JSON.stringify({ type: 'FeatureCollection', features: ids.map((id) => ({ properties: { id } })), asked: urls.length, answered: got.filter((g) => g !== null).length }), { status: 200, headers })
}
