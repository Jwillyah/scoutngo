/*
 * THE WIND OVER THE SCREEN (Batch Map, Section 1). The blocks that cover the
 * map's view (src/core/windViewport.ts), each asked through the shared
 * weather store and so through the forecast cache: a block is one URL for
 * every phone, kept an hour (no more than one request per block per hour).
 * Asked when the map stops moving, never while a finger is on it, and only
 * while the wind layer is on. Nothing in a request says where the user is:
 * only the blocks' fixed points.
 *
 * Model: Blend is Open-Meteo's best match for the place (its blend of the
 * models); HRRR (3 km, the US only) and ECMWF (IFS 0.25°) by name.
 */
import { useEffect, useMemo, useState } from 'react'
import type * as maplibregl from 'maplibre-gl'
import { fieldFromSeries, POINT_STEP } from '../core/markerWind.ts'
import { blocksFor, GLOBAL_FROM_STEP, gridStep, sampleField, type Bounds, type Field } from '../core/windViewport.ts'
import { FORECAST_MAX_AGE_MS, weatherJson } from './weatherStore.ts'
import { fillHours, HRRR_FILL, type WindHours } from '../core/windFill.ts'

export type WindModelChip = 'hrrr' | 'blend' | 'ecmwf'
export const MODEL_CHIPS: readonly { id: WindModelChip; label: string; param: string | null }[] = [
  { id: 'hrrr', label: 'HRRR', param: 'gfs_hrrr' },
  { id: 'blend', label: 'Blend', param: null },
  { id: 'ecmwf', label: 'ECMWF', param: 'ecmwf_ifs025' },
]
export const WIND_GRID_DAYS = 3
export const WIND_GRID_MAX_DAYS = 7
/** Days to ask for: three, or as many as reach the time on the bar (a plan days ahead), up to seven. */
export function gridDays(at: Date | null, now: number = Date.now()): number {
  if (at === null) return WIND_GRID_DAYS
  const today = Math.floor(now / 86_400_000) * 86_400_000
  return Math.max(WIND_GRID_DAYS, Math.min(WIND_GRID_MAX_DAYS, Math.floor((at.getTime() - today) / 86_400_000) + 1))
}
const URL_BASE = 'https://api.open-meteo.com/v1/forecast'

/** The height the layer reads: the ground's 10 m, or 120 m for the drone's 400 ft (Batch MAP2, Section 3). */
export type WindLevel = '10m' | '120m'

export function blockUrl(points: readonly { lat: number; lon: number }[], model: WindModelChip, days: number = WIND_GRID_DAYS, level: WindLevel = '10m'): string {
  const p = new URLSearchParams({
    latitude: points.map((x) => x.lat.toFixed(2)).join(','),
    longitude: points.map((x) => x.lon.toFixed(2)).join(','),
    /* Gusts are served at 10 m only. */
    hourly: level === '10m' ? 'wind_speed_10m,wind_direction_10m,wind_gusts_10m' : 'wind_speed_120m,wind_direction_120m',
    wind_speed_unit: 'ms',
    forecast_days: String(days),
    timezone: 'GMT',
  })
  /*
   * Batch SIMPLE-4, Section 2.1: HRRR with the blend behind it. HRRR has no
   * 120 m level and nothing past its run (src/core/windFill.ts); asked alone
   * those hours were null at every point and the layer drew nothing.
   */
  if (model === 'hrrr') p.set('models', HRRR_FILL.join(','))
  else {
    const param = MODEL_CHIPS.find((m) => m.id === model)?.param ?? null
    if (param !== null) p.set('models', param)
  }
  return `${URL_BASE}?${p.toString()}`
}

/** One point's hours. */
export interface PointSeries {
  lat: number
  lon: number
  times: number[]
  speed: (number | null)[]
  from: (number | null)[]
  gust: (number | null)[]
  /** Hours read from the blend because the model asked had none (HRRR at 120 m, or past its run). */
  filled?: number
}

export function parseBlock(payload: unknown, points: readonly { lat: number; lon: number }[], level: WindLevel = '10m', fill: readonly string[] = HRRR_FILL): PointSeries[] {
  const list = Array.isArray(payload) ? payload : [payload]
  const num = (a: unknown, i: number) => (Array.isArray(a) && typeof a[i] === 'number' ? (a[i] as number) : null)
  return points.flatMap((pt, k) => {
    const h = (list[k] as { hourly?: Record<string, unknown> } | undefined)?.hourly
    const time = Array.isArray(h?.time) ? (h.time as string[]) : []
    if (time.length === 0) return []
    /* One model asked: plain names. Two (HRRR or the week's model, with the blend): suffixed by model, read in the fill's order. */
    const suffixes = h?.[`wind_speed_${level}`] !== undefined ? [''] : fill.map((m) => `_${m}`).filter((x) => h?.[`wind_speed_${level}${x}`] !== undefined)
    const sources: WindHours[] = suffixes.map((x) => ({
      speed: time.map((_, i) => num(h?.[`wind_speed_${level}${x}`], i)),
      from: time.map((_, i) => num(h?.[`wind_direction_${level}${x}`], i)),
      gust: time.map((_, i) => (level === '10m' ? num(h?.[`wind_gusts_10m${x}`], i) : null)),
    }))
    const hours = fillHours(sources, time.length)
    return [{ lat: pt.lat, lon: pt.lon, times: time.map((t) => Date.parse(`${t}:00Z`)), speed: hours.speed, from: hours.from, gust: hours.gust, filled: hours.filled }]
  })
}

/*
 * SIMPLE-8d-2b, 2: THE WEEK'S WIND. On the Weather map's 7 days the wind
 * said "No wind here" at day 6 in the gate (8d-2 dry run, 4 looks). The page's
 * clock there is 2 Nov 20:00 UTC and the Open-Meteo stand-in answers
 * `forecast_days` from its own now, 30 Oct: eight days from 30 Oct end 6 Nov
 * 23:00, and day 6 (8 Nov 09:00) was 34 h past the answer's last hour, past
 * the 90 min the field reads within (src/core/markerWind.ts fieldFromSeries).
 * The cloud grid asks by date (start_date) and drew. Jwilly's decision
 * (21 Dec): days 4-7 come from a longer-range model, 3-hourly, under the
 * map's "less sure" (src/core/weatherMapV3.ts SURE_AHEAD_MS). The week asks
 * two questions per block, both through the forecast cache: the hours to 72 h
 * as before (the model on the chip, the days the time reaches), and days 3 to 7 by date from
 * ECMWF IFS 0.25° (15 days out; 10 m and 120 m answered, asked 21 Dec at
 * Virginia Beach) with the blend behind it, `temporal_resolution=hourly_3`.
 */
export const WEEK_FILL = ['ecmwf_ifs025', 'best_match'] as const
/** The week's near question asks at least today and the next three days (UTC), which reach 72 h on from any hour of today; the same question as the map's other ranges (the days the time reaches), so one cache entry. */
export const WEEK_NEAR_DAYS = 4
/** The week's far question runs from this day after today to the last (today + 7: 168 h on from any hour of today). */
export const WEEK_FAR_FROM_DAY = 3
export const WEEK_LAST_DAY = 7
export const WEEK_STEP_H = 3
/** Past this, the week's hours are the far model's (the map's "less sure": 72 h). */
export const WEEK_SURE_MS = 72 * 3_600_000

const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10)
/** Days 3-7 (UTC) of the week, 3-hourly, from the long-range model with the blend behind it. */
export function weekFarUrl(points: readonly { lat: number; lon: number }[], level: WindLevel = '10m', now: number = Date.now()): string {
  const today = Math.floor(now / 86_400_000) * 86_400_000
  const p = new URLSearchParams({
    latitude: points.map((x) => x.lat.toFixed(2)).join(','),
    longitude: points.map((x) => x.lon.toFixed(2)).join(','),
    hourly: level === '10m' ? 'wind_speed_10m,wind_direction_10m,wind_gusts_10m' : 'wind_speed_120m,wind_direction_120m',
    wind_speed_unit: 'ms',
    start_date: ymd(today + WEEK_FAR_FROM_DAY * 86_400_000),
    end_date: ymd(today + WEEK_LAST_DAY * 86_400_000),
    timezone: 'GMT',
    models: WEEK_FILL.join(','),
    temporal_resolution: `hourly_${WEEK_STEP_H}`,
  })
  return `${URL_BASE}?${p.toString()}`
}

/** One series per point: the near hours to `sureTo`, the far model's after it. A point the far answer lacks keeps its near hours. */
export function mergeWeek(near: readonly PointSeries[], far: readonly PointSeries[], sureTo: number): PointSeries[] {
  return near.map((n) => {
    const f = far.find((x) => x.lat === n.lat && x.lon === n.lon)
    const keepN = n.times.map((t) => t <= sureTo)
    const keepF = f === undefined ? [] : f.times.map((t) => t > sureTo)
    const pick = <T,>(a: readonly T[], b: readonly T[]) => [...a.filter((_, i) => keepN[i]), ...b.filter((_, i) => keepF[i])]
    return {
      lat: n.lat,
      lon: n.lon,
      times: pick(n.times, f?.times ?? []),
      speed: pick(n.speed, f?.speed ?? []),
      from: pick(n.from, f?.from ?? []),
      gust: pick(n.gust, f?.gust ?? []),
      filled: (n.filled ?? 0) + (f?.filled ?? 0),
    }
  })
}

/** One block's hours: as before, or on the week the near hours and the far model's after 72 h. Null: the near question failed. */
export async function askBlock(points: readonly { lat: number; lon: number }[], model: WindModelChip, days: number, level: WindLevel, week: boolean, now: number = Date.now()): Promise<PointSeries[] | null> {
  const near = weatherJson(blockUrl(points, model, week ? Math.max(days, WEEK_NEAR_DAYS) : days, level), { maxAgeMs: FORECAST_MAX_AGE_MS })
  const far = week ? weatherJson(weekFarUrl(points, level, now), { maxAgeMs: FORECAST_MAX_AGE_MS }) : null
  const [n, f] = await Promise.all([near, far])
  if (!n.ok) return null
  const nearS = parseBlock(n.payload, points, level)
  if (f === null || !f.ok) return nearS
  return mergeWeek(nearS, parseBlock(f.payload, points, level, WEEK_FILL), now + WEEK_SURE_MS)
}

/** The field at one hour (the nearest the series has); src/core/markerWind.ts fieldFromSeries. */
export const fieldAt = (series: readonly PointSeries[], step: number, at: Date): Field | null => fieldFromSeries(series, step, at)

export interface WindViewport {
  series: PointSeries[]
  step: number
  status: 'off' | 'loading' | 'ok' | 'failed'
  /** Requests this view asked (each a block), and how many came from the phone's own store. */
  asked: number
}

const boundsOf = (m: maplibregl.Map): Bounds => {
  const b = m.getBounds()
  return { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }
}

/**
 * `retry`: a new number asks again ("Wind didn't load · Retry", Batch TRUTH, Section 7).
 * `at` decides only how many days are asked for; every hour of them comes in
 * the same answer, so the map hands the thumb's time 24 h ahead, held while a
 * drag lasts (src/core/layerTimeline.ts prefetchWindow).
 */
/** `week`: the Weather map's 7 days, whose hours past 72 h are the long-range model's (askBlock). */
export function useWindViewport(map: maplibregl.Map | null, on: boolean, model: WindModelChip, at: Date | null = null, level: WindLevel = '10m', retry = 0, week = false): WindViewport {
  const days = gridDays(at)
  const [view, setView] = useState<{ bounds: Bounds; zoom: number } | null>(null)
  const [got, setGot] = useState<{ key: string; v: WindViewport } | null>(null)
  useEffect(() => {
    if (map === null || !on) return
    let t: ReturnType<typeof setTimeout> | null = null
    const read = () => setView({ bounds: boundsOf(map), zoom: map.getZoom() })
    const settle = () => {
      if (t !== null) clearTimeout(t)
      t = setTimeout(read, 350)
    }
    read()
    map.on('moveend', settle)
    return () => {
      if (t !== null) clearTimeout(t)
      map.off('moveend', settle)
    }
  }, [map, on])

  const plan = useMemo(() => {
    if (view === null) return null
    const step = gridStep(view.bounds, view.zoom)
    return { step, blocks: blocksFor(view.bounds, step) }
  }, [view])
  const key = plan === null ? null : `${model}|${level}|${days}|${week ? 'week' : ''}|${plan.step}|${plan.blocks.map((b) => `${b.south},${b.west}`).join(';')}`

  useEffect(() => {
    if (!on || plan === null || key === null) return
    let live = true
    void Promise.all(
      plan.blocks.map(async (b) => {
        /* Zoomed out, the global blend (GFS, ICON and the rest); HRRR only close in, where it has the ground (Batch TRUTH, Section 7). */
        return askBlock(b.points, plan.step >= GLOBAL_FROM_STEP && model === 'hrrr' ? 'blend' : model, days, level, week)
      }),
    ).then((parts) => {
      if (!live) return
      const ok = parts.filter((p): p is PointSeries[] => p !== null)
      setGot({ key, v: { series: ok.flat(), step: plan.step, status: ok.length === 0 ? 'failed' : 'ok', asked: plan.blocks.length } })
    })
    return () => {
      live = false
    }
  }, [on, key, plan, model, days, level, retry, week])

  /*
   * ONE OBJECT PER STATE, NOT PER RENDER (Batch MAP2: switching to 400 ft
   * returned a fresh "loading" copy on every render, the map handed the time
   * bar a fresh strip for it, and the two re-rendered each other until React
   * stopped: a blank screen). A new view keeps drawing the last one's wind
   * until its own arrives.
   */
  const step = plan?.step ?? 0.25
  return useMemo<WindViewport>(() => {
    if (!on) return { series: [], step: 0.25, status: 'off', asked: 0 }
    if (got === null) return { series: [], step, status: 'loading', asked: 0 }
    return got.key === key ? got.v : { ...got.v, status: 'loading' }
  }, [on, got, key, step])
}

/** The fine grid the marker always reads (it was a crosshair until Batch DRONE, Section 3): the cache's own 0.05°, as at zoom 9 and in. */
export { POINT_STEP }

/**
 * THE CROSSHAIR READS THE SAME AT EVERY ZOOM (Batch LIVE, Section 1.1; 14 Nov
 * the reading went 20 kt at zoom 12 to 9 kt at zoom 7 at the same point).
 * The colour is painted from the view's grid, coarser zoomed out; the number
 * under the crosshair is read from the fine grid's block around it (one
 * request, the same URL zoom 12 asks, so through the same cache), bilinear
 * between its points. Asked when the crosshair settles on a new 0.01°.
 */
/** `daysAt`: the time the days asked for must reach (Batch DRONE, Section 3: the thumb's time held 24 h ahead while a drag lasts, so a new hour never asks again). */
export function usePointSeries(centre: { lat: number; lon: number } | null, on: boolean, model: WindModelChip, level: WindLevel = '10m', daysAt: Date | null = null, week = false): PointSeries[] | null {
  const days = gridDays(daysAt)
  const key = centre === null || !on ? null : `${centre.lat.toFixed(2)},${centre.lon.toFixed(2)}|${model}|${level}|${days}|${week ? 'week' : ''}`
  const [got, setGot] = useState<{ key: string; series: PointSeries[] } | null>(null)
  useEffect(() => {
    if (key === null || centre === null) return
    let live = true
    const t = setTimeout(() => {
      const lat = Number(centre.lat.toFixed(2))
      const lon = ((((Number(centre.lon.toFixed(2)) + 180) % 360) + 360) % 360) - 180
      const blocks = blocksFor({ south: lat, west: lon, north: lat, east: lon }, POINT_STEP)
      void Promise.all(
        blocks.map(async (b) => (await askBlock(b.points, model, days, level, week)) ?? []),
      ).then((parts) => live && setGot({ key, series: parts.flat() }), () => undefined)
    }, 400)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return got !== null && got.key === key && got.series.length > 0 ? got.series : null
}

/** The fine grid's reading at the crosshair for one hour (kept for scripts/audit-wind-live.mjs; the map reads src/core/markerWind.ts through usePointSeries). */
export function usePointWind(centre: { lat: number; lon: number } | null, on: boolean, model: WindModelChip, at: Date | null, level: WindLevel = '10m', daysAt: Date | null = at): { u: number; v: number; gust: number | null } | null {
  const series = usePointSeries(centre, on, model, level, daysAt)
  const hour = at === null ? null : Math.floor(at.getTime() / 3_600_000)
  return useMemo(() => {
    if (series === null || centre === null || hour === null) return null
    const f = fieldAt(series, POINT_STEP, new Date(hour * 3_600_000))
    return f === null ? null : sampleField(f, centre.lat, centre.lon)
  }, [series, hour, centre?.lat, centre?.lon]) // eslint-disable-line react-hooks/exhaustive-deps
}
