/*
 * WHERE NEXRAD SEES (Batch SIMPLE-6, H8: "Radar: no fake rain").
 *
 * The rain map drew the satellite's rain estimate by a box round the whole
 * United States (src/lib/worldRain.ts RADAR_COVER): inside it every pixel was
 * called radar, out to 66.5° W, hundreds of miles past the last radar's
 * reach. Now the United States' share of "under radar" is computed from the
 * radars themselves: a point is covered when a WSR-88D (src/data/nexradSites.ts)
 * is within NEXRAD_RANGE_KM of it. Inside that the satellite estimate is never
 * drawn; outside it the estimate fades in over NEXRAD_FEATHER_KM, so no
 * ruler-straight seam is drawn at the ring.
 *
 * NEXRAD_RANGE_KM is the range of the radars' base reflectivity products
 * (124 nautical miles, 230 km): past it the lowest beam is above about 4 km
 * (8,000 m at the 460 km limit), over most rain rather than in it.
 */
import { NEXRAD_SITES } from '../data/nexradSites.ts'

export const NEXRAD_RANGE_KM = 230
/** Past the range, the estimate comes in over this distance. */
export const NEXRAD_FEATHER_KM = 60

const EARTH_KM = 6371.0088
const RAD = Math.PI / 180

/** Great-circle distance, km. */
export function greatCircleKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * RAD
  const dLon = (lon2 - lon1) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** The nearest radar and its distance, km; null with no sites. */
export function nearestNexrad(lat: number, lon: number, sites: readonly (readonly [string, number, number])[] = NEXRAD_SITES): { id: string; km: number } | null {
  let best: { id: string; km: number } | null = null
  for (const [id, la, lo] of sites) {
    const km = greatCircleKm(lat, lon, la, lo)
    if (best === null || km < best.km) best = { id, km }
  }
  return best
}

/** Whether a NEXRAD radar sees this point. */
export function inNexradCoverage(lat: number, lon: number): boolean {
  const n = nearestNexrad(lat, lon)
  return n !== null && n.km <= NEXRAD_RANGE_KM
}

/** How much of a point is the satellite's estimate by NEXRAD alone: 0 inside the range, 1 a feather past it. */
export function nexradEstimateShare(km: number): number {
  if (!(km > NEXRAD_RANGE_KM)) return 0
  return Math.min(1, (km - NEXRAD_RANGE_KM) / NEXRAD_FEATHER_KM)
}

/*
 * A MAP TILE'S SHARE, PIXEL BY PIXEL. Web Mercator tile z/x/y split into
 * size × size pixels, each pixel's centre its point. Only the radars that can
 * reach the tile are measured: within the range and feather of the tile's
 * corner furthest from it; a tile no radar reaches is all estimate.
 */
export function nexradTileShares(z: number, x: number, y: number, size = 256): Float32Array {
  const n = 2 ** z
  const out = new Float32Array(size * size)
  const lonAt = (u: number) => (u / n) * 360 - 180
  const latAt = (v: number) => Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) / RAD
  const corners = [
    [latAt(y), lonAt(x)],
    [latAt(y), lonAt(x + 1)],
    [latAt(y + 1), lonAt(x)],
    [latAt(y + 1), lonAt(x + 1)],
  ]
  const cLat = latAt(y + 0.5)
  const cLon = lonAt(x + 0.5)
  const halfDiag = Math.max(...corners.map(([la, lo]) => greatCircleKm(cLat, cLon, la, lo)))
  const reach = NEXRAD_RANGE_KM + NEXRAD_FEATHER_KM + halfDiag
  const near = NEXRAD_SITES.filter(([, la, lo]) => greatCircleKm(cLat, cLon, la, lo) <= reach)
  if (near.length === 0) return out.fill(1)
  const lons = new Float64Array(size)
  for (let i = 0; i < size; i += 1) lons[i] = lonAt(x + (i + 0.5) / size)
  for (let j = 0; j < size; j += 1) {
    const lat = latAt(y + (j + 0.5) / size)
    for (let i = 0; i < size; i += 1) {
      let d = Infinity
      for (const [, la, lo] of near) {
        d = Math.min(d, greatCircleKm(lat, lons[i], la, lo))
        if (d <= NEXRAD_RANGE_KM) break
      }
      out[j * size + i] = nexradEstimateShare(d)
    }
  }
  return out
}
