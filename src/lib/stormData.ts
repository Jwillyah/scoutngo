/*
 * THE NEXT 0-3 HOURS, FETCHED (Batch K, Section 2). Arithmetic is
 * src/core/stormCells.ts and src/core/lightning.ts.
 *
 * WHAT LEAVES THE PHONE.
 *   Iowa State (IEM)  the composite's latest time; radar tiles round the
 *                     venue: map cells at zoom 7 (a tile is ~250 km), three
 *                     scan times
 *   NOAA nowCOAST     a box round the venue to whole tenths of a degree and
 *                     four 15-minute times: the lightning density map
 *   api.weather.gov   the venue to 2 decimals: alerts in force there
 * Asked while the Weather tab is open, every 5 minutes.
 *
 * RADAR. IEM's national base-reflectivity composite, every 5 minutes, as
 * map tiles drawn in its n0q palette (src/data/n0qPalette.ts); a colour is
 * turned back into its dBZ exactly. MRMS hail size is not served as tiles or
 * JSON anywhere free; it is not said.
 *
 * LIGHTNING. GOES GLM is served only as 20-second netCDF files, which a
 * phone cannot read in time. NOAA's nowCOAST serves the Ocean Prediction
 * Center's lightning strike density (NLDN and GLD360, ground networks) as a
 * map, every 15 minutes at 8 km: a pixel drawn is a cell with strikes in
 * that 15 minutes. So a strike is said as its 15-minute frame, never a
 * minute ("3 min ago" is more than the map knows).
 */
import { isUsOnlySourceAvailableAt } from '../core/usOnly.ts'
import { useEffect, useState } from 'react'
import { useRefreshGeneration } from './freshness.ts'
import { decodePng } from './png.ts'
import { N0Q_PALETTE, n0qDbz } from '../data/n0qPalette.ts'
import { findCells, flowToward, latLonPixel, nearestEcho, trackCells, type Cell, type Grid, type Scan, type Track } from '../core/stormCells.ts'
import type { LatLon } from '../core/geo.ts'
import type { Strike } from '../core/lightning.ts'
import { parseMotion, upstream, type Motion, type Upstream } from '../core/warnUpstream.ts'
import { TIMEOUT_MS } from './forecast.ts'
import { lightningAsk, lightningBox, nwsAlertsAsk, type NoaaAsk } from '../core/locationGate.ts'
import { askNoaa } from './noaaAsk.ts'
import { afterPaint } from './tapGuard.ts'

export const RADAR_VALID_URL = 'https://mesonet.agron.iastate.edu/data/gis/images/4326/USCOMP/n0q_0.json'
export const RADAR_TILES = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0'
/* nowCOAST and the lightning layer are asked by api/noaa.ts (NOWCOAST_WMS, LIGHTNING_LAYER there). */
export const ALERTS_URL = 'https://api.weather.gov/alerts/active'
export const RADAR_Z = 7
/** Minutes back for the scans tracked: now, 10 and 20 minutes before. */
export const SCAN_AGO_MIN = [20, 10, 0] as const
const REFRESH_MS = 5 * 60_000

const PALETTE = new Map(N0Q_PALETTE.map((rgb, i) => [rgb, i]))

const stamp = (d: Date) => d.toISOString().replace(/[-:T]/g, '').slice(0, 12)
export const radarTileUrl = (at: Date, x: number, y: number) => `${RADAR_TILES}/ridge::USCOMP-N0Q-${stamp(at)}/${RADAR_Z}/${x}/${y}.png`

/** The composite's newest scan time. */
export async function radarValid(fetchImpl: typeof fetch = fetch): Promise<Date | null> {
  try {
    const r = await fetchImpl(RADAR_VALID_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!r.ok) return null
    const v = ((await r.json()) as { meta?: { valid?: unknown } }).meta?.valid
    const d = typeof v === 'string' ? new Date(v) : null
    return d !== null && Number.isFinite(d.getTime()) ? d : null
  } catch {
    return null
  }
}

/** The 3 x 3 tiles round the venue's, as one grid of dBZ. Null when none came back. */
export async function fetchGrid(venue: LatLon, at: Date, fetchImpl: typeof fetch = fetch, tileUrl: (x: number, y: number) => string = (x, y) => radarTileUrl(at, x, y)): Promise<Grid | null> {
  const v = latLonPixel(RADAR_Z, venue)
  const tx = Math.floor(v.gx / 256)
  const ty = Math.floor(v.gy / 256)
  const w = 768
  const g: Grid = { w, h: w, dbz: new Float32Array(w * w).fill(NaN), px0: (tx - 1) * 256, py0: (ty - 1) * 256, zoom: RADAR_Z }
  let read = 0
  await Promise.all(
    [-1, 0, 1].flatMap((dy) =>
      [-1, 0, 1].map(async (dx) => {
        try {
          const r = await fetchImpl(tileUrl(tx + dx, ty + dy), { signal: AbortSignal.timeout(TIMEOUT_MS) })
          if (!r.ok) return
          const px = await decodePng(new Uint8Array(await r.arrayBuffer()))
          if (px.width !== 256 || px.height !== 256) return
          read += 1
          for (let y = 0; y < 256; y += 1) {
            for (let x = 0; x < 256; x += 1) {
              const k = (y * 256 + x) * 4
              if (px.data[k + 3] === 0) continue
              const i = PALETTE.get((px.data[k] << 16) | (px.data[k + 1] << 8) | px.data[k + 2])
              if (i === undefined || i === 0) continue
              g.dbz[((dy + 1) * 256 + y) * w + (dx + 1) * 256 + x] = n0qDbz(i)
            }
          }
        } catch {
          /* a tile that did not come is a tile not read: counted below */
        }
      }),
    ),
  )
  return read === 0 ? null : g
}

export interface Radar {
  scanAt: Date
  tracks: Track[]
  /** The nearest rain (20 dBZ or more) on the newest scan, and where the cells are heading. */
  nearRain: { km: number; bearingDeg: number } | null
  flowToDeg: number | null
  /** Tiles read in the newest scan's grid, for "could not look". */
  scans: number
  /** Batch SIMPLE-3, Section 1b: the newest scan's grid itself, for the rain nowcast's samples at the spot and upstream (src/core/rainNow.ts radarSample). */
  grid?: Grid
}

/** The newest scans round the venue; `asOf` replays a past scan time (5-minute steps) for the storm-day replay. */
export async function fetchRadar(venue: LatLon, fetchImpl: typeof fetch = fetch, asOf: Date | null = null): Promise<Radar | null> {
  const valid = asOf ?? (await radarValid(fetchImpl))
  if (valid === null) return null
  let newest: Grid | null = null
  const grids = await Promise.all(SCAN_AGO_MIN.map(async (ago) => {
    const at = new Date(valid.getTime() - ago * 60_000)
    const g = await fetchGrid(venue, at, fetchImpl)
    if (ago === 0) newest = g
    return g === null ? null : ({ at, cells: findCells(g) } satisfies Scan)
  }))
  const scans = grids.filter((s): s is Scan => s !== null)
  if (newest === null || scans.length === 0 || scans[scans.length - 1].at.getTime() !== valid.getTime()) return null
  const tracks = trackCells(scans)
  return { scanAt: valid, tracks, scans: scans.length, nearRain: nearestEcho(newest, venue), flowToDeg: flowToward(tracks), grid: newest }
}

/* ------------------------------------------------------------- the HRRR */

/*
 * THE HRRR'S FORECAST REFLECTIVITY (Batch L, Section 3), Iowa State's tiles
 * of each hourly run: the same colour scale as the radar composite (every
 * pixel of the 4 Aug tiles is on N0Q_PALETTE), read by the same code. The
 * run two hours back is always there; its frame for the top of the hour
 * HRRR_AHEAD_MIN or more from now is the "next hour" the forming signal reads.
 */
export const HRRR_AHEAD_MIN = 45
export function hrrrPick(now: Date): { run: Date; validAt: Date; fmin: number } {
  const H = 3_600_000
  const run = new Date(Math.floor(now.getTime() / H) * H - 2 * H)
  const validAt = new Date(Math.ceil((now.getTime() + HRRR_AHEAD_MIN * 60_000) / H) * H)
  return { run, validAt, fmin: Math.round((validAt.getTime() - run.getTime()) / 60_000) }
}
export const hrrrTileUrl = (run: Date, fmin: number, x: number, y: number) => `${RADAR_TILES}/hrrr::REFD-F${String(fmin).padStart(4, '0')}-${stamp(run)}/${RADAR_Z}/${x}/${y}.png`

let hrrrKept: { key: string; got: Promise<{ cells: Cell[]; validAt: Date } | null> } | null = null
/** The HRRR's cells round the venue an hour or so ahead; asked once per run and frame. Null when the tiles did not come. */
export function fetchHrrr(venue: LatLon, now: Date, fetchImpl: typeof fetch = fetch): Promise<{ cells: Cell[]; validAt: Date } | null> {
  const p = hrrrPick(now)
  const key = `${venue.lat.toFixed(2)},${venue.lon.toFixed(2)}|${p.run.toISOString()}|${p.fmin}`
  if (hrrrKept?.key === key && fetchImpl === fetch) return hrrrKept.got
  const got = fetchGrid(venue, p.validAt, fetchImpl, (x, y) => hrrrTileUrl(p.run, p.fmin, x, y))
    .then((g) => (g === null ? null : { cells: findCells(g), validAt: p.validAt }))
    .catch(() => null)
  if (fetchImpl === fetch) hrrrKept = { key, got }
  return got
}

/* ------------------------------------------------------------ lightning */

/** The box round the venue, degrees each way, and pixels across it (8 km a pixel). */
export const STRIKE_BOX_DEG = 1.5
export const STRIKE_FRAMES = 4

/** The 15-minute frames to ask for, newest first: the last one surely published is 15 minutes behind. */
export function strikeFrames(now: Date, n = STRIKE_FRAMES): Date[] {
  const q = 15 * 60_000
  const last = Math.floor((now.getTime() - q) / q) * q
  return Array.from({ length: n }, (_, i) => new Date(last - i * q))
}

/** SIMPLE-8d-1e, Section 5: through this app's NOAA function, the box snapped outward to the 0.02° cell grid by the location gate (was 1 decimal, straight to nowCOAST). */
export function strikeAsk(venue: LatLon, frame: Date): NoaaAsk {
  return lightningAsk(lightningBox(venue, STRIKE_BOX_DEG), frame.toISOString().replace('.000', ''))
}

/** Every drawn pixel of every frame, as a strike cell with its frame. Null when no frame came back. */
export async function fetchStrikes(venue: LatLon, now: Date, fetchImpl: typeof fetch = fetch): Promise<Strike[] | null> {
  const box = lightningBox(venue, STRIKE_BOX_DEG)
  let read = 0
  const out: Strike[] = []
  await Promise.all(strikeFrames(now).map(async (frame) => {
    try {
      const r = await askNoaa(strikeAsk(venue, frame), fetchImpl, AbortSignal.timeout(TIMEOUT_MS))
      if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image/png')) return
      const px = await decodePng(new Uint8Array(await r.arrayBuffer()))
      read += 1
      /* The box is the one asked (snapped outward, so a little over 3° a side): each pixel's centre from its own edges. */
      const stepLat = (box.north - box.south) / px.height
      const stepLon = (box.east - box.west) / px.width
      for (let y = 0; y < px.height; y += 1) {
        for (let x = 0; x < px.width; x += 1) {
          if (px.data[(y * px.width + x) * 4 + 3] < 32) continue
          out.push({ at: { lat: box.north - (y + 0.5) * stepLat, lon: box.west + (x + 0.5) * stepLon }, frame })
        }
      }
    } catch {
      /* not read */
    }
  }))
  return read === 0 ? null : out
}

/* --------------------------------------------------------------- alerts */

export interface Alert {
  event: string
  headline: string
  description: string
  severity: string
  ends: Date | null
  /** Addendum 6, G5: when it starts, the NWS's onset (else its effective time); null when it gave neither. */
  onset?: Date | null
  sender: string
  /** The alert on weather.gov, for its full text. */
  url: string | null
  /** Its polygon, when the NWS drew one (warnings usually do): the Warnings layer. */
  polygon: GeoJSON.Polygon | null
  /** The storm's motion as the warning gives it (Batch L): for upstream. */
  motion: Motion | null
  /** SIMPLE-8d-2i, 1: the NWS's area words, so a band further out is said apart (src/core/beachAlerts.ts). */
  areaDesc?: string
}

export function parseAlerts(payload: unknown): Alert[] {
  const fs = (payload as { features?: { id?: unknown; properties?: Record<string, unknown>; geometry?: unknown }[] } | null)?.features
  if (!Array.isArray(fs)) return []
  const s = (x: unknown) => (typeof x === 'string' ? x : '')
  return fs.flatMap((f) => {
    const p = f.properties ?? {}
    if (s(p.event) === '') return []
    const end = s(p.ends) || s(p.expires)
    const start = s(p.onset) || s(p.effective)
    const onset = start === '' ? null : new Date(start)
    return [{ event: s(p.event), headline: s(p.headline), description: s(p.description).trim(), severity: s(p.severity), ends: end === '' ? null : new Date(end), onset: onset !== null && Number.isFinite(onset.getTime()) ? onset : null, sender: s(p.senderName), areaDesc: s(p.areaDesc), url: typeof f.id === 'string' && /^https:\/\/api\.weather\.gov\/alerts\//.test(f.id) ? f.id : null, polygon: (f.geometry as { type?: unknown } | null)?.type === 'Polygon' ? (f.geometry as GeoJSON.Polygon) : null, motion: parseMotion(((p.parameters as Record<string, unknown> | undefined)?.eventMotionDescription as unknown[] | undefined)?.[0] as string | undefined) }]
  })
}

export async function fetchAlerts(venue: LatLon, fetchImpl: typeof fetch = fetch): Promise<Alert[] | null> {
  /* Batch SIMPLE-5, addendum B1: the NWS covers the US only (src/core/usOnly.ts); outside it nothing is asked. */
  if (!isUsOnlySourceAvailableAt('nws', venue.lat, venue.lon)) return []
  try {
    const r = await askNoaa(nwsAlertsAsk(venue), fetchImpl, AbortSignal.timeout(TIMEOUT_MS))
    if (!r.ok) return null
    return parseAlerts(await r.json())
  } catch {
    return null
  }
}

/*
 * WARNINGS ANYWHERE (Batch L, Section 4): every severe thunderstorm and
 * tornado warning in force in the country, asked with no place at all;
 * which are upstream of the venue is worked out on the phone
 * (src/core/warnUpstream.ts).
 */
export const WARNINGS_URL = `${ALERTS_URL}?event=${encodeURIComponent('Severe Thunderstorm Warning,Tornado Warning')}`
export async function fetchWarnings(fetchImpl: typeof fetch = fetch): Promise<Alert[] | null> {
  try {
    const r = await fetchImpl(WARNINGS_URL, { headers: { accept: 'application/geo+json' }, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!r.ok) return null
    return parseAlerts(await r.json())
  } catch {
    return null
  }
}

/** The warnings upstream of the venue, nearest first: near, not over it, heading at it. */
export function upstreamWarnings(venue: LatLon, warnings: readonly Alert[] | null, radar: Radar | null): { alert: Alert; up: Upstream }[] {
  if (warnings === null) return []
  const flowKmh = radar === null ? null : (() => {
    const moving = radar.tracks.filter((t) => t.v !== null)
    if (moving.length === 0 || radar.flowToDeg === null) return null
    const sp = moving.map((t) => Math.hypot((t.v as { e: number }).e, (t.v as { n: number }).n)).sort((a, b) => a - b)
    return sp[Math.floor(sp.length / 2)]
  })()
  const flow = radar?.flowToDeg == null || flowKmh === null ? null : { towardDeg: radar.flowToDeg, kt: flowKmh / 1.852 }
  return warnings
    .flatMap((a) => {
      const up = upstream(venue, a.polygon, a.motion, flow)
      return up === null ? [] : [{ alert: a, up }]
    })
    .sort((a, b) => a.up.km - b.up.km)
}

/* ----------------------------------------------------------------- hook */

export interface Nowcast {
  radar: Radar | null
  /** The HRRR's cells an hour or so ahead (Batch L, Section 3). */
  hrrr: { cells: Cell[]; validAt: Date } | null
  strikes: Strike[] | null
  alerts: Alert[] | null
  /** Severe thunderstorm and tornado warnings nationally, for upstream ones (Batch L). */
  warnings: Alert[] | null
  /** When it was asked. */
  at: Date
}

export function useNowcast(venue: LatLon | null, on: boolean): Nowcast | null {
  const [got, setGot] = useState<Nowcast | null>(null)
  const lat = venue?.lat
  const lon = venue?.lon
  /* Batch SIMPLE-4, Section 1.1: and again on return to the app and on Retry (src/lib/freshness.ts). */
  const generation = useRefreshGeneration()
  useEffect(() => {
    if (!on || lat === undefined || lon === undefined) return
    let live = true
    const at = { lat, lon }
    const ask = async () => {
      const now = new Date()
      const [radar, strikes, alerts, hrrr, warnings] = await Promise.all([fetchRadar(at).catch(() => null), fetchStrikes(at, now).catch(() => null), fetchAlerts(at), fetchHrrr(at, now), isUsOnlySourceAvailableAt('nws', at.lat, at.lon) ? fetchWarnings() : Promise.resolve([])])
      if (live) setGot({ radar, hrrr, strikes, alerts, warnings, at: now })
    }
    return startNowcast(ask, () => live, () => {
      live = false
    })
  }, [on, lat, lon, generation])
  return got
}

/*
 * THE PAGE FIRST, THE RADAR AFTER (SIMPLE-8d-2e 1, tap paint). The Weather
 * tile's page asked its nowcast in the effect of its first render: 27 radar
 * tiles (3 scans x 9), the HRRR's 9 and the lightning frames, each a PNG
 * decoded on the main thread (src/lib/png.ts, then the palette loop in
 * fetchGrid). At 4x CPU that decode was 160 ms of the tap's CPU profile
 * (scripts/audit-tap-paint.mjs, 22 Dec), racing the page's first paint. Now
 * the first ask waits for the frame after the page's first paint
 * (src/lib/tapGuard.ts afterPaint): the profile then put all of the decode
 * after the shell's paint. Nothing is asked if the page closed before it;
 * then every REFRESH_MS. NOT the whole of the Weather tile's over-budget
 * shell: a ~100 ms task in the frame the page first shows stays (8d-2e 1).
 */
export function startNowcast(ask: () => Promise<void>, live: () => boolean, stop: () => void, refreshMs: number = REFRESH_MS): () => void {
  let t: ReturnType<typeof setInterval> | null = null
  afterPaint(() => {
    if (!live()) return
    void ask()
    t = setInterval(() => void ask(), refreshMs)
  })
  return () => {
    stop()
    if (t !== null) clearInterval(t)
  }
}
