/*
 * WHAT A KEPT SURF MORNING ASKS FOR (SIMPLE-8, "keep the morning"), pure: no
 * network, no clock but the `now` it is handed. scripts/keep-surf-morning.mjs
 * sends these; tests/surfMorningKeep.test.ts holds them to the app's own.
 *
 * WHY. The 8 Dec fixture (tests/data/surf-2026-12-08-vb/) had to use the model
 * as Open-Meteo re-served it at 12:43, not the copy the phone saw at 7:56: the
 * phone keeps nothing it could hand over, and by privacy it must not upload
 * what it saw (CLAUDE.md). But the phone asks through this app's forecast
 * cache (api/forecast.ts, api/home.ts), keyed on the 0.05° square, the
 * request and the UTC hour, and the CDN keeps the answer for the hour. The
 * same request for the same square in the same hour gets the same answer the
 * phones in that square got, when the CDN still holds it (x-vercel-cache HIT
 * or STALE); a MISS is asked fresh, and is said to be.
 *
 * Every request here is built by the app's own builders, so it is the
 * phone's byte for byte: src/lib/tideSheetData.ts briefWindUrl and
 * marineUrl, src/lib/waveModels.ts waveModelsUrl, src/lib/weatherStore.ts
 * edgeUrl and snapEdge, the buoys by src/lib/buoy.ts nearestBuoys, NDBC's
 * files by the URLs api/buoy.ts reads.
 */
import type { LatLon } from '../src/core/geo.ts'
import { SURF_SPOTS, type SurfSpot } from '../src/data/surfSpots.ts'
import { nearestBuoys, BUOYS_SHOWN } from '../src/lib/buoy.ts'
import { briefWindUrl, marineUrl } from '../src/lib/tideSheetData.ts'
import { waveModelsUrl } from '../src/lib/waveModels.ts'
import { edgeUrl, snapEdge } from '../src/lib/weatherStore.ts'

/** The spots of the morning log (docs/batches/run-queue-3.md, SIMPLE-7 S2.2): the VB oceanfront and Sandbridge. */
export const KEPT_SPOT_IDS = ['vb-north-end', 'vb-1st-street-jetty', 'vb-fishing-pier', 'sandbridge'] as const
export const SITE = 'https://scoutngo.com'
/** The app's forecast cache path (src/main.tsx setForecastEdge). */
export const FORECAST_EDGE = '/api/forecast'
export const NDBC_REALTIME = 'https://www.ndbc.noaa.gov/data/realtime2'
export const MORNINGS_DIR = 'tests/data/surf-mornings'
export const TIME_ZONE = 'America/New_York'
/** Rows of each NDBC file kept: the day before the fetch (the file itself runs 45 days). */
export const NDBC_KEEP_H = 24

/** The parts of one spot's forecast, each the phone's own request: the call's sea and wind, the other wave models (Surf page, swell watch), the home's one request. */
export const FORECAST_PARTS = ['marine', 'wind', 'models'] as const
export type ForecastPart = (typeof FORECAST_PARTS)[number]

export interface SpotPlan {
  spot: SurfSpot
  /** The 0.05° square the cache keys on. */
  square: { lat: string; lon: string }
  /** Open-Meteo's request as the phone builds it (the weather store's key), and as it sends it through the cache. */
  forecast: Record<ForecastPart, { request: string; url: string }>
  /** /api/home for the square, as index.html's first script asks it (when this spot is the kept home spot). */
  home: string
  /** The buoys the surf call reads here, nearest first, and NDBC's two files for each (api/buoy.ts). */
  buoys: { id: string; txt: string; spec: string }[]
}

export const keptSpots = (): SurfSpot[] => KEPT_SPOT_IDS.map((id) => SURF_SPOTS.find((s) => s.id === id)!)

/** The UTC hour the cache keys on, as edgeUrl and index.html write it. */
export const utcHour = (at: Date): string => at.toISOString().slice(0, 13)

/** One spot's requests for the hour `hrAt` falls in. */
export function spotPlan(spot: SurfSpot, hrAt: Date, site: string = SITE): SpotPlan {
  const at: LatLon = spot.at
  const requests: Record<ForecastPart, string> = { marine: marineUrl(at), wind: briefWindUrl(at), models: waveModelsUrl(at) }
  const forecast = Object.fromEntries(FORECAST_PARTS.map((p) => [p, { request: requests[p], url: `${site}${edgeUrl(requests[p], hrAt, FORECAST_EDGE)}` }])) as SpotPlan['forecast']
  const square = { lat: snapEdge(at.lat), lon: snapEdge(at.lon) }
  /* index.html: grid(at.lat), grid(at.lon), the hour; the same snap as snapEdge. */
  const home = `${site}/api/home?lat=${square.lat}&lon=${square.lon}&hr=${utcHour(hrAt)}`
  /* The facing the app reads for a kept spot is the spot's own (src/lib/coast.ts coastFacing snaps to it). */
  const buoys = nearestBuoys(at, BUOYS_SHOWN, spot.facing).map((b) => ({ id: b.id, txt: `${NDBC_REALTIME}/${b.id}.txt`, spec: `${NDBC_REALTIME}/${b.id}.spec` }))
  return { spot, square, forecast, home, buoys }
}

export const morningPlan = (hrAt: Date, site: string = SITE): SpotPlan[] => keptSpots().map((s) => spotPlan(s, hrAt, site))

/** The local wall clock at `at`: date, HHMM, the log's day ("Tue 8 Dec") and time ("7:56 AM"). */
export function localClock(at: Date, timeZone: string = TIME_ZONE): { date: string; hhmm: string; day: string; time: string; hour: number } {
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone, ...o }).formatToParts(at)
  const get = (ps: Intl.DateTimeFormatPart[], t: string) => ps.find((p) => p.type === t)?.value ?? ''
  const d = part({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const w = part({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  return {
    date: `${get(d, 'year')}-${get(d, 'month')}-${get(d, 'day')}`,
    hhmm: `${get(d, 'hour')}${get(d, 'minute')}`,
    day: `${get(w, 'weekday')} ${get(w, 'day')} ${get(w, 'month')}`,
    time: `${get(w, 'hour')}:${get(w, 'minute')} ${get(w, 'dayPeriod')}`,
    hour: Number(get(d, 'hour')),
  }
}

/** The morning log's window: the log asks for about 8–9 AM; anything from 5 to 11 is a morning. */
export const isMorning = (hour: number): boolean => hour >= 5 && hour < 11

/** The folder a run keeps one spot in, relative to the repo. */
export const folderFor = (at: Date, spotId: string): string => {
  const c = localClock(at)
  return `${MORNINGS_DIR}/${c.date}-${c.hhmm}-${spotId}`
}

/** NDBC's file cut to its header lines and the rows from NDBC_KEEP_H before `at` (rows are newest first). */
export function trimNdbc(text: string, at: Date, keepH: number = NDBC_KEEP_H): string {
  const since = at.getTime() - keepH * 3_600_000
  const lines = text.split('\n')
  const kept = lines.filter((l) => {
    if (l.startsWith('#')) return true
    const f = l.trim().split(/\s+/)
    if (f.length < 5) return false
    const t = Date.parse(`${f[0]}-${f[1]}-${f[2]}T${f[3]}:${f[4]}:00Z`)
    return Number.isFinite(t) && t >= since
  })
  return `${kept.join('\n')}\n`
}

/*
 * THE MORNING LOG (docs/batches/run-queue-3.md, "ours vs Surfline vs buoy").
 * One row per spot kept, the day and the time filled, the folder in the
 * notes; "ours", "Surfline" and the buoy's columns left for the person.
 */
export const LOG_HEAD = '| day | time | spot | ours | Surfline | 44099 | notes |'

export interface LogRow {
  day: string
  time: string
  spot: string
  notes: string
}

const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
const rowText = (r: LogRow) => `| ${r.day} | ${r.time} | ${r.spot} | | | | ${r.notes} |`

/**
 * The log with `rows` added. An empty row for the day (the week's placeholders, "| Wed 9 Dec | | | | | | |")
 * is replaced; otherwise the rows go after the day's last row, else at the table's end. Null when the log has no table.
 */
export function addLogRows(md: string, rows: LogRow[]): string | null {
  if (rows.length === 0) return md
  const lines = md.split('\n')
  const head = lines.findIndex((l) => l.trim() === LOG_HEAD)
  if (head < 0) return null
  let end = head + 2
  while (end < lines.length && lines[end].trim().startsWith('|')) end += 1
  const body = Array.from({ length: end - head - 2 }, (_, i) => head + 2 + i)
  const day = rows[0].day
  const ofDay = body.filter((i) => cells(lines[i])[0] === day)
  const empty = ofDay.find((i) => cells(lines[i]).slice(1).every((c) => c === ''))
  const add = rows.map(rowText)
  if (empty !== undefined) lines.splice(empty, 1, ...add)
  else lines.splice(ofDay.length > 0 ? ofDay[ofDay.length - 1] + 1 : end, 0, ...add)
  return lines.join('\n')
}
