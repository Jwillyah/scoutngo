/*
 * THE LOCATION GATE AND WHAT LEAVES THE PHONE (SIMPLE-8d-1d, Section 5;
 * docs/design/privacy-location.md, docs/privacy/requests.md).
 *
 *   1. The gate's arithmetic: the 0.02° cell centre, the 0.05° edge grid.
 *   2. Real requests, built by the app's own code from a precise pin
 *      (36.841234, -75.981234), each through requestProblem: no coordinate
 *      with more than 2 decimals, no weather, ocean, geocode or FAA host
 *      without this app's function, unless SERVICES marks it NOT YET.
 *   3. NOT YET can only shrink: a new direct host, or a new reason, fails.
 *   4. SERVICES names every host src/lib/hosts.ts lists (the privacy page).
 *   5. The source: no file but the gate formats a coordinate into a URL,
 *      except the files below, each with why; that list can only shrink too.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cellCentre, fineCoordinates, requestProblem, SERVICES, serviceOf, snapEdge, urlCoord, urlPoint, whatLeavesLines } from '../src/core/locationGate.ts'
import { HOSTS } from '../src/lib/hosts.ts'
import { edgeUrl } from '../src/lib/weatherStore.ts'
import { handoffMarineUrl, marineUrl } from '../src/lib/tideSheetData.ts'
import { handoffCandidates } from '../src/core/surfHandoff.ts'
import { fetchNwsHourly } from '../src/lib/nwsHourly.ts'
import { fetchAlerts, strikeUrl } from '../src/lib/stormData.ts'
import { fetchCoast, marineAlertsFor } from '../src/lib/coastData.ts'
import { fetchAfd, fetchAir } from '../src/lib/vividData.ts'
import { aerosolUrl, fetchStationSkies, firePathsUrl } from '../src/lib/skyFireData.ts'
import { reverseUrl, photonUrl } from '../src/lib/search.ts'
import { geocodeBody } from '../src/lib/geoProxy.ts'
import { feedPath } from '../src/core/calendarFeed.ts'

/* Rounding to 2 decimals gives 36.84, -75.98; the cell centre is 36.85, -75.99: the old code fails the weather.gov check. */
const PIN = { lat: 36.841234, lon: -75.981234 }
const NOW = new Date('2026-12-20T15:00:00Z')
const SITE = 'https://scoutngo.app'

describe('the gate', () => {
  it('a direct request carries the 0.02° cell centre, never the pin', () => {
    expect(cellCentre(36.845678)).toBe(36.85)
    expect(cellCentre(36.8401)).toBe(36.85)
    expect(cellCentre(36.8399)).toBe(36.83)
    expect(cellCentre(-75.971234)).toBe(-75.97)
    expect(cellCentre(-75.98)).toBe(-75.97)
    expect(urlPoint(PIN)).toBe('36.85,-75.99')
    expect(urlPoint({ lat: 36.845678, lon: -75.971234 })).toBe('36.85,-75.97')
    /* Every pin in a cell sends the identical text. */
    for (let i = 0; i < 20; i += 1) expect(urlCoord(36.84 + i * 0.000999)).toBe('36.85')
  })
  it('the forecast function gets the 0.05° grid', () => {
    expect(snapEdge(36.845678)).toBe('36.85')
    expect(snapEdge(36.82)).toBe('36.80')
    expect(snapEdge(-75.971234)).toBe('-75.95')
  })
  it('finds a fine coordinate in a URL or a body, and nothing else', () => {
    expect(fineCoordinates('https://x/points/36.845,-75.97')).toEqual(['36.845'])
    expect(fineCoordinates('lat%3D36.8457')).toEqual(['36.8457'])
    expect(fineCoordinates('https://x/a?v=1.0.0&t=2026-12-20T15&lat=36.85')).toEqual([])
  })
})

describe('every request the app builds from a precise pin', () => {
  const asked: { url: string; body: string; from: string }[] = []
  const recorder = (from: string): typeof fetch =>
    (async (input: RequestInfo | URL, init?: RequestInit) => {
      asked.push({ url: String(input), body: typeof init?.body === 'string' ? init.body : '', from })
      return new Response('{}', { status: 503 })
    }) as typeof fetch

  it('collects them', async () => {
    const om = (u: string, from: string) => asked.push({ url: edgeUrl(u, NOW, '/api/forecast'), body: '', from })
    om(marineUrl(PIN), 'marine')
    om(handoffMarineUrl(handoffCandidates(PIN, 100)), 'waves (handoff cells)')
    om(aerosolUrl(PIN, NOW), 'aerosol')
    om(firePathsUrl(PIN, 240, '2026-12-20'), 'sky color path')
    await fetchNwsHourly(PIN, recorder('nws hourly'))
    await fetchAlerts(PIN, recorder('nws alerts'))
    await fetchCoast(PIN, recorder('nws coast'), 'America/New_York')
    await marineAlertsFor(PIN, recorder('nws marine alerts'), NOW.getTime())
    await fetchAfd(PIN, recorder('nws afd'))
    await fetchAir(PIN, NOW, recorder('air quality (direct ask)'))
    await fetchStationSkies(PIN, recorder('nws stations'), 2, NOW)
    asked.push({ url: strikeUrl(PIN, NOW), body: '', from: 'lightning' })
    for (const up of [reverseUrl(PIN), photonUrl('beach', { centre: PIN, radiusKm: 30 } as never)]) {
      asked.push({ url: '/api/geocode', body: JSON.stringify(geocodeBody(up)), from: 'geocode' })
    }
    asked.push({ url: feedPath(PIN.lat, PIN.lon), body: '', from: 'calendar' })
    expect(asked.length).toBeGreaterThan(12)
    expect(asked.filter((a) => a.url.includes('api.weather.gov')).length).toBeGreaterThan(3)
  })

  it('none carries more than 2 decimals or skips the function, outside NOT YET', () => {
    const problems = asked.map((a) => ({ from: a.from, problem: requestProblem(a.url, a.body, SITE) })).filter((p) => p.problem !== null)
    expect(problems).toEqual([])
  })

  it('weather.gov gets the cell centre, never the pin', () => {
    const nws = asked.filter((a) => a.url.includes('api.weather.gov') && /\d+\.\d+,-?\d+\.\d+/.test(a.url))
    expect(nws.length).toBeGreaterThan(0)
    for (const a of nws) {
      expect(a.url).not.toContain('36.84,')
      expect(a.url).not.toContain('-75.98')
      for (const v of a.url.match(/-?\d+\.\d{2}(?=[,&]|$)/g) ?? []) expect(cellCentre(Number(v)).toFixed(2), a.url).toBe(v)
    }
  })

  it('Open-Meteo leaves through the function, on the 0.05° grid', () => {
    const om = asked.filter((a) => a.url.startsWith('/api/forecast'))
    expect(om.length).toBeGreaterThan(3)
    for (const a of om) {
      const u = new URL(a.url, SITE)
      for (const v of `${u.searchParams.get('latitude')},${u.searchParams.get('longitude')}`.split(',')) expect(snapEdge(Number(v)), a.from).toBe(v)
    }
    /* The direct ask (a dev server has no function) is still a gated host asked without it: requestProblem says so. */
    expect(serviceOf(marineUrl(PIN), SITE)?.id).toBe('forecast-direct')
  })
})

describe('NOT YET can only shrink', () => {
  /* The services still asked directly although the design wants them through the function, or carrying more than 2 decimals. Remove one when it is done; never add one. */
  const NOT_YET = ['forecast-direct', 'nws', 'storm-maps', 'tides', 'gauges', 'airspace', 'ground-photo', 'street-view', 'map-data']
  it('no new direct host', () => {
    const now = SERVICES.filter((s) => s.notYet !== undefined).map((s) => s.id)
    for (const id of now) expect(NOT_YET, `${id} is new to NOT YET`).toContain(id)
  })
  it('each with its reason, and every gated host asked directly is in it', () => {
    for (const s of SERVICES) {
      if (s.notYet !== undefined) expect(s.notYet.length, s.id).toBeGreaterThan(30)
      if (['weather', 'ocean', 'geocode', 'faa'].includes(s.kind) && !s.viaFunction) expect(s.notYet, s.id).toBeDefined()
      if (s.decimals > 2 && s.tiles !== true) expect(s.notYet, s.id).toBeDefined()
    }
  })
  it('map tiles are exempt only when marked', () => {
    expect(requestProblem('https://tiles.openfreemap.org/planet/12/1170/1580.pbf', '', SITE)).toBeNull()
    expect(serviceOf('https://tiles.openfreemap.org/x', SITE)?.tiles).toBe(true)
    expect(requestProblem('https://example.org/forecast?lat=36.8457', '', SITE)).toMatch(/no service/)
  })
})

describe('the list the About page prints', () => {
  it('names every host the privacy page lists', () => {
    const named = new Set(SERVICES.flatMap((s) => s.hosts))
    /* Photon and Nominatim are asked by this app's function, never by the phone: the search row names the function. */
    const missing = HOSTS.filter((h) => !/asked by this app/.test(h.who)).map((h) => h.host).filter((h) => !named.has(h))
    expect(missing).toEqual([])
  })
  it('About prints them, from SERVICES', () => {
    const about = readFileSync('src/components/AboutSheet.tsx', 'utf8')
    expect(about).toContain('What leaves your phone')
    expect(about).toMatch(/SERVICES\.map\(\(s\) => \(/)
  })
  it('one plain line per service', () => {
    const lines = whatLeavesLines()
    expect(lines.length).toBe(SERVICES.length)
    for (const l of lines) {
      expect(l.length).toBeLessThan(160)
      expect(l).toMatch(/\.$/)
      /* The app never says an area is clear of hazards; this list never says "safe" or "nothing" about a place. */
      expect(l).not.toMatch(/\bsafe\b|\bclear\b/i)
    }
  })
})

describe('no file but the gate formats a coordinate into a URL', () => {
  /*
   * Each with why it is not yet on the gate. Remove a file when it is; a new
   * file here fails. The Open-Meteo builders round to 2 decimals and their
   * requests leave only through weatherStore's edgeUrl, which re-snaps every
   * latitude and longitude to the gate's 0.05° grid (tested above).
   */
  const NOT_YET_FILES: Record<string, string> = {
    'src/lib/bestSkyData.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/blendData.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/forecast.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/skyFireData.ts': 'Open-Meteo, re-snapped by edgeUrl (its weather.gov points are on the gate)',
    'src/lib/skyObsData.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/specialLightData.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/stormRiskData.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/tideSheetData.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/useWindViewport.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/waveModels.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/windModelsData.ts': 'Open-Meteo, re-snapped by edgeUrl',
    'src/lib/search.ts': 'the geocode function, 2 decimals (reverse naming and the search bias)',
    'src/lib/spotSearchData.ts': 'the geocode function, 2 decimals (the search bias)',
    'src/lib/mapboxSearch.ts': 'the search function, 2 decimals (the search bias)',
    'src/core/calendarFeed.ts': 'the calendar function, 2 decimals: a subscribed feed URL must not change under the subscriber',
    'src/lib/groundView.ts': 'Street View, 6 decimals in the body (NOT YET: street-view)',
    'src/lib/stormData.ts': 'the lightning map box, 1 decimal (NOT YET: storm-maps; its alerts point is on the gate)',
    'src/lib/thumb.ts': 'the Esri ground picture box, 5 decimals (NOT YET: ground-photo)',
  }
  const CONTEXT = /(?:latitude|longitude)\s*:|set\('(?:lat|lon|latitude|longitude)'|\b(?:lat|lon)\s*:\s*Number\(|\/points\/\$\{|point=\$\{|params\.(?:lat|lon)\s*=|[?&](?:lat|lon)=\$\{|\bbbox\s*:/
  const FORMAT = /toFixed\(|\br2\(|roundCoord\(/
  /* Storage, not requests: a kept venue's own coordinate (App.tsx, venue.ts), and a fetcher's argument (WindLayerV3, useLayerHours), whose URL is built in a file above. */
  const NOT_A_URL = new Set(['src/App.tsx', 'src/lib/venue.ts', 'src/components/WindLayerV3.tsx', 'src/lib/useLayerHours.ts'])

  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f)
      if (statSync(p).isDirectory()) return files(p)
      return /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : []
    })

  it('finds only the gate and the files listed', () => {
    const found = new Set<string>()
    for (const f of [...files('src'), ...files('api')]) {
      if (f === join('src', 'core', 'locationGate.ts') || NOT_A_URL.has(f)) continue
      for (const line of readFileSync(f, 'utf8').split('\n')) {
        if (CONTEXT.test(line) && FORMAT.test(line) && !/urlCoord|urlPoint|snapEdge/.test(line)) found.add(f)
      }
    }
    expect([...found].sort()).toEqual(Object.keys(NOT_YET_FILES).sort())
  })
})
