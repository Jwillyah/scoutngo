/*
 * ===========================================================================
 * ONE STATION'S LATEST METAR. THIS FUNCTION LOGS NOTHING AND KEEPS NOTHING.
 *
 * WHY THERE IS A FUNCTION. weather.gov's latest observation usually carries
 * the METAR text, and when it does the phone reads it there. When it does
 * not, aviationweather.gov has it, and sends no CORS header a browser can
 * rely on, so this passes that one line on.
 *
 * WHAT IT RECEIVES: a four-character station id in a POST body ({"station":
 * "KNTU"}), or up to MAX_STATIONS of them ({"stations": ["KSFQ", ...]}: the
 * gap watch's stations along the sun's line, Batch J). No coordinate,
 * nothing about the user.
 *
 * SIMPLE-8, 4.1: with {"station": "KNTU", "hours": 24} the station's reports
 * of those hours come back too ("metars", newest first), for today's observed
 * high and low (src/core/tempNow.ts todayHiLo). Still only the id.
 * ===========================================================================
 */
const SOURCE = 'https://aviationweather.gov/api/data/metar'

/*
 * SIMPLE-8d-0, 2 (12 Dec 4:06 PM: /api/metar → 502 and an AbortError on the
 * phone). The endpoint, ids/format/hours and the raw lines ("METAR KNTU
 * 142156Z …", newest first) still stand: one request on 14 Dec, 22:20Z,
 * answered 200 text/plain. What changes: the request says who it is, as the
 * Data API asks (it was sent with no User-Agent but the runtime's own); it
 * gives up in UPSTREAM_TIMEOUT_MS, inside the phone's own wait, so the phone
 * hears why instead of aborting; 204 (no reports) is "none", never an error;
 * and every failure is JSON that says which one it was.
 */
const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
export const UPSTREAM_TIMEOUT_MS = 6000

type Asked = { ok: true; lines: string[] } | { ok: false; response: Response }

const failed = (reason: 'timeout' | 'upstream' | 'network', upstreamStatus?: number): Asked => ({
  ok: false,
  response: Response.json(
    {
      status: 'error',
      reason,
      ...(upstreamStatus === undefined ? {} : { upstreamStatus }),
      message: reason === 'timeout' ? `The METAR service did not answer in ${UPSTREAM_TIMEOUT_MS / 1000} s.` : reason === 'upstream' ? `The METAR service answered ${upstreamStatus}.` : 'The METAR service could not be reached.',
    },
    { status: reason === 'timeout' ? 504 : 502, headers: { 'cache-control': 'no-store' } },
  ),
})

export async function askUpstream(query: string, fetchImpl: typeof fetch = fetch): Promise<Asked> {
  try {
    const r = await fetchImpl(`${SOURCE}?${query}`, { headers: { 'user-agent': UA, accept: 'text/plain' }, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) })
    if (r.status === 204) return { ok: true, lines: [] }
    if (!r.ok) return failed('upstream', r.status)
    return { ok: true, lines: (await r.text()).split('\n').map((l) => l.trim()).filter((l) => l !== '') }
  } catch (e) {
    return failed((e as { name?: string } | null)?.name === 'TimeoutError' || (e as { name?: string } | null)?.name === 'AbortError' ? 'timeout' : 'network')
  }
}

export function stationOf(body: unknown): string | null {
  const station = typeof (body as { station?: unknown } | null)?.station === 'string' ? (body as { station: string }).station.toUpperCase() : ''
  return /^[A-Z][A-Z0-9]{3}$/.test(station) ? station : null
}

export const MAX_STATIONS = 12
/** The most hours of one station's reports asked for (a day since local midnight, and some). */
export const MAX_HOURS = 30

/** The hours of history a body asks for, a whole number 1..MAX_HOURS; null when it asks for none. */
export function hoursOf(body: unknown): number | null {
  const h = (body as { hours?: unknown } | null)?.hours
  return typeof h === 'number' && Number.isInteger(h) && h >= 1 && h <= MAX_HOURS ? h : null
}

/** The station list of a body, each a valid id, at most MAX_STATIONS; null when there is none. */
export function stationsOf(body: unknown): string[] | null {
  const list = (body as { stations?: unknown } | null)?.stations
  if (!Array.isArray(list)) return null
  const ids = list.map((x) => (typeof x === 'string' ? x.toUpperCase() : '')).filter((x) => /^[A-Z][A-Z0-9]{3}$/.test(x))
  return ids.length === 0 ? null : [...new Set(ids)].slice(0, MAX_STATIONS)
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ status: 'error', message: 'Expected a JSON body.' }, { status: 400 })
  }
  const many = stationsOf(body)
  if (many !== null) {
    const got = await askUpstream(`ids=${many.join(',')}&format=raw&hours=2`)
    if (!got.ok) return got.response
    /* The latest of each: the service lists newest first. */
    const metars = many.flatMap((id) => {
      const m = got.lines.find((l) => l.startsWith(`${id} `) || l.startsWith(`METAR ${id} `) || l.startsWith(`SPECI ${id} `))
      return m === undefined ? [] : [m]
    })
    return Response.json({ status: 'ok', metars }, { headers: { 'cache-control': 'no-store' } })
  }
  const station = stationOf(body)
  if (station === null) return Response.json({ status: 'error', message: 'Expected a four-character station id.' }, { status: 400 })
  const hours = hoursOf(body)
  const got = await askUpstream(`ids=${station}&format=raw&hours=${hours ?? 2}`)
  if (!got.ok) return got.response
  const mine = got.lines.filter((l) => l.startsWith(`${station} `) || l.startsWith(`METAR ${station} `) || l.startsWith(`SPECI ${station} `))
  const metar = mine[0]
  if (metar === undefined) return Response.json({ status: 'none' }, { status: 404 })
  return Response.json({ status: 'ok', metar, ...(hours === null ? {} : { metars: mine }) }, { headers: { 'cache-control': 'no-store' } })
}
