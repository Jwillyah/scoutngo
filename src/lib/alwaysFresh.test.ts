import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TileHome } from '../components/TileHome.tsx'
import { venueToday } from '../core/eventDay.ts'
import { freshKey, freshnessOf, freshTrack, REFRESH_EVERY_MS, resetFreshness, tileSays } from './freshness.ts'
import { clearHomeSnapshots } from './homeSnapshot.ts'
import { BRIEF_WIND_NAMES, MARINE_NAMES } from './tideSheetData.ts'
import { briefInputsHeld, briefKey, clearBriefInputs, watchBriefFire, watchBriefSat, watchBriefSea, watchBriefStations, watchBriefTides } from './useBriefing.ts'
import { watchSkyObs } from './useSkyObs.ts'
import { watchStationObs } from './useStationObs.ts'
import { clearSurfSeas, surfSeaKey, watchSurfSea } from './useSurfSea.ts'
/* The station lists the stores import when first asked: loaded here, so a fake clock is not waiting on a file read. */
import '../data/asosStations.ts'
import '../data/coopsMet.ts'

/*
 * BATCH SIMPLE-4, SECTION 1.1: EVERY STORE THE HOME TILES READ REFRESHES.
 *
 * 30 Nov 3:45 PM: Sky and Surf sat at "2 h ago" (those stores asked once per
 * spot, day and weather epoch, since 38491e2); 29 Nov 5:25 PM every tile said
 * "6 h ago". Here each store is opened as the home opens it, the clock runs
 * 10 minutes with the app in front, then the app goes to the background for
 * 2 hours (document hidden, timers running) and comes back
 * (visibilitychange, pageshow). Every store must ask on open, at 10 min, and
 * on return; and what comes back on return must be new from the network, not
 * the answer of 2 hours before. Every request is answered here; nothing
 * reaches a live host.
 */
const H = 3_600_000
/* Sunday 30 Nov 2026, 1:30 PM in Virginia Beach: inside the hours before sunset when every sky store is asked. */
const T0 = Date.UTC(2026, 10, 30, 18, 30)
const TZ = 'America/New_York'
/* Sandbridge (src/data/surfSpots.ts): its facing is known, so no map tiles are asked for it. */
const AT = { lat: 36.722, lon: -75.927 }
const SUNSET = Date.UTC(2026, 10, 30, 21, 48)

type Kind = 'forecast' | 'marine' | 'fire' | 'open-meteo' | 'noaa' | 'nws' | 'other'
const sent: Record<Kind, number> = { forecast: 0, marine: 0, fire: 0, 'open-meteo': 0, noaa: 0, nws: 0, other: 0 }
const failing = new Set<Kind>()

function kindOf(href: string): Kind {
  const u = new URL(href, 'http://127.0.0.1/')
  if (u.host === 'marine-api.open-meteo.com') return 'marine'
  if (u.host === 'api.open-meteo.com' && u.searchParams.has('minutely_15')) return 'forecast'
  if (u.host === 'api.open-meteo.com' && (u.searchParams.get('latitude') ?? '').includes(',')) return 'fire'
  if (u.host.endsWith('open-meteo.com')) return 'open-meteo'
  if (u.host.endsWith('noaa.gov')) return 'noaa'
  /* SIMPLE-8d-1e: weather.gov for a place goes through this app's NOAA function. */
  if (u.host === 'api.weather.gov' || u.pathname === '/api/noaa') return 'nws'
  return 'other'
}

const hours = Array.from({ length: 72 }, (_, i) => new Date(T0 - 6 * H + i * H).toISOString().slice(0, 13) + ':00')
const series = (names: readonly string[], v: (n: string) => number) => Object.fromEntries([['time', hours], ...names.map((n) => [n, hours.map(() => v(n))])])
function answer(href: string): Response {
  const k = kindOf(href)
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } })
  if (k === 'forecast') return json({ hourly: series(BRIEF_WIND_NAMES, (n) => (n.includes('direction') ? 200 : n === 'temperature_2m' ? 11 : n === 'weather_code' ? 2 : n === 'visibility' ? 20000 : 5)), minutely_15: { time: [hours[6]], precipitation: [0] } })
  if (k === 'marine') return json({ hourly: series(MARINE_NAMES, (n) => (n.includes('direction') ? 90 : n.includes('period') ? 9 : 1)) })
  if (k === 'fire') {
    const n = (new URL(href).searchParams.get('latitude') ?? '').split(',').length
    return json(Array.from({ length: n }, () => ({ hourly: series(['cloud_cover_low_gfs_seamless', 'cloud_cover_mid_gfs_seamless', 'cloud_cover_high_gfs_seamless'], () => 20) })))
  }
  if (k === 'noaa') return json({ predictions: [{ t: '2026-11-30 22:10', v: '3.1', type: 'H' }, { t: '2026-12-01 04:20', v: '0.2', type: 'L' }] })
  return new Response('', { status: 404 })
}

function network() {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const k = kindOf(href)
    sent[k] += 1
    if (failing.has(k)) throw new TypeError('Failed to fetch')
    return answer(href)
  })
}

function page() {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as 'visible' | 'hidden' })
  const win = new EventTarget()
  vi.stubGlobal('document', doc)
  vi.stubGlobal('window', win)
  return {
    hide: () => {
      doc.visibilityState = 'hidden'
      doc.dispatchEvent(new Event('visibilitychange'))
      win.dispatchEvent(new Event('pagehide'))
    },
    back: () => {
      doc.visibilityState = 'visible'
      doc.dispatchEvent(new Event('visibilitychange'))
      win.dispatchEvent(new Event('pageshow'))
    },
  }
}

const total = (kinds: readonly Kind[]) => kinds.reduce((n, k) => n + sent[k], 0)
const settle = () => vi.advanceTimersByTimeAsync(2_000)

const bkey = briefKey(AT, venueToday(new Date(T0), TZ))
const STORES: { name: string; tiles: string; key: string; net: Kind[]; open: () => () => void }[] = [
  { name: 'the forecast and the sea (useBriefing)', tiles: 'Weather, Wind, Drone, Fish', key: freshKey('brief-sea', bkey), net: ['forecast', 'marine'], open: () => watchBriefSea(bkey, AT) },
  { name: 'the sky forecast (useBriefing)', tiles: 'Sky', key: freshKey('brief-fire', bkey), net: ['fire'], open: () => watchBriefFire(bkey, AT, venueToday(new Date(T0), TZ), TZ) },
  { name: 'the stations before the event (useBriefing)', tiles: 'Sky', key: freshKey('brief-stations', `${bkey}@${SUNSET}`), net: ['nws'], open: () => watchBriefStations(bkey, AT, SUNSET) },
  { name: 'the satellite before the event (useBriefing)', tiles: 'Sky', key: freshKey('brief-sat', `${bkey}@${SUNSET}`), net: ['other'], open: () => watchBriefSat(bkey, AT, SUNSET) },
  { name: 'the observations before the event (useSkyObs)', tiles: 'Sky', key: freshKey('sky-obs', `36.72,-75.93@${SUNSET}|`), net: ['open-meteo', 'other', 'nws'], open: () => watchSkyObs(`36.72,-75.93@${SUNSET}|`, AT, new Date(SUNSET), null) },
  { name: 'the tide table (useBriefing)', tiles: 'Tide, Fish', key: freshKey('brief-tides', `${bkey}@8639208`), net: ['noaa'], open: () => watchBriefTides(bkey, '8639208', new Date(T0 - 14 * H)) },
  { name: 'the surf beach’s sea (useSurfSea)', tiles: 'Surf', key: freshKey('surf-sea', surfSeaKey(AT)), net: ['forecast', 'marine'], open: () => watchSurfSea(surfSeaKey(AT), AT) },
  { name: 'the station now (useStationObs)', tiles: 'Wind, Surf', key: freshKey('station-obs', '36.72,-75.93'), net: ['nws', 'noaa', 'other'], open: () => watchStationObs(AT) },
]

describe('every tile store refreshes (Batch SIMPLE-4, Section 1.1)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 })
    for (const k of Object.keys(sent) as Kind[]) sent[k] = 0
    failing.clear()
    resetFreshness()
    clearBriefInputs(true)
    clearSurfSeas()
    clearHomeSnapshots()
    const store: Record<string, string> = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
    network()
  })
  afterEach(() => {
    resetFreshness()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  for (const s of STORES) {
    it(`${s.name} [${s.tiles}]: asked on open, every 10 min while open, and on return after 2 h in the background, from the network`, async () => {
      const p = page()
      const stop = s.open()
      await settle()
      const opened = freshTrack(s.key)
      expect(opened?.askedAt, 'asked on open').toBe(T0)
      const first = total(s.net)
      expect(first, 'the open reached the network').toBeGreaterThan(0)

      await vi.advanceTimersByTimeAsync(REFRESH_EVERY_MS)
      expect(freshTrack(s.key)?.askedAt, 'asked again at 10 min').toBe(T0 + REFRESH_EVERY_MS)

      p.hide()
      const hiddenAt = Date.now()
      const before = total(s.net)
      await vi.advanceTimersByTimeAsync(2 * H)
      expect(freshTrack(s.key)?.askedAt, 'nothing asked while in the background').toBeLessThanOrEqual(hiddenAt)

      p.back()
      await settle()
      const back = freshTrack(s.key)
      expect(back?.askedAt, 'asked on return').toBe(hiddenAt + 2 * H)
      expect(total(s.net), 'the return reached the network, not the 2-hour-old answer').toBeGreaterThan(before)
      expect(back?.failed ?? null).toBeNull()
      expect(freshnessOf([s.key], Date.now() + 5).state, 'fresh after the return').toBe('fresh')
      stop()
    })
  }

  it('a failed refresh keeps what was had; the tiles keep their values and numbers and say nothing; ONE line at the top says "Couldn\'t refresh · showing <time> · Retry" (Batch SIMPLE-5, Section 0.8)', async () => {
    const p = page()
    const stopSea = watchBriefSea(bkey, AT)
    await settle()
    expect(briefInputsHeld(bkey)?.sea?.wind).not.toBeNull()
    p.hide()
    await vi.advanceTimersByTimeAsync(2 * H - 1)
    failing.add('forecast')
    failing.add('marine')
    p.back()
    await settle()
    /* Retrying (1 s, 3 s, 9 s): refreshing, not failed. */
    expect(freshnessOf([freshKey('brief-sea', bkey)], Date.now()).state).toBe('loading')
    await vi.advanceTimersByTimeAsync(15_000)
    const f = freshnessOf([freshKey('brief-sea', bkey)], Date.now())
    expect(f).toEqual({ state: 'failed', dataAt: T0, reason: 'Could not reach the weather service.' })
    /* What was had stays: never an empty answer over a good one. */
    expect(briefInputsHeld(bkey)?.sea?.wind).not.toBeNull()
    expect(tileSays({ fresh: f, hasValue: true })).toBeNull()

    /* The home as drawn, from these stores. */
    const html = renderToStaticMarkup(
      createElement(TileHome, { venue: AT, placeName: 'Sandbridge', timeZone: TZ, units: { wind: 'kt', distance: 'ft', clock: 12, temperature: 'F' }, drone: null, now: new Date(), persona: 'drone', onClose: () => {}, onOpenMap: () => {}, onMenu: () => {}, onPersona: () => {}, onOpen: () => {} }),
    )
    const tile = (k: string) => {
      const i = html.indexOf(`data-tile="${k}"`)
      return html.slice(i, html.indexOf('data-tile=', i + 12))
    }
    const wind = tile('wind')
    expect(wind).not.toContain('data-says')
    expect(wind).not.toMatch(/couldn|Retry|ago/)
    expect(wind).toMatch(/class="htile__value"><span data-shared="wind"[^>]*>[^<]+</)
    /* A3: the numbers under the wind arrows are drawn. */
    expect(wind).toMatch(/class="hpic__arrowkt num">\d+</)
    expect(html.match(/couldn&#x27;t refresh/gi)?.length ?? 0, 'once, at the top').toBe(1)
    expect(html).toMatch(/data-refresh-line="failed"[^>]*><span class="homep__statuswords">Couldn&#x27;t refresh · showing 1:30 PM<\/span> · <button[^>]*>Retry<\/button>/)
    stopSea()
  })

  it("a store that never answers says Didn't load, with the reason, once its retries are spent (Section 1.2)", async () => {
    page()
    failing.add('noaa')
    const stop = watchBriefTides(bkey, '8639208', new Date(T0 - 14 * H))
    await settle()
    await vi.advanceTimersByTimeAsync(15_000)
    const f = freshnessOf([freshKey('brief-tides', `${bkey}@8639208`)], Date.now())
    expect(f.state).toBe('failed')
    expect(tileSays({ fresh: f, hasValue: false })).toEqual({ kind: 'missing', reason: "The tide table didn't load." })
    /* The answer is "none came", so the tile is not a skeleton for ever. */
    expect(briefInputsHeld(bkey)?.tides).toEqual([])
    stop()
  })
})
