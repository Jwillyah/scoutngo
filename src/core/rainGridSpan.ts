/*
 * THE FORECAST RAIN'S BOX FOLLOWS THE VIEW (SIMPLE-8d-2i, 7).
 *
 * WHY. 24 Dec 12:50, the Weather map's Rain on 24 h: a blurred square with a
 * hard edge round Norfolk and Virginia Beach. The model's rain was asked on
 * the Clouds grid, 5 x 5 points 75 km either side of the spot
 * (src/core/cloudGrid.ts GRID_HALF_SPAN_METERS), so zoomed out the data's
 * edge was a box inside the coast.
 *
 * NOW the grid is asked for the viewport plus a RAIN_GRID_MARGIN margin each
 * way: its half span the smallest 75 km x 2^k whose outer points cover it, its centre the
 * view's, snapped to an eighth of that span so a small pan asks nothing new.
 * The picture fades only at the outer half cell (src/core/mapCloudField.ts
 * rainFieldPixels), which is now off screen: the true data edge. Arithmetic
 * only.
 */
import { GRID_CELLS, GRID_HALF_SPAN_METERS } from './cloudGrid.ts'
import type { LatLon } from './geo.ts'

export const RAIN_GRID_MARGIN = 0.25
/** The widest grid asked: past this the 5 x 5 points say too little to draw. */
export const RAIN_GRID_MAX_HALF_M = GRID_HALF_SPAN_METERS * 16
const M_PER_DEG = 111_320
/** The snap: an eighth of the span, so the snapped centre is off the view's by a sixteenth at most. */
const SNAP = 8

export interface ViewBox {
  south: number
  west: number
  north: number
  east: number
}

/** The grid's centre and half span for this view; the spot's own 75 km grid when the view is not known. */
export function rainGridSpan(view: ViewBox | null, venue: LatLon): { centre: LatLon; halfSpanMeters: number } {
  if (view === null || ![view.south, view.west, view.north, view.east].every(Number.isFinite) || view.north <= view.south) return { centre: venue, halfSpanMeters: GRID_HALF_SPAN_METERS }
  const midLat = (view.north + view.south) / 2
  const lonSpan = view.east >= view.west ? view.east - view.west : view.east + 360 - view.west
  const midLon = ((view.west + lonSpan / 2 + 540) % 360) - 180
  const cos = Math.max(0.05, Math.cos((midLat * Math.PI) / 180))
  const halfView = Math.max(((view.north - view.south) / 2) * M_PER_DEG, (lonSpan / 2) * M_PER_DEG * cos)
  const need = halfView * (1 + RAIN_GRID_MARGIN)
  let half = GRID_HALF_SPAN_METERS
  /* The outer points sit a half cell inside the data's edge (the fade's start); they, less the snap's offset, must reach the view plus its margin. */
  const reach = 1 - 1 / GRID_CELLS - 1 / (2 * SNAP)
  while (half * reach < need && half < RAIN_GRID_MAX_HALF_M) half *= 2
  const latStep = half / SNAP / M_PER_DEG
  const lat = Math.round(midLat / latStep) * latStep
  const lonStep = latStep / Math.max(0.05, Math.cos((lat * Math.PI) / 180))
  const lon = Math.round(midLon / lonStep) * lonStep
  return { centre: { lat: Math.max(-85, Math.min(85, lat)), lon }, halfSpanMeters: half }
}
