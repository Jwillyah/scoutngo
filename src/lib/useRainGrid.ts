import { useEffect, useState } from 'react'
import type { ForecastCell } from '../core/cloudGrid.ts'
import type { LatLon } from '../core/geo.ts'
import { fetchCloudGrid } from './forecast.ts'

/*
 * THE FORECAST RAIN'S CELLS (SIMPLE-8c, 3). The Weather map's Rain on 24 h or
 * 3 days reads the model's rain from the grid the Clouds and Wind layers
 * already ask for: the same function, the same address, so through the shared
 * store (src/lib/weatherStore.ts) an hour of a day already asked is read from
 * memory, and a day not yet asked is ONE request for the 25 points, every hour
 * of it. Nothing here is a new kind of request (measurements/2026-12-11-map-calls.md).
 *
 * Keyed by the hour: a drag inside an hour asks nothing. A failed answer is
 * null (nothing drawn, the bubble says the forecast did not say), never dry.
 */
export function useRainGrid(venue: LatLon | null, at: Date | null, timeZone: string | null, on: boolean): ForecastCell[] | null {
  return useRainGridState(venue, at, timeZone, on).cells
}

/** SIMPLE-8d-2i, 7: the grid's span for the view, from src/core/rainGridSpan.ts; absent, the spot's own grid. */
export interface RainGridSpan {
  centre: LatLon
  halfSpanMeters: number
}

/*
 * SIMPLE-8d-0, 3b: the same cells, and whether the grid's request FAILED
 * (answered, but not with cells), so the bubble can say "Rain map didn't
 * load" and never "Dry here" over a map with nothing drawn. Still asking is
 * neither (cells null, failed false).
 */
export function useRainGridState(venue: LatLon | null, at: Date | null, timeZone: string | null, on: boolean, span: RainGridSpan | null = null): { cells: ForecastCell[] | null; failed: boolean } {
  const hour = at === null ? null : Math.floor(at.getTime() / 3_600_000)
  const centre = span?.centre ?? venue
  const key = !on || centre === null || hour === null || timeZone === null ? null : `${centre.lat.toFixed(3)},${centre.lon.toFixed(3)}|${span?.halfSpanMeters ?? ''}|${hour}`
  const [got, setGot] = useState<{ key: string; cells: ForecastCell[] | null } | null>(null)
  useEffect(() => {
    if (key === null || centre === null || hour === null || timeZone === null) return
    let live = true
    void fetchCloudGrid(centre, new Date(hour * 3_600_000 + 1_800_000), timeZone, fetch, span?.halfSpanMeters)
      .then((r) => {
        if (live) setGot({ key, cells: r.status === 'ok' ? r.cells.map((c) => ({ at: c.at, cover: c.cover, wind: c.wind, rain: c.rain })) : null })
      })
      .catch(() => live && setGot({ key, cells: null }))
    return () => {
      live = false
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const mine = got !== null && got.key === key ? got : null
  return { cells: mine?.cells ?? null, failed: mine !== null && mine.cells === null }
}
