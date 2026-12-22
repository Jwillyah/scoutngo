/*
 * SIMPLE-8d-2c, 6.1: the Gale Watch of 22 Dec 2026 on the Virginia waters,
 * as weather.gov answered /alerts/active?zone=… at 12:36 PM EST (one live
 * request, the project's identity: tests/data/alerts-2026-12-22-gale-watch.json).
 * The zones near VB North End, as /zones?type=marine&point= answered for
 * each point the NOAA function asks round the cell 36.93, -75.99.
 */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nearCells, onCell, POST, upstreamFor } from '../api/noaa.ts'
import { alertWindKt, marineAlertLine, marineAlertLines, marineZoneCells, pickMarineAlerts } from '../src/core/marineAlerts.ts'
import { setClockHours } from '../src/core/timezone.ts'
import { NOAA_FN } from '../src/core/locationGate.ts'
import { marineAlertsFor, parseMarineAlerts } from '../src/lib/coastData.ts'
import { windSayFor } from '../src/lib/units.ts'

const GALE = JSON.parse(readFileSync(new URL('./data/alerts-2026-12-22-gale-watch.json', import.meta.url), 'utf8')) as { features: { id: string; properties: { geocode: { UGC: string[] } } }[] }
const TZ = 'America/New_York'
const NOW = new Date('2026-12-22T13:00:00-05:00')

/* What weather.gov answered for each point the NOAA function asks round VB North End's cell 36.93,-75.99 (22 Dec, 1:17 PM EST, the function itself, live). */
const LIVE_ZONES: Record<string, string> = {
  '36.93,-75.99': 'ANZ656',
  '37.11,-75.99': 'ANZ634',
  '37.05,-75.83': 'ANZ656',
  '36.93,-75.77': 'ANZ656',
  '36.81,-75.83': 'ANZ656',
  '37.05,-76.15': 'ANZ632',
  '37.19,-75.67': 'ANZ654',
  '36.93,-75.53': 'ANZ686',
  '36.67,-75.67': 'ANZ656',
  '36.57,-75.99': 'ANZ633',
  '36.93,-76.45': 'ANZ639',
  '37.19,-76.31': 'ANZ632',
}

type Asked = { url: string; body: string }
function nws(zoneAt: (at: string) => string | null, alerts: unknown = GALE) {
  const asked: Asked[] = []
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const body = typeof init?.body === 'string' ? init.body : ''
    asked.push({ url, body })
    if (url === NOAA_FN) {
      /* The function's own fan-out (api/noaa.ts), each point answered as weather.gov did. */
      const c = upstreamFor(JSON.parse(body))
      if (!c.ok || c.many === undefined) return new Response('{}', { status: 503 })
      const ids = c.many.map((u) => zoneAt(new URL(u).searchParams.get('point') ?? '')).filter((z): z is string => z !== null)
      return Response.json({ features: [...new Set(ids)].map((id) => ({ properties: { id } })) })
    }
    if (/^https:\/\/api\.weather\.gov\/alerts\/active(\?zone=|\/zone\/)/.test(url)) return Response.json(alerts)
    return new Response('{}', { status: 503 })
  }) as typeof fetch
  return { f, asked }
}

let t = NOW.getTime()
const fresh = () => (t += 3_600_000)

afterEach(() => setClockHours(12))

describe('the marine zones near the spot (SIMPLE-8d-2c, 6.1)', () => {
  it('finds the Gale Watch off a beach whose own cell holds no marine zone (the old code asked that one cell and found none)', async () => {
    /* The sand at the spot's cell; the coastal waters (ANZ656) east of -75.98. */
    const { f } = nws((at) => (Number(at.split(',')[1]) > -75.98 ? 'ANZ656' : null))
    const got = await marineAlertsFor({ lat: 36.8812, lon: -75.9861 }, f, fresh())
    expect(got?.map((a) => [a.event, a.zone, a.onset?.toISOString(), a.ends?.toISOString()])).toEqual([['Gale Watch', 'ANZ656', '2026-12-24T00:00:00.000Z', '2026-12-24T18:00:00.000Z']])
  })

  it('asks every zone within 40 km of VB North End, each cell snapped, the alerts by id in one question; one Gale Watch, the coastal waters’', async () => {
    const { f, asked } = nws((at) => LIVE_ZONES[at] ?? null)
    const got = await marineAlertsFor({ lat: 36.92, lon: -76.0 }, f, fresh())
    /* One question from the phone, its own cell; the function asks the 17 points round it. */
    const zoneAsks = asked.filter((a) => a.url === NOAA_FN)
    expect(zoneAsks.map((a) => a.body)).toEqual([JSON.stringify({ ask: 'zones-marine-near', at: '36.93,-75.99' })])
    const fan = upstreamFor(JSON.parse(zoneAsks[0].body))
    expect(fan.ok && fan.many?.length).toBe(17)
    for (const u of (fan.ok ? fan.many : undefined) ?? []) expect((new URL(u).searchParams.get('point') ?? '').split(',').every(onCell), u).toBe(true)
    const alertAsks = asked.filter((a) => a.url !== NOAA_FN)
    expect(alertAsks.map((a) => a.url)).toEqual(['https://api.weather.gov/alerts/active?zone=ANZ656,ANZ634,ANZ632,ANZ654,ANZ686,ANZ633,ANZ639'])
    expect(got).toHaveLength(1)
    expect(got?.[0].url).toBe(GALE.features.find((x) => x.properties.geocode.UGC.includes('ANZ656'))?.id)
    expect(marineAlertLines(got, NOW, TZ)).toEqual(['Gale Watch, Wed 7 PM to Thu 1 PM: south winds 25 to 30 kt, gusts to 40 kt'])
  })

  it('keeps an alert once by its id, and nothing at all when no zone is near (never "clear")', async () => {
    const twice = { features: [...GALE.features, ...GALE.features] }
    const zones = ['ANZ656', 'ANZ634']
    const picked = pickMarineAlerts(parseMarineAlerts(twice as never, 'ANZ656').map((a) => ({ ...a, id: a.url ?? null, zones: a.zones ?? [] })), zones)
    expect(picked.map((a) => a.zone)).toEqual(['ANZ656'])
    const inland = nws(() => null)
    expect(await marineAlertsFor({ lat: 38.03, lon: -78.48 }, inland.f, fresh())).toEqual([])
    expect(inland.asked.some((a) => a.url !== NOAA_FN)).toBe(false)
    expect(marineAlertLines([], NOW, TZ)).toEqual([])
    expect(marineAlertLines(null, NOW, TZ)).toEqual([])
  })

  it('says the window and only the wind the text gives, in the chosen unit', () => {
    const [a] = parseMarineAlerts({ features: [GALE.features[1]] } as never, 'ANZ656')
    const say = { event: a.event, onset: a.onset ?? null, ends: a.ends, description: a.description }
    expect(alertWindKt(a.description)).toEqual({ dir: 'South', lo: 25, hi: 30, gust: 40 })
    expect(marineAlertLine(say, NOW, TZ, windSayFor('mph'))).toBe('Gale Watch, Wed 7 PM to Thu 1 PM: south winds 29 to 35 mph, gusts to 46 mph')
    expect(marineAlertLine(say, new Date('2026-12-24T09:00:00-05:00'), TZ)).toBe('Gale Watch, until 1 PM: south winds 25 to 30 kt, gusts to 40 kt')
    expect(marineAlertLine(say, new Date('2026-12-24T14:00:00-05:00'), TZ)).toBeNull()
    expect(marineAlertLine({ ...say, description: '* WHAT...Seas 3 to 5 ft.' }, NOW, TZ)).toBe('Gale Watch, Wed 7 PM to Thu 1 PM')
    expect(marineAlertLine({ ...say, onset: null, ends: null, description: '' }, NOW, TZ)).toBe('Gale Watch, in force')
  })

  it('the function merges the zones, nearest first, each once, and sends weather.gov the house identity only', async () => {
    const seen: { url: string; ua: string | null }[] = []
    vi.stubGlobal('fetch', (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      seen.push({ url, ua: new Headers(init?.headers).get('user-agent') })
      const z = LIVE_ZONES[new URL(url).searchParams.get('point') ?? '']
      return Response.json({ features: z === undefined ? [] : [{ properties: { id: z, name: 'x' } }] })
    }) as typeof fetch)
    try {
      const r = await POST(new Request('http://localhost/api/noaa', { method: 'POST', body: JSON.stringify({ ask: 'zones-marine-near', at: '36.93,-75.99' }) }))
      const j = (await r.json()) as { features: { properties: { id: string } }[] }
      expect(j.features.map((f) => f.properties.id)).toEqual(['ANZ656', 'ANZ634', 'ANZ632', 'ANZ654', 'ANZ686', 'ANZ633', 'ANZ639'])
      expect(seen).toHaveLength(17)
      expect(new Set(seen.map((s) => s.ua))).toEqual(new Set(['ScoutNGo (+https://github.com/Jwillyah/scoutngo)']))
      const fine = await POST(new Request('http://localhost/api/noaa', { method: 'POST', body: JSON.stringify({ ask: 'zones-marine-near', at: '36.9213,-75.9987' }) }))
      expect(fine.status).toBe(400)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('looks at the spot’s own cell first, then 20 and 40 km out, every cell once', () => {
    const cells = marineZoneCells({ lat: 36.93, lon: -75.99 }).map((c) => `${c.lat.toFixed(2)},${c.lon.toFixed(2)}`)
    expect(cells[0]).toBe('36.93,-75.99')
    expect(new Set(cells).size).toBe(cells.length)
    expect(cells).toEqual(expect.arrayContaining(Object.keys(LIVE_ZONES)))
    /* The function's own copy (an Edge Function imports nothing from the repo) asks the same cells, here and along the coast. */
    for (const [la, lo] of [[36.93, -75.99], [35.25, -75.53], [27.95, -82.47], [47.61, -122.33], [21.31, -157.85]]) expect(nearCells(la, lo), `${la},${lo}`).toEqual(marineZoneCells({ lat: la, lon: lo }).map((c) => `${c.lat.toFixed(2)},${c.lon.toFixed(2)}`))
  })
})
