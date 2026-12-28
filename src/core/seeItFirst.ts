/*
 * SEE IT FIRST (PLAN A SHOOT v2, section 6, board PS_Scout; patch plan2-56).
 *
 * Before going: the spot at street level (Google Street View, Apple Maps'
 * Look Around), the live cams that face the shot, the traffic cams near
 * it, and what to know (hours, photos people took, the air over it).
 *
 * EVERY LINK OPENS ON THE OWNER'S SITE and carries the spot ROUNDED TO 2
 * DECIMALS (about 1 km), never the spot itself and never where the phone
 * is: roundedSpot is the one place a link's coordinate comes from, and
 * tests/seeItFirst.test.ts reads every URL for a finer number
 * (src/core/locationGate.ts fineCoordinates). Nothing is fetched from any of
 * them, nothing is embedded, no frame is read. A link is only opened when
 * tapped.
 *
 * WHICH CAMS. The coast cams (src/data/coastCams.ts) within CAM_MAX_KM:
 * those whose recorded facing is within CAM_FACING_DEG of the shot's bearing
 * first, free before paid, nearer first; then the rest, the same order. A
 * cam's `at` is its beach's or pier's, not the camera's own, so the
 * distance is said as the beach's. Traffic cams (src/data/vdotCams.ts)
 * within TRAFFIC_KM: link-out only, their direction is the lanes, never a
 * facing (src/core/skyCams.ts).
 */
import { distanceToward } from './cloudLayerName.ts'
import { angleApart } from './coastFacing.ts'
import { bearingBetween, distanceMeters, type LatLon } from './geo.ts'
import type { PlanMoment } from './shootPlan.ts'
import { CAM_FACING_DEG, CAM_MAX_KM } from './skyCams.ts'
import { bodyPosition } from './sun.ts'

/** A link's coordinate: 2 decimals. */
export const LINK_DECIMALS = 2
/** Traffic cams this near: they show the roads and the parking, not the shot. */
export const TRAFFIC_KM = 5
export const TRAFFIC_SHOWN = 4
export const LIVE_SHOWN = 6

/** The spot as a link carries it: each coordinate rounded to 2 decimals, as text ("36.84"). */
export function roundedSpot(at: LatLon): { lat: string; lon: string } {
  const r = (v: number) => {
    const s = (Math.round(v * 10 ** LINK_DECIMALS) / 10 ** LINK_DECIMALS).toFixed(LINK_DECIMALS)
    return s === '-0.00' ? '0.00' : s
  }
  return { lat: r(at.lat), lon: r(at.lon) }
}

/** The way the shot looks: the moon's bearing at a moon moment, the sun's otherwise; null with no moment. */
export function shotAim(moment: PlanMoment | null, spot: LatLon): number | null {
  if (moment === null) return null
  const body = moment.kind === 'full-moonrise' || moment.kind === 'full-moonset' ? 'moon' : 'sun'
  return Math.round(bodyPosition(body, new Date(moment.at), spot.lat, spot.lon).azimuth)
}

export interface OutLink {
  id: string
  label: string
  /** Who the page belongs to: said on the row. */
  owner: string
  url: string
  note?: string
}

/** Street View and Look Around, at the rounded spot, facing the shot when there is one. */
export function lookAroundLinks(spot: LatLon, aim: number | null): OutLink[] {
  const p = roundedSpot(spot)
  const heading = aim === null ? '' : `&heading=${Math.round(aim)}`
  return [
    { id: 'street-view', label: 'Street View', owner: 'Google Maps', url: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p.lat},${p.lon}${heading}` },
    { id: 'look-around', label: 'Look Around', owner: 'Apple Maps', url: `https://maps.apple.com/?ll=${p.lat},${p.lon}&z=17`, note: 'Opens the map there; tap the binoculars for Look Around.' },
  ]
}

/** Hours and photos people took, by the rounded spot. The airspace is the app's own, not a link. */
export function goodToKnowLinks(spot: LatLon): OutLink[] {
  const p = roundedSpot(spot)
  return [
    { id: 'hours', label: 'Hours and what is there', owner: 'Google Maps', url: `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`, note: 'Opens the map round the spot; tap the pier or park for its hours.' },
    { id: 'photos-commons', label: 'Photos people took nearby', owner: 'Wikimedia Commons', url: `https://commons.wikimedia.org/wiki/Special:Nearby#/coord/${p.lat},${p.lon}` },
    { id: 'photos-flickr', label: 'Photos on the map', owner: 'Flickr', url: `https://www.flickr.com/map?fLat=${p.lat}&fLon=${p.lon}&zl=15` },
  ]
}

export interface CamLike {
  id: string
  name: string
  operator: string
  at: LatLon
  facing: number | null
  url: string
  access: 'free' | 'paid'
}

export interface CamRow {
  cam: CamLike
  km: number
  /** "3 mi N" of the spot (its beach's position). */
  where: string
  /** Its recorded facing is within CAM_FACING_DEG of the shot. */
  facesShot: boolean
}

/** The live cams near the spot: facing the shot first, free before paid, nearer first. One row per page. */
export function liveCams(spot: LatLon, aim: number | null, cams: readonly CamLike[], miles = true, n = LIVE_SHOWN): CamRow[] {
  const seen = new Set<string>()
  return cams
    .map((cam) => ({ cam, km: distanceMeters(spot, cam.at) / 1000 }))
    .filter((x) => x.km <= CAM_MAX_KM)
    .map((x) => ({ ...x, facesShot: aim !== null && x.cam.facing !== null && angleApart(x.cam.facing, aim) <= CAM_FACING_DEG }))
    .sort((a, b) => Number(b.facesShot) - Number(a.facesShot) || Number(a.cam.access === 'paid') - Number(b.cam.access === 'paid') || a.km - b.km)
    .filter((x) => {
      if (seen.has(x.cam.url)) return false
      seen.add(x.cam.url)
      return true
    })
    .slice(0, n)
    .map((x) => ({ ...x, where: distanceToward(x.km, bearingBetween(spot, x.cam.at), miles) }))
}

/** Traffic cams within TRAFFIC_KM, nearest first: link-out only, no facing offered. */
export function trafficCams(spot: LatLon, cams: readonly CamLike[], miles = true, n = TRAFFIC_SHOWN): CamRow[] {
  return cams
    .map((cam) => ({ cam, km: distanceMeters(spot, cam.at) / 1000 }))
    .filter((x) => x.km <= TRAFFIC_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, n)
    .map((x) => ({ ...x, facesShot: false, where: distanceToward(x.km, bearingBetween(spot, x.cam.at), miles) }))
}
