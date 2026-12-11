/*
 * WHICH CAMS, AND WHICH ONE BIG (Batch SIMPLE-2, Section 6).
 *
 * Pure: the list is src/data/cams.json (scripts/build-cams.mjs), passed in.
 * Nothing here fetches; whether a cam may play in the app is its `embed`
 * (docs/sources-licenses.md, "Cam sources"), and the UI decides how to show
 * that. Which cam is remembered is the UI's, on the phone: resolveCam only
 * finds a stored id in a list.
 *
 * FACING. `facing` is where the cam looks, in degrees, or null when nobody
 * can say. 'sea' is the sea's direction from a beach cam's beach; 'name' is
 * read from the cam's own name ("Toward Berkley Bridge"). A VDOT lane label
 * is never a facing. A null facing is never offered as looking anywhere.
 */
import { getPosition } from 'suncalc'
import { angleApart } from './coastFacing.ts'
import { getSunArc, normalizeBearing } from './sun.ts'
import { oneCamPerView } from './camIdentity.ts'
import { distanceMeters, type LatLon } from './geo.ts'
import { CAM_MAX_KM } from './skyCams.ts'

export type CamTag = 'sky' | 'surf' | 'road'

export interface CamEntry {
  id: string
  name: string
  lat: number
  lon: number
  /** An id in data/cam-sources.json. */
  source: string
  operator: string
  url: string
  access: 'free' | 'paid'
  tags: readonly CamTag[]
  facing: number | null
  /** SIMPLE-8c, 9: 'lens', a road cam's heading set by hand with its skyVisible flag (data/cam-tags.json). */
  facingIs: 'sea' | 'name' | 'lens' | null
  /** May the phone show the owner's image in the app; false means link out only. */
  embed: boolean
  /**
   * SIMPLE-8c, 9: a road cam's "sees the sky" flag, set by hand in data/cam-tags.json (`skyVisible`) only after
   * someone looked at its still and its heading; with it, `facing` is the lens's heading. Absent: not looked at,
   * and a road cam is then never on the Sky page (roadCamSeesSun).
   */
  skyVisible?: true
}

export interface CamAt {
  cam: CamEntry
  km: number
}

/** Surf cams within 30 mi, the Surf page's reach (docs/cams.md). */
export const SURF_CAMS_KM = 48.28
/** Within this of sunrise or sunset the big sky cam is the one facing the sun: 90 minutes. */
export const SUN_EVENT_WINDOW_MIN = 90
/** A cam "faces" a line when its facing is within this of it: the half of the sky on that side, 90°. */
export const SKY_FACING_HALF_DEG = 90

/* Batch SIMPLE-4, Section 5.5: one cam per view (src/core/camIdentity.ts), so two owners' listings of one pier are one cam. */
const within = (spot: LatLon, cams: readonly CamEntry[], maxKm: number, keep: (c: CamEntry) => boolean): CamAt[] =>
  oneCamPerView(
    cams
      .filter(keep)
      .map((cam) => ({ cam, km: distanceMeters(spot, { lat: cam.lat, lon: cam.lon }) / 1000 }))
      .filter((x) => x.km <= maxKm)
      .sort((a, b) => a.km - b.km || a.cam.id.localeCompare(b.cam.id)),
    (x) => ({ at: { lat: x.cam.lat, lon: x.cam.lon }, facing: x.cam.facing, operator: x.cam.operator, access: x.cam.access, embed: x.cam.embed }),
  )

/*
 * A TRAFFIC CAM ON THE SKY PAGE (SIMPLE-8c, 8 and 9; 11 Dec: Sky › Now listed
 * "I-264 / Median / Berkley Bridge Control House" and "SNJB / WB / East of
 * River Channel", both tagged sky for the water round them, neither with a
 * known heading). A road cam shows only when BOTH hold:
 *   - its `skyVisible` flag is set by hand (data/cam-tags.json), and
 *   - its lens heading is within EVENT_CAM_DEG (60°) of today's sunrise or
 *     sunset azimuth (sunLinesToday, the sun's arc in src/core/sun.ts).
 * Anything else, a road cam is hidden ("Show all" still lists it). A beach or
 * sky cam keeps its old rule.
 */
export function sunLinesToday(spot: LatLon, now: Date): number[] {
  /* The sun's own arc (src/core/sun.ts getSunArc, as camHorizon's "toward the sunset"): no new arithmetic. */
  const arc = getSunArc(now, spot.lat, spot.lon)
  return [arc.sunrise, arc.sunset].filter((e) => e !== null).map((e) => normalizeBearing(e.azimuth))
}

export function roadCamSeesSun(cam: CamEntry, sunLines: readonly number[]): boolean {
  if (!cam.tags.includes('road')) return true
  return cam.skyVisible === true && cam.facing !== null && Number.isFinite(cam.facing) && sunLines.some((line) => angleApart(cam.facing as number, line) <= EVENT_CAM_DEG)
}

/** Surf-tagged cams within maxKm, nearest first. */
export function surfCams(spot: LatLon, cams: readonly CamEntry[], maxKm = SURF_CAMS_KM): CamAt[] {
  return within(spot, cams, maxKm, (c) => c.tags.includes('surf'))
}

export interface SkyMoment {
  /** The sun's azimuth now, degrees from north (computed by the caller from suncalc). */
  sunAzimuthDeg: number
  /** Minutes to or since the nearest sunrise or sunset; null when there is none (polar day or night). */
  minutesFromSunEvent: number | null
  /** The bearing from the spot toward the observed cloud deck; null when none is observed. */
  cloudDeckBearingDeg: number | null
  /** SIMPLE-8c, 9: today's sunrise and sunset azimuths (sunLinesToday); a road cam shows only facing within EVENT_CAM_DEG of one. Absent: none known, no road cam shows. */
  sunLines?: readonly number[]
}

/** Why the big cam is the big one: it faces the sun, it faces the cloud deck, or it is just the nearest. */
export type BigWhy = 'sun' | 'deck' | 'nearest'

export interface SkyPick {
  big: CamAt | null
  bigWhy: BigWhy | null
  /** How far the big cam's facing is from the line it was picked for; null when picked as the nearest. */
  bigOffDeg: number | null
  /** Every other sky cam in reach, nearest first. */
  others: CamAt[]
  /** Road cams in reach not tagged sky: "N road-only cams hidden". */
  hiddenRoadOnlyCount: number
}

/** The line the big cam should look along now, and why; null when there is none to look along. */
export function skyLine(moment: SkyMoment): { deg: number; why: 'sun' | 'deck' } | null {
  const m = moment.minutesFromSunEvent
  if (m !== null && Number.isFinite(m) && Math.abs(m) <= SUN_EVENT_WINDOW_MIN && Number.isFinite(moment.sunAzimuthDeg)) return { deg: moment.sunAzimuthDeg, why: 'sun' }
  const d = moment.cloudDeckBearingDeg
  return d !== null && Number.isFinite(d) ? { deg: d, why: 'deck' } : null
}

/**
 * Every sky-tagged cam within maxKm. The big one faces the sun within 90 min
 * of sunrise or sunset, otherwise the observed cloud deck: the cam whose
 * recorded facing is closest to that line, within SKY_FACING_HALF_DEG (ties to
 * the nearer). No line, or no cam facing it: the nearest, said as such.
 */
export function skyCams(spot: LatLon, cams: readonly CamEntry[], moment: SkyMoment, maxKm = CAM_MAX_KM): SkyPick {
  /* SIMPLE-8c, 9: a road cam only with its hand flag and a heading toward today's sunrise or sunset (roadCamSeesSun). */
  const lines = moment.sunLines ?? []
  const sky = within(spot, cams, maxKm, (c) => skyPageCam(c, lines))
  const hiddenRoadOnlyCount = within(spot, cams, maxKm, (c) => hiddenRoadCam(c, lines)).length
  if (sky.length === 0) return { big: null, bigWhy: null, bigOffDeg: null, others: [], hiddenRoadOnlyCount }

  const line = skyLine(moment)
  let big: CamAt = sky[0]
  let bigWhy: BigWhy = 'nearest'
  let bigOffDeg: number | null = null
  if (line !== null) {
    const facing = sky
      .filter((x) => x.cam.facing !== null)
      .map((x) => ({ x, off: angleApart(x.cam.facing as number, line.deg) }))
      .filter((f) => f.off <= SKY_FACING_HALF_DEG)
      .sort((a, b) => a.off - b.off || a.x.km - b.x.km)
    if (facing.length > 0) {
      big = facing[0].x
      bigWhy = line.why
      bigOffDeg = Math.round(facing[0].off)
    }
  }
  return { big, bigWhy, bigOffDeg, others: sky.filter((x) => x !== big), hiddenRoadOnlyCount }
}

/*
 * THE CAMS FOR ONE SUNRISE OR SUNSET (SIMPLE-8, 1.4). The Sunrise and Sunset
 * tabs' Cams tile is about that event's sky, not the sky now: the cams whose
 * recorded facing is within EVENT_CAM_DEG of the sun's azimuth at the event
 * (suncalc, here), nearest first. At Virginia Beach the beach cams face the
 * sea (95-100°): the sunrise's (about 118° in December), never the sunset's
 * (about 242°). A null facing (a lane label, or nobody can say) never counts.
 */
export const EVENT_CAM_DEG = 60

export function eventSkyCams(spot: LatLon, cams: readonly CamEntry[], event: Date, maxKm = CAM_MAX_KM): { sunAzDeg: number; cams: CamAt[] } {
  const sunAzDeg = normalizeBearing(getPosition(event, spot.lat, spot.lon).azimuth)
  /* SIMPLE-8c, 9: a road cam (vdot-2298's facing is read from its name) only with its hand "sees the sky" flag (roadCamSeesSun). */
  return { sunAzDeg, cams: within(spot, cams, maxKm, (c) => c.facing !== null && Number.isFinite(c.facing) && angleApart(c.facing, sunAzDeg) <= EVENT_CAM_DEG && roadCamSeesSun(c, [sunAzDeg])) }
}

/** On the Sky page: a sky cam, and a road cam only by roadCamSeesSun. */
export const skyPageCam = (c: CamEntry, sunLines: readonly number[]): boolean => c.tags.includes('sky') && roadCamSeesSun(c, sunLines)
/** Behind "Show all": every road cam the Sky page does not show. */
export const hiddenRoadCam = (c: CamEntry, sunLines: readonly number[]): boolean => c.tags.includes('road') && !skyPageCam(c, sunLines)

/** A stored cam id found in a list (the remembered cam); null when it is not there any more. */
export function resolveCam(id: string | null | undefined, list: readonly CamAt[]): CamAt | null {
  if (id === null || id === undefined || id === '') return null
  return list.find((x) => x.cam.id === id) ?? null
}
