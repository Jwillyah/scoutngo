/*
 * WHAT THE OUTSIDE WORLD SAYS DURING THE GATE: A FIXED ANSWER FOR EVERY HOST.
 *
 * WHY. The gate took about half an hour and used live services: the 3D
 * network audit waited on real imagery and timed out five times in Batch C,
 * and the audits used up Open-Meteo's daily allowance for the home IP, which
 * then starved the phone on the same Wi-Fi (30 Oct). A check that depends on
 * somebody else's server is measuring that server.
 *
 * So every request the app makes to another host is answered here, from the
 * repo: weather, sea and air from scripts/openMeteoFake.mjs, tides from a
 * generated curve, NWS and METAR and the buoy from saved text, imagery and
 * elevation drawn in code, and the map's vector tiles from a small recorded
 * set (scripts/gate/tiles/, scripts/gate/record-tiles.mjs). A tile that
 * was not recorded is an empty tile, the same every run.
 *
 * `answer(url)` resolves to { status, type, body, fixture } and never touches the
 * network. `fixture` names which fixture answered, for the ledger; 'none'
 * means no fixture covers that host and the request got a 404.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fakeAnswer } from '../openMeteoFake.mjs'
import { encodePng } from '../../src/lib/png.ts'
import { encodeTestTile } from '../../src/lib/mvtTestTile.ts'

const ROOT = new URL('../..', import.meta.url).pathname
export const TILE_DIR = join(ROOT, 'scripts/gate/tiles')

/** The day the fixtures pretend it is, when a request names no date. */
export const FIXTURE_NOW = new Date('2026-10-30T11:30:00Z')

/**
 * A PAGE CLOCK ON THE FIXTURES' OWN DAY (SIMPLE-8d-2e, 1): FIXTURE_NOW's date
 * at `hhmm` UTC. The Open-Meteo stand-in answers from FIXTURE_NOW, so a page
 * clock on another day reads a forecast that starts and ends on the wrong
 * days (SIMPLE-8d-2c, 3: the weather map's "No wind here"). An audit that
 * needs a morning or an evening takes it here, on the fixtures' day, never a
 * date of its own (tests/gateClock.test.ts). 04:00 UTC and later: the same
 * date at the coast (EDT on 30 Oct).
 */
export function fixtureClock(hhmm) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm) || hhmm < '04:00') throw new Error(`fixtureClock: ${hhmm} is not a UTC time from 04:00 on the fixtures' day`)
  return new Date(`${FIXTURE_NOW.toISOString().slice(0, 10)}T${hhmm}:00Z`)
}

/*
 * Imagery: a fixed speckle of green-greys, the same on every tile, so nothing
 * in a screenshot can be mistaken for a real place and there is still detail
 * for a check that measures what a layer hides (the buildings audit).
 */
const IMAGERY = await (async () => {
  const size = 256
  const data = new Uint8ClampedArray(size * size * 4)
  let seed = 7
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  /* 8 px cells, so the detail survives the map's resampling at any zoom. */
  const cells = Array.from({ length: (size / 8) ** 2 }, () => 50 + Math.floor(rand() * 110))
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const v = cells[(y >> 3) * (size / 8) + (x >> 3)]
      data.set([v - 10, v + 20, v, 255], (y * size + x) * 4)
    }
  }
  return Buffer.from(await encodePng({ width: size, height: size, data }))
})()
const OVERLAY = Buffer.from(await encodePng({ width: 256, height: 256, data: new Uint8ClampedArray(256 * 256 * 4) }))
/* SIMPLE-8d-2c, 5.3: a GMGSI tile and the hours its capabilities publish. */
const GMGSI_TILE = Buffer.from(await encodePng({ width: 256, height: 256, data: new Uint8ClampedArray(256 * 256 * 4).map((_, k) => (k % 4 === 3 ? 128 : 200)) }))
const GMGSI_HOURS = Array.from({ length: (Date.parse('2027-02-01T00:00:00Z') - Date.parse('2026-10-01T00:00:00Z')) / 3_600_000 }, (_, i) => new Date(Date.parse('2026-10-01T00:00:00Z') + i * 3_600_000).toISOString())
const GMGSI_CAPS = `<?xml version="1.0"?><WMS_Capabilities><Capability><Layer><Layer queryable="1" opaque="0"><Name>global_longwave_imagery_mosaic</Name><Dimension name="time" units="ISO8601" nearestValue="1">${GMGSI_HOURS.join(',')}</Dimension></Layer></Layer></Capability></WMS_Capabilities>`

/*
 * RAIN THAT MOVES (Batch SIMPLE-4, Section 2.2). Every LibreWXR frame is a
 * shower on every tile, in the service's scheme 0 (grey = dBZ + 32): a disc,
 * 40 dBZ at its core falling to 25 at its rim, whose place along the tile
 * depends on the frame's time, RAIN_STEP_PX further each 10 minutes. So two
 * frames are two different pictures, and the map layers audit can see Play
 * change the map; with one clear tile for every frame it could not
 * (docs/failure-modes.md, C).
 */
export const RAIN_STEP_PX = 16
const RAIN_TILES = new Map()
export function rainFixtureCentre(time) {
  return { x: 64 + (Math.floor(time / 600) % 8) * RAIN_STEP_PX, y: 128 }
}
async function rainTile(time) {
  const key = Math.floor(time / 600) % 8
  if (!RAIN_TILES.has(key)) {
    const size = 256
    const data = new Uint8ClampedArray(size * size * 4)
    const c = rainFixtureCentre(time)
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const r = Math.hypot(x - c.x, y - c.y)
        if (r > 40) continue
        const v = Math.round(40 - (r / 40) * 15) + 32
        data.set([v, v, v, 255], (y * size + x) * 4)
      }
    }
    RAIN_TILES.set(key, Buffer.from(await encodePng({ width: size, height: size, data })))
  }
  return RAIN_TILES.get(key)
}

/*
 * ELEVATION, DRAWN. Terrarium encodes metres as R*256 + G + B/256 - 32768.
 * Zero at the sea, rising inland: a smooth swell of ground west of 78.0° W
 * reaching 120 m by 78.5° W, with a 60 m hill pattern on it, so a terrain
 * check at a coastal venue finds the ground flat and one inland (Big Meadows,
 * 78.4° W) finds relief. Virginia Beach and Wrightsville stay at a metre.
 */
export function fixtureElevation(lat, lon) {
  /* West of 78° W only: Wrightsville Beach (77.8° W) is a beach, not hills (Batch D: its sea stood 120 m up). */
  const inland = Math.max(0, Math.min(1, (-78.0 - lon) / 0.5))
  const hills = 60 * inland * (0.5 + 0.5 * Math.sin(lat * 400) * Math.cos(lon * 400))
  return 1 + 120 * inland + hills
}
const terrainCache = new Map()
async function terrainTile(z, x, y) {
  const key = `${z}/${x}/${y}`
  if (terrainCache.has(key)) return terrainCache.get(key)
  const size = 256
  const data = new Uint8ClampedArray(size * size * 4)
  const n = 2 ** z
  for (let py = 0; py < size; py += 1) {
    const ty = (y + (py + 0.5) / size) / n
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * ty))) * 180) / Math.PI
    for (let px = 0; px < size; px += 1) {
      const lon = ((x + (px + 0.5) / size) / n) * 360 - 180
      const v = fixtureElevation(lat, lon) + 32768
      const r = Math.floor(v / 256)
      const g = Math.floor(v - r * 256)
      const b = Math.round((v - r * 256 - g) * 256) & 255
      data.set([r, g, b, 255], (py * size + px) * 4)
    }
  }
  const png = Buffer.from(await encodePng({ width: size, height: size, data }))
  if (terrainCache.size > 400) terrainCache.clear()
  terrainCache.set(key, png)
  return png
}

const EMPTY_TILE = Buffer.from(encodeTestTile({}))

function vectorTile(z, x, y) {
  const file = join(TILE_DIR, 'openfreemap', String(z), String(x), `${y}.pbf`)
  if (existsSync(file)) return { body: readFileSync(file), fixture: 'recorded vector tile' }
  return { body: EMPTY_TILE, fixture: 'empty vector tile (not recorded)' }
}

/* ------------------------------------------------------------------- tides */
const ymd = (s) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))
function noaa(u) {
  if (u.pathname.includes('/mdapi/')) {
    if (/datums/.test(u.pathname)) return { datums: [{ name: 'MHHW', value: 3.4 }, { name: 'MHW', value: 3.2 }, { name: 'MSL', value: 1.8 }, { name: 'MLW', value: 0.4 }, { name: 'MLLW', value: 0 }, { name: 'NAVD88', value: 1.9 }], units: 'feet' }
    return {
      stations: [
        { id: '8638863', name: 'Chesapeake Bay Bridge Tunnel (fixture)', lat: 36.9667, lng: -76.1133, state: 'VA', type: 'R' },
        /* POLISH-3b, 4: the Virginia Beach open-coast station (Duck's family), which the Surf page and a Surf home's Tide tile read and nothing else (src/core/tideWater.ts openCoastOrder). */
        { id: '8639168', name: 'Virginia Beach (fixture)', lat: 36.8433, lng: -75.9717, state: 'VA', type: 'S', reference_id: '8651370' },
        { id: '8658163', name: 'Wrightsville Beach (fixture)', lat: 34.2133, lng: -77.7867, state: 'NC', type: 'R' },
        { id: '8571421', name: 'Bishops Head (fixture)', lat: 38.22, lng: -76.0383, state: 'MD', type: 'R' },
      ],
    }
  }
  /* Batch TRUTH, Section 3: a coastal station's latest wind (src/lib/nearWind.ts), 8 kt SW at the fixture's now. */
  if (u.searchParams.get('product') === 'wind') {
    const t = new Date(FIXTURE_NOW.getTime() - 6 * 60_000).toISOString().slice(0, 16).replace('T', ' ')
    return { metadata: { id: u.searchParams.get('station') ?? '', name: 'fixture', lat: '0', lon: '0' }, data: [{ t, s: '8.00', d: '225.0', dr: 'SW', g: '11.00', f: '0,0' }] }
  }
  /* Batch FIX, Section 4: a station's latest water temperature, 14.5 °C at the fixture's now. */
  if (u.searchParams.get('product') === 'water_temperature') {
    const t = new Date(FIXTURE_NOW.getTime() - 6 * 60_000).toISOString().slice(0, 16).replace('T', ' ')
    return { metadata: { id: u.searchParams.get('station') ?? '', name: 'fixture', lat: '0', lon: '0' }, data: [{ t, v: '14.5', f: '0,0,0' }] }
  }
  /* Batch SIMPLE-4, Section 4.1: the tide station's latest measured level (storm mode, src/lib/waterLevel.ts): the fixture's own predicted curve plus 2 ft, at the fixture's now. */
  if (u.searchParams.get('product') === 'water_level') {
    const at = Math.floor((FIXTURE_NOW.getTime() - 6 * 60_000) / 360_000) * 360_000
    const t = new Date(at).toISOString().slice(0, 16).replace('T', ' ')
    const predicted = 1.8 + 1.6 * Math.cos((2 * Math.PI * (at - Date.UTC(2026, 9, 30, 3))) / (12.42 * 3_600_000))
    return { metadata: { id: u.searchParams.get('station') ?? '', name: 'fixture', lat: '0', lon: '0' }, data: [{ t, v: (predicted + 2).toFixed(3), s: '0.030', f: '0,0,0,0', q: 'p' }] }
  }
  const begin = u.searchParams.get('begin_date')
  const end = u.searchParams.get('end_date')
  const t0 = begin ? ymd(begin) : Date.parse(FIXTURE_NOW.toISOString().slice(0, 10))
  const t1 = (end ? ymd(end) : t0) + 86_400_000
  const fmt = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ')
  const period = 12.42 * 3_600_000
  const level = (t) => 1.8 + 1.6 * Math.cos((2 * Math.PI * (t - Date.UTC(2026, 9, 30, 3))) / period)
  if (u.searchParams.get('interval') === 'hilo') {
    const out = []
    const first = Date.UTC(2026, 9, 30, 3) + Math.ceil((t0 - Date.UTC(2026, 9, 30, 3)) / (period / 2)) * (period / 2)
    for (let t = first; t < t1; t += period / 2) out.push({ t: fmt(t), v: level(t).toFixed(3), type: level(t) > 1.8 ? 'H' : 'L' })
    return { predictions: out }
  }
  const step = u.searchParams.get('interval') === 'h' ? 3_600_000 : 360_000
  const out = []
  for (let t = t0; t < t1; t += step) out.push({ t: fmt(t), v: level(t).toFixed(3) })
  return { predictions: out }
}

/* --------------------------------------------------------------- the rest */
/* 44099's spectral summary as published on 2 Nov 2026 (tests/data/ndbc-2026-11-02/44099.spec). */
const NDBC_SPEC = readFileSync(new URL('../../tests/data/ndbc-2026-11-02/44099.spec', import.meta.url), 'utf8')
const NDBC_TEXT = `#YY  MM DD hh mm WDIR WSPD GST  WVHT   DPD   APD MWD   PRES  ATMP  WTMP  DEWP  VIS PTDY  TIDE
#yr  mo dy hr mn degT m/s  m/s     m   sec   sec degT   hPa  degC  degC  degC  nmi  hPa    ft
2026 10 30 11 20 200  4.0  6.0   0.6     8   6.1  95 1016.2  15.0  18.0  12.0   MM   MM    MM
`
const METAR = 'KORF 301051Z 20008KT 10SM FEW040 SCT120 BKN250 15/12 A3001 RMK AO2 SLP162'

/*
 * IEM's hourly reports for the stations asked, every hour of the range at :51:
 * 57 °F, 8 kt, a broken deck, dry. The fake models say 15 °C (59 °F), so
 * every model scores about +1.1 °C warm, the same every run.
 */
function asosCsv(u) {
  const ids = u.searchParams.getAll('station')
  const t0 = Date.parse(u.searchParams.get('sts') ?? FIXTURE_NOW.toISOString())
  const t1 = Math.min(Date.parse(u.searchParams.get('ets') ?? FIXTURE_NOW.toISOString()), t0 + 40 * 86_400_000)
  const rows = ['station,valid,tmpf,sknt,gust,skyc1,skyc2,skyc3,skyc4,p01i,wxcodes']
  for (let t = Math.floor(t0 / 3_600_000) * 3_600_000 + 51 * 60_000; t <= t1; t += 3_600_000) {
    for (const id of ids) rows.push(`${id},${new Date(t).toISOString().slice(0, 16).replace('T', ' ')},57.00,8.00,null,BKN,null,null,null,0.00,null`)
  }
  return rows.join('\n')
}

/* USGS instantaneous water temperature for each site asked: 14.0 °C, 15 minutes before the fixture's now. */
function usgsIv(u) {
  const at = new Date(FIXTURE_NOW.getTime() - 15 * 60_000).toISOString().replace('Z', '+00:00')
  const sites = (u.searchParams.get('sites') ?? '').split(',').filter((s) => s !== '')
  return { value: { timeSeries: sites.map((id) => ({ sourceInfo: { siteName: 'FIXTURE GAUGE', siteCode: [{ value: id }] }, variable: { noDataValue: -999999 }, values: [{ value: [{ value: '14.0', dateTime: at }] }] })) } }
}

/** NWS hourly periods: 59 °F, 10 mph NNE, 20% rain, dew point 5 °C, every hour for a week from the hour of `from`. */
export function nwsHourlyFixture(from) {
  const t0 = Math.floor(from.getTime() / 3_600_000) * 3_600_000
  const periods = Array.from({ length: 168 }, (_, i) => ({ number: i + 1, startTime: new Date(t0 + i * 3_600_000).toISOString().replace('.000Z', '+00:00'), endTime: new Date(t0 + (i + 1) * 3_600_000).toISOString().replace('.000Z', '+00:00'), temperature: 59, temperatureUnit: 'F', windSpeed: '10 mph', windDirection: 'NNE', probabilityOfPrecipitation: { unitCode: 'wmoUnit:percent', value: 20 }, dewpoint: { unitCode: 'wmoUnit:degC', value: 5 }, shortForecast: 'Partly Cloudy' }))
  return { properties: { periods } }
}

/*
 * Addendum 6, G5: an NWS alert answer with a FUTURE onset, the shape the
 * alerts API sends (a point's /alerts/active?point= and a marine zone's
 * /alerts/active/zone/ANZ656 alike): a Small Craft Advisory starting
 * `onsetH` hours after `now` and ending `endsH` after it, as 6 Dec 2026 had
 * one. NOT served by answer(): every NWS path stays 503 in the gate, so no
 * other audit changes; the home fit audit routes it in its alert looks.
 */
export function nwsAlertFixture(now, { event = 'Small Craft Advisory', onsetH = 10, endsH = 45 } = {}) {
  const iso = (h) => new Date(now.getTime() + h * 3_600_000).toISOString().replace('.000Z', '+00:00')
  return {
    type: 'FeatureCollection',
    features: [
      {
        id: 'https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.fixture.001.1',
        type: 'Feature',
        geometry: null,
        properties: { event, onset: iso(onsetH), effective: iso(-3), ends: iso(endsH), expires: iso(9), severity: 'Minor', headline: `${event} issued by NWS Fixture Office`, description: '* WHAT...North winds 15 to 20 kt with gusts up to 25 kt and seas 3 to 5 ft.\n\n* WHERE...Coastal waters (fixture).', senderName: 'NWS Fixture Office' },
      },
    ],
  }
}

const json = (value, fixture) => ({ status: 200, type: 'application/json', body: Buffer.from(JSON.stringify(value)), fixture })

/*
 * SIMPLE-8b, 1.8: the EPA's UV forecast for a ZIP (through /api/uv), shaped as
 * the service answered for 23451 on 10 Dec 2026 (one live request, the
 * project's identity): the hours 7 AM to 6 PM in the ZIP's own clock, and the
 * day's index with its alert flag. Dated the day the gate runs (the browser's
 * clock is real), New York's calendar, so the page has today's hours to read.
 */
const EPA_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function epaUvFixture(u, now = new Date()) {
  const zip = /\/ZIP\/(\d{5})\//.exec(u.pathname)?.[1] ?? '00000'
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now).split('-')
  const date = `${EPA_MONTHS[Number(m) - 1]}/${d}/${y}`
  if (/UVDAILY/.test(u.pathname)) return [{ ZIP_CODE: zip, CITY: 'Fixture City', STATE: 'VA', UV_INDEX: '2', UV_ALERT: '0', DATE: date }]
  const values = [0, 0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 0]
  return values.map((v, i) => {
    const h = 7 + i
    const word = `${String(h % 12 === 0 ? 12 : h % 12).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
    return { ORDER: i + 2, ZIP: zip, CITY: 'Fixture City', STATE: 'VA', DATE_TIME: `${date} ${word}`, UV_VALUE: v }
  })
}
const text = (value, type, fixture) => ({ status: 200, type, body: Buffer.from(value), fixture })

/** The fixed answer for a request to another host. Pure: no network, ever. */
export async function answer(href) {
  const u = new URL(href)
  const host = u.hostname
  if (/(^|\.)open-meteo\.com$/.test(host)) return json(fakeAnswer(href, FIXTURE_NOW), 'Open-Meteo fake')
  if (host === 'api.tidesandcurrents.noaa.gov') return json(noaa(u), 'tide curve')
  /* Batch Flow, Section 5: NOAA SWPC's planetary K index, the shape it answers (a header row, then time, Kp, a-running, station count). */
  if (host === 'services.swpc.noaa.gov') return json([['time_tag', 'Kp', 'a_running', 'station_count'], ['2026-10-30 06:00:00.000', '2.00', '7', '8'], ['2026-10-30 09:00:00.000', '2.33', '9', '8']], 'planetary K index')
  /*
   * Batch DRONE, Section 2.3: the FAA's drone layers, asked whole (no place in the request; src/lib/faaLiveData.ts).
   * One heliport by the Virginia Beach pier, nothing else, and one page each so the paging stops.
   */
  if (host === 'services6.arcgis.com') {
    const heliports = /\/US_Airport\//.test(u.pathname) && u.searchParams.get('resultOffset') === '0'
    return json({ type: 'FeatureCollection', features: heliports ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [-75.9846, 36.8521] }, properties: { IDENT: 'VA99', NAME: 'Fixture Hospital Heliport' } }] : [] }, 'FAA drone layers')
  }
  /* The TFR map service, through /api/tfr: one TFR in Nevada on the fixture's day, none near the coast. */
  if (host === 'tfr.faa.gov') {
    const ring = [[-115.2, 36.1], [-115.1, 36.1], [-115.1, 36.2], [-115.2, 36.2], [-115.2, 36.1]]
    return json({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { NOTAM_KEY: '6/0001-1-FDC-F', TITLE: 'Las Vegas, NV, Friday, October 30, 2026 Local', LEGAL: 'SECURITY', LAST_MODIFICATION_DATETIME: '202610300000', STATE: 'NV' } }] }, 'TFR shapes')
  }
  if (host === 'server.arcgisonline.com' && /World_Imagery/.test(u.pathname)) return { status: 200, type: 'image/png', body: IMAGERY, fixture: 'flat imagery' }
  if (host === 'server.arcgisonline.com') return { status: 200, type: 'image/png', body: OVERLAY, fixture: 'clear overlay' }
  if (/vdem\.virginia\.gov|nconemap\.gov|mdgeodata\.md\.gov|firstmap\.delaware\.gov|tiles\.arcgis\.com|nationalmap\.gov|gibs\.earthdata\.nasa\.gov/.test(host)) return { status: 200, type: 'image/png', body: IMAGERY, fixture: 'flat imagery' }
  if (host === 's3.amazonaws.com' && /elevation-tiles-prod/.test(u.pathname)) {
    const m = /terrarium\/(\d+)\/(\d+)\/(\d+)\.png/.exec(u.pathname)
    if (m) return { status: 200, type: 'image/png', body: await terrainTile(+m[1], +m[2], +m[3]), fixture: 'drawn elevation' }
  }
  if (host === 'tiles.openfreemap.org') {
    const m = /\/(\d+)\/(\d+)\/(\d+)\.pbf/.exec(u.pathname)
    if (m) {
      const t = vectorTile(+m[1], +m[2], +m[3])
      return { status: 200, type: 'application/x-protobuf', body: t.body, fixture: t.fixture }
    }
  }
  if (/^overpass/.test(host) || host === 'overpass-api.de') return json({ version: 0.6, elements: [] }, 'empty Overpass')
  if (host === 'nominatim.openstreetmap.org') {
    /* SIMPLE-8b, 1.8: with a postcode, as Nominatim's reverse answers carry, so the Weather page's UV asks /api/uv for the ZIP. */
    if (u.pathname.startsWith('/reverse')) return json({ display_name: 'Fixture Place, Virginia Beach, Virginia', name: 'Fixture Place', address: { city: 'Virginia Beach', state: 'Virginia', postcode: '23451', country_code: 'us' } }, 'Nominatim fixture')
    return json([], 'Nominatim fixture')
  }
  /*
   * SIMPLE-5 addendum 6, G4: "beach" answered as Photon answered it on 6 Dec, a town named only
   * "Beach" (North Dakota) first, then towns with Beach in their names, so the picker's hiding and
   * coast order are checked against a real-shaped answer (scripts/audit-briefing.mjs). Anything else: none.
   */
  if (host === 'photon.komoot.io' && (u.searchParams.get('q') ?? '').trim().toLowerCase() === 'beach') {
    const rows = [['Beach', 'North Dakota', 46.918, -104.005, 'city'], ['Beach Lake', 'Pennsylvania', 41.6, -75.15, 'village'], ['Pine Beach', 'New Jersey', 39.936, -74.17, 'town']]
    return json({ type: 'FeatureCollection', features: rows.map(([name, state, lat, lon, v], i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { name, osm_key: 'place', osm_value: v, osm_type: 'N', osm_id: 900 + i, state, countrycode: 'US' } })) }, 'Photon "beach" fixture')
  }
  if (host === 'photon.komoot.io') return json({ type: 'FeatureCollection', features: [] }, 'Photon fixture')
  /* SIMPLE-5, S4: the Census geocoder, through /api/census: no match, so the search falls on to the words. */
  if (host === 'geocoding.geo.census.gov') return json({ result: { input: {}, addressMatches: [] } }, 'Census geocoder fixture')
  /* Batch SIMPLE-5, Section 0.5: the NWS hourly forecast (the US fallback when Open-Meteo fails), a week from the fixture's day. Its /points lookup stays 503 here, as every other NWS path: an audit that wants the fallback answers /points itself (scripts/audit-refresh.mjs). */
  if (host === 'api.weather.gov' && /^\/gridpoints\/[A-Z]{3}\/\d+,\d+\/forecast\/hourly$/.test(u.pathname)) return json(nwsHourlyFixture(FIXTURE_NOW), 'NWS hourly forecast')
  /* SIMPLE-8d-2c, 6.1: the marine zones' alerts by id (/alerts/active?zone=ANZ656,…) and the NOAA function's 17 zone questions round a cell (/zones?type=marine&point=) are answered here too, 503, as every NWS path; the recorded Gale Watch (tests/data/alerts-2026-12-22-gale-watch.json) is the unit tests' (tests/marineAlerts.test.ts). */
  if (host === 'api.weather.gov') return { status: 503, type: 'application/json', body: Buffer.from('{}'), fixture: 'NWS unavailable' }
  if (host === 'www.ndbc.noaa.gov' && u.pathname.endsWith('.spec')) return text(NDBC_SPEC, 'text/plain', 'NDBC spectral summary')
  if (host === 'www.ndbc.noaa.gov') return text(NDBC_TEXT, 'text/plain', 'NDBC buoy text')
  if (host === 'aviationweather.gov') return text(METAR, 'text/plain', 'METAR text')
  if (host === 'data.epa.gov' && /^\/efservice\/getEnvirofactsUV(HOURLY|DAILY)\/ZIP\/\d{5}\/JSON$/.test(u.pathname)) return json(epaUvFixture(u), 'EPA UV forecast')
  if (host === 'waterservices.usgs.gov') return json(usgsIv(u), 'USGS water temperature')
  /* Soundings: none launched in the fixture's world; radar: no echoes (a clear tile). */
  if (host === 'mesonet.agron.iastate.edu' && u.pathname.startsWith('/json/raob')) return json({ profiles: [] }, 'no sounding')
  if (host === 'mesonet.agron.iastate.edu' && u.pathname.startsWith('/cgi-bin/request/asos.py')) return text(asosCsv(u), 'text/plain', 'station reports')
  /* The SPC outlooks, watches and discussions: none over anywhere in the fixture's world. */
  if (host === 'www.spc.noaa.gov' || (host === 'mesonet.agron.iastate.edu' && u.pathname.startsWith('/api/1/'))) return json({ type: 'FeatureCollection', features: [] }, 'no SPC risk')
  if (host === 'mesonet.agron.iastate.edu' && u.pathname.endsWith('/USCOMP/n0q_0.json')) return json({ meta: { product: 'N0Q', site: 'USCOMP', valid: new Date(Math.floor(FIXTURE_NOW.getTime() / 300_000) * 300_000).toISOString().replace('.000', '') } }, 'radar composite time')
  /*
   * SIMPLE-8d-2c, 5.3: GMGSI on nowCOAST, through /api/noaa. Its capabilities list every hour of
   * the audits' clocks (October 2026 to January 2027) for the longwave mosaic; a tile is an even
   * pale grey, half clear, so a screenshot shows where the world's mosaic is drawn.
   */
  if (host === 'nowcoast.noaa.gov' && u.pathname === '/geoserver/satellite/wms' && /getcapabilities/i.test(u.searchParams.get('request') ?? '')) return text(GMGSI_CAPS, 'application/xml', 'GMGSI hours')
  if (host === 'nowcoast.noaa.gov' && u.pathname === '/geoserver/satellite/wms' && u.searchParams.get('layers') === 'global_longwave_imagery_mosaic') return { status: 200, type: 'image/png', body: GMGSI_TILE, fixture: 'GMGSI clouds' }
  /* Lightning: no strikes in the fixture's world (a clear map). */
  if (host === 'nowcoast.noaa.gov') return { status: 200, type: 'image/png', body: OVERLAY, fixture: 'no lightning' }
  /* Batch Map, Section 5: the world's rain (LibreWXR, RainViewer v2 API): frames every 10 minutes to the fixture's now, then three nowcast frames (Batch SIMPLE-4, Section 2.2). */
  if (host === 'api.librewxr.net' && u.pathname === '/public/weather-maps.json') {
    const now = Math.floor(FIXTURE_NOW.getTime() / 600_000) * 600
    const past = Array.from({ length: 13 }, (_, i) => ({ time: now - (12 - i) * 600, path: `/v2/radar/${now - (12 - i) * 600}` }))
    const nowcast = Array.from({ length: 3 }, (_, i) => ({ time: now + (i + 1) * 600, path: `/v2/radar/${now + (i + 1) * 600}` }))
    return json({ version: '2.0', generated: now, host: 'https://api.librewxr.net', radar: { past, nowcast }, satellite: { infrared: [] } }, 'world rain frames')
  }
  /* A frame's tile: the moving shower above, at the frame's own time. */
  if (host === 'api.librewxr.net') {
    const m = /^\/v2\/radar\/(\d+)\/256\/\d+\/\d+\/\d+\/0\//.exec(u.pathname)
    if (m !== null) return { status: 200, type: 'image/png', body: await rainTile(Number(m[1])), fixture: 'a shower that moves with the frame' }
    return { status: 200, type: 'image/png', body: OVERLAY, fixture: 'no rain' }
  }
  if (host === 'mesonet.agron.iastate.edu' && u.pathname.startsWith('/cache/tile.py')) return { status: 200, type: 'image/png', body: OVERLAY, fixture: 'no radar echoes' }
  /* The hurricane centre: no active storms in the fixture's world. */
  /* The shared model-accuracy file (docs/model-skill.md): not published yet, as on the real site; the phone's own scores are used. */
  if (host === 'jwillyah.github.io') return { status: 404, type: 'text/plain', body: Buffer.from('not found'), fixture: 'no shared skill file' }
  if (host === 'www.nhc.noaa.gov') return json({ activeStorms: [] }, 'no active storms')
  if (host === 'api.github.com') return json({ sha: '0000000000000000000000000000000000000000', commit: { committer: { date: '2026-10-30T00:00:00Z' } } }, 'GitHub fixture')
  if (host === 'api.anthropic.com') return { status: 401, type: 'application/json', body: Buffer.from('{"type":"error"}'), fixture: 'Anthropic refused' }
  if (/s3[.-]us-west-2\.amazonaws\.com$|overturemaps/.test(host)) return { status: 404, type: 'text/plain', body: Buffer.from(''), fixture: 'scan not in fixtures' }
  /*
   * The browser's own calls home, which the flags in chromeArgs mostly stop:
   * refused here, and named as the browser's so the guard does not count
   * them as the app's. Nothing reaches Google either way.
   */
  if (/(^|\.)(google\.com|googleapis\.com|gstatic\.com|gvt1\.com)$/.test(host)) return { status: 204, type: 'text/plain', body: Buffer.alloc(0), fixture: "browser's own call home, refused" }
  return { status: 404, type: 'text/plain', body: Buffer.from('no fixture for this host'), fixture: 'none' }
}
