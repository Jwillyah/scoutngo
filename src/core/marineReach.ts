/*
 * IS THE SPOT NEAR A MARINE ZONE? DECIDED ON THE PHONE, WITH NO REQUEST
 * (SIMPLE-8d-2f 4a; SIMPLE-8d-2g 4a, Jwilly: "near" is within 40 km of the
 * EDGE of a marine zone polygon, the distance to the polygon, not its centre).
 *
 * Before, every place that showed marine alerts asked weather.gov for the
 * zones round the spot (src/lib/coastData.ts marineAlertsFor), inland or not:
 * a pin in Richmond or Denver asked, and the answer was always none.
 *
 * NOW the question is asked only when the spot is inside one of the NWS's
 * coastal or Great Lakes marine zones, or within MARINE_NEAR_KM of one's
 * edge. The zones are the NWS's own polygons (mz16ap26, the "mz" set:
 * coastal waters, bays, sounds, the Great Lakes), shipped in
 * src/data/marineZones.json, built once by scripts/build-marine-zones.mjs:
 * each ring simplified to 1 km and rounded to 0.01°, so a distance here is
 * off by at most the file's `errorKm` (1.79). The offshore and high-seas
 * sets lie outside the coastal zones, so they never change the answer.
 *
 * The file is its own chunk, loaded the first time a marine question comes
 * up (src/lib/coastData.ts loadMarineZones). Nothing about the spot leaves
 * the phone for this.
 *
 * MARINE_NEAR_KM is the rings' own reach (src/core/marineAlerts.ts
 * MARINE_RINGS_M): what was near enough to be looked for is near enough to
 * ask. Far, nothing is asked and nothing is said (never "no alerts"): the
 * marine lines are simply not drawn.
 */
import type { LatLon } from './geo.ts'
import { MARINE_RINGS_M } from './marineAlerts.ts'

export const MARINE_NEAR_KM = MARINE_RINGS_M[MARINE_RINGS_M.length - 1] / 1000

/** src/data/marineZones.json as written (scripts/build-marine-zones.mjs). */
export interface MarineZonesFile {
  source: string
  toleranceKm: number
  decimals: number
  errorKm: number
  /** Each ring: whole steps of 10^-decimals °, [lon0, lat0, dlon, dlat, ...]. */
  zones: { id: string; rings: number[][] }[]
}

/** One zone, read back: its rings as [lon, lat, lon, lat, ...] in degrees, and its box. */
export interface MarineZone {
  id: string
  rings: Float64Array[]
  south: number
  north: number
  west: number
  east: number
}

/** The file's rings, read back into degrees. */
export function zoneRings(file: MarineZonesFile): MarineZone[] {
  const step = 10 ** -file.decimals
  return file.zones.map((z) => {
    let south = Infinity
    let north = -Infinity
    let west = Infinity
    let east = -Infinity
    const rings = z.rings.map((d) => {
      const out = new Float64Array(d.length)
      let x = 0
      let y = 0
      for (let i = 0; i < d.length; i += 2) {
        x += d[i]
        y += d[i + 1]
        const lon = x * step
        const lat = y * step
        out[i] = lon
        out[i + 1] = lat
        if (lat < south) south = lat
        if (lat > north) north = lat
        if (lon < west) west = lon
        if (lon > east) east = lon
      }
      return out
    })
    return { id: z.id, rings, south, north, west, east }
  })
}

const KM_PER_DEG_LAT = 110.57
const KM_PER_DEG_LON_EQ = 111.32
/** A longitude difference folded into -180..180 (the Aleutians' zones cross the antimeridian). */
const dLon = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180

/**
 * The distance from the spot to one zone, km: 0 inside it, else to the
 * nearest point of its edge. On a flat projection at the spot's latitude:
 * at 40 km and under, it is the great circle to well under the file's error.
 */
export function zoneDistanceKm(at: LatLon, z: MarineZone): number {
  const kx = KM_PER_DEG_LON_EQ * Math.cos((at.lat * Math.PI) / 180)
  let inside = false
  let best = Infinity
  for (const r of z.rings) {
    const n = r.length / 2
    for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
      const ax = dLon(r[j * 2], at.lon) * kx
      const ay = (r[j * 2 + 1] - at.lat) * KM_PER_DEG_LAT
      const bx = dLon(r[i * 2], at.lon) * kx
      const by = (r[i * 2 + 1] - at.lat) * KM_PER_DEG_LAT
      /* Even-odd: a ray from the spot east along its latitude. */
      if (ay > 0 !== by > 0 && 0 < ax + ((0 - ay) * (bx - ax)) / (by - ay)) inside = !inside
      const dx = bx - ax
      const dy = by - ay
      const L = dx * dx + dy * dy
      const t = L === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L))
      const d = Math.hypot(ax + t * dx, ay + t * dy)
      if (d < best) best = d
    }
  }
  return inside ? 0 : best
}

/** The nearest marine zone and how far its edge is, km (0 inside); null with none within `withinKm` (a box test first). */
export function nearestMarineZone(at: LatLon, zones: readonly MarineZone[], withinKm = MARINE_NEAR_KM): { id: string; km: number } | null {
  const padLat = withinKm / KM_PER_DEG_LAT + 0.05
  const padLon = withinKm / (KM_PER_DEG_LON_EQ * Math.max(0.05, Math.cos((at.lat * Math.PI) / 180))) + 0.05
  let got: { id: string; km: number } | null = null
  for (const z of zones) {
    if (at.lat < z.south - padLat || at.lat > z.north + padLat) continue
    /* A zone whose box spans more than half the world crosses the antimeridian: no longitude box for it. */
    if (z.east - z.west < 180 && (dLon(at.lon, z.west) < -padLon || dLon(at.lon, z.east) > padLon)) continue
    const km = zoneDistanceKm(at, z)
    if (km <= withinKm && (got === null || km < got.km)) got = { id: z.id, km }
  }
  return got
}

/** The spot is inside a marine zone or within MARINE_NEAR_KM of one's edge: its marine zones are worth asking about. */
export function nearMarineZone(at: LatLon, zones: readonly MarineZone[]): boolean {
  return nearestMarineZone(at, zones) !== null
}
