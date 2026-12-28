/*
 * WHAT THE PLAN'S MAP DRAWS (PLAN A SHOOT v2, 3; patch plan2-34), as GeoJSON:
 * a cone for each position (its lens's horizontal field of view at the
 * planned focal length, src/core/fov.ts, apex at the stand, centred on the
 * aim, out a little past the target), the sun's and the moon's direction
 * lines from the target at the time on the bar (rhumb lines: a constant
 * bearing is a straight line on the map, src/core/geo.ts rhumbPoint), the
 * target and the pier. Pure; the map component only paints it.
 */
import { fovConePolygon, rhumbPoint, toPosition, type LatLon, type Position } from './geo.ts'
import type { ShootLayout } from './planPositions.ts'
import { bodyPosition } from './sun.ts'

/** How long the sun and moon lines are drawn. */
export const BODY_LINE_M = 900
/** The cone runs this far past the target, at least CONE_MIN_M. */
export const CONE_PAST = 1.25
export const CONE_MIN_M = 150

export type MapFeatureKind = 'cone' | 'sun' | 'moon' | 'target' | 'pier'

export interface MapFeature {
  type: 'Feature'
  properties: { kind: MapFeatureKind; n?: number; up?: boolean }
  geometry: { type: 'Polygon'; coordinates: Position[][] } | { type: 'LineString'; coordinates: Position[] } | { type: 'Point'; coordinates: Position }
}

export interface MapFeatures {
  type: 'FeatureCollection'
  features: MapFeature[]
}

export function planMapFeatures(l: ShootLayout, spot: LatLon, at: Date, cones: boolean): MapFeatures {
  const features: MapFeature[] = []
  const from = l.target?.at ?? spot
  if (cones) {
    for (const s of l.spots) {
      if (s.optic === null) continue
      const range = Math.max(CONE_MIN_M, s.targetM * CONE_PAST)
      features.push({ type: 'Feature', properties: { kind: 'cone', n: s.n }, geometry: { type: 'Polygon', coordinates: fovConePolygon(s.at, s.aimDeg, s.optic.hFOV, range) } })
    }
  }
  for (const body of ['sun', 'moon'] as const) {
    const p = bodyPosition(body, at, spot.lat, spot.lon)
    features.push({ type: 'Feature', properties: { kind: body, up: p.altitude > 0 }, geometry: { type: 'LineString', coordinates: [toPosition(from), toPosition(rhumbPoint(from, p.azimuth, BODY_LINE_M))] } })
  }
  const pier = l.target?.pier ?? null
  if (pier !== null) features.push({ type: 'Feature', properties: { kind: 'pier' }, geometry: { type: 'LineString', coordinates: [toPosition(pier.base), toPosition(pier.end)] } })
  features.push({ type: 'Feature', properties: { kind: 'target' }, geometry: { type: 'Point', coordinates: toPosition(from) } })
  return { type: 'FeatureCollection', features }
}

/** The box the map opens on: every stand, the target and the pier, with room. */
export function planBounds(l: ShootLayout, spot: LatLon): [[number, number], [number, number]] {
  const pts: LatLon[] = [spot, ...l.spots.map((s) => s.at), ...(l.target === null ? [] : [l.target.at]), ...(l.target?.pier ? [l.target.pier.base] : [])]
  const lons = pts.map((p) => p.lon)
  const lats = pts.map((p) => p.lat)
  return [
    [Math.min(...lons), Math.min(...lats)],
    [Math.max(...lons), Math.max(...lats)],
  ]
}
