/*
 * WHERE THE SUN AND THE MOON ARE IN A CAM'S VIEW, NOW (SIMPLE-5 addendum 5, F4).
 *
 * Each row of Surf › Cams draws a small horizon: the cam's view as a line,
 * and the sun and the moon on it where they stand right now. Everything here
 * is arithmetic on suncalc's positions (src/core/sun.ts bodyPosition) and the
 * cam's recorded facing (src/data/cams.json `facing`). No image, nothing
 * fetched. A cam with no recorded facing gets no horizon: the view is the
 * thing being drawn, and an unknown view is not drawn at all.
 *
 * THE VIEW IS AN ASSUMPTION, SAID AS ONE. No cam page says how wide its lens
 * is. CAM_VIEW_HALF_DEG is 45, a 90° view, which is about what a fixed beach
 * cam shows (most frame somewhere between 60° and 100°). A body inside it is
 * "ahead"; one more than 135° off the facing is "behind" the cam; between
 * the two it is to the left or the right, drawn at that edge with an arrow.
 */
import { angleApart } from './coastFacing.ts'
import { compassPoint } from './field.ts'
import { bodyPosition, getSunArc, normalizeBearing } from './sun.ts'

/** Half the cam's assumed view: a 90° view, 45° each side of the facing. */
export const CAM_VIEW_HALF_DEG = 45
/** More than this off the facing, the body is behind the cam. */
export const CAM_BEHIND_DEG = 180 - CAM_VIEW_HALF_DEG
/** A facing within this of today's sunrise (or sunset) bearing is "toward the sunrise". */
export const TOWARD_SUN_EVENT_DEG = 45
/** The drawn sky reaches this altitude at its top; higher is drawn at the top. */
export const HORIZON_TOP_DEG = 60
/** The drawn ground goes this far below the line; lower is drawn at the bottom. */
export const HORIZON_FLOOR_DEG = -15

export type Body = 'sun' | 'moon'
export type BodyWhere = 'ahead' | 'left' | 'right' | 'behind'

export interface HorizonBody {
  body: Body
  /** Signed degrees from the cam's facing to the body's azimuth, in (-180, 180]: positive is to the right. */
  offDeg: number
  altitudeDeg: number
  where: BodyWhere
  /** Above the horizon. */
  up: boolean
  /** Across the drawn view, 0 = left edge, 1 = right edge; left/right sit at their edge; null when behind. */
  x: number | null
  /** Up the drawn sky, 0 = the horizon line, 1 = the top; negative below the line (down to -0.25). */
  y: number
}

/** Signed difference b − a in (-180, 180]. */
export function signedOff(facingDeg: number, azimuthDeg: number): number {
  const d = normalizeBearing(azimuthDeg - facingDeg)
  return d > 180 ? d - 360 : d
}

/** Where one body at (azimuth, altitude) falls in a view facing `facingDeg`. */
export function bodyInView(body: Body, facingDeg: number, azimuthDeg: number, altitudeDeg: number, halfDeg = CAM_VIEW_HALF_DEG): HorizonBody {
  const offDeg = signedOff(facingDeg, azimuthDeg)
  const abs = Math.abs(offDeg)
  const where: BodyWhere = abs <= halfDeg ? 'ahead' : abs >= 180 - halfDeg ? 'behind' : offDeg > 0 ? 'right' : 'left'
  const x = where === 'ahead' ? 0.5 + offDeg / (2 * halfDeg) : where === 'left' ? 0 : where === 'right' ? 1 : null
  const clamped = Math.min(HORIZON_TOP_DEG, Math.max(HORIZON_FLOOR_DEG, altitudeDeg))
  return { body, offDeg, altitudeDeg, where, up: altitudeDeg > 0, x, y: clamped / HORIZON_TOP_DEG }
}

export interface CamHorizon {
  facingDeg: number
  sun: HorizonBody
  moon: HorizonBody
}

/** The sun and the moon now, against a cam's view; null when the cam's facing is not recorded. */
export function camHorizon(facingDeg: number | null, at: Date, lat: number, lon: number): CamHorizon | null {
  if (facingDeg === null || !Number.isFinite(facingDeg)) return null
  const s = bodyPosition('sun', at, lat, lon)
  const m = bodyPosition('moon', at, lat, lon)
  return { facingDeg, sun: bodyInView('sun', facingDeg, s.azimuth, s.altitude), moon: bodyInView('moon', facingDeg, m.azimuth, m.altitude) }
}

const NAME: Record<Body, string> = { sun: 'Sun', moon: 'Moon' }

/** "Sun ahead, up" / "Moon behind the cam, down": the drawing said in words, for the screen reader and the test. */
export function bodyWords(b: HorizonBody): string {
  const where = b.where === 'ahead' ? 'in view' : b.where === 'behind' ? 'behind the cam' : `off to the ${b.where}`
  return `${NAME[b.body]} ${where}, ${b.up ? 'up' : 'below the horizon'}`
}

export const horizonWords = (h: CamHorizon): string => `${bodyWords(h.sun)} · ${bodyWords(h.moon)}`

/**
 * "Looks E, out to sea · toward the sunrise", or null when the facing is not recorded. 'sea' facings are the sea's
 * direction from the cam's beach, not a read lens (docs/cams.md), so they are said as out to sea. "Toward the
 * sunrise/sunset" only when today's sunrise or sunset bearing there (suncalc) is within TOWARD_SUN_EVENT_DEG.
 */
export function facingWords(facingDeg: number | null, facingIs: 'sea' | 'name' | 'lens' | null, at: Date, lat: number, lon: number): string | null {
  if (facingDeg === null || facingIs === null || !Number.isFinite(facingDeg)) return null
  const head = `Looks ${compassPoint(facingDeg)}${facingIs === 'sea' ? ', out to sea' : ''}`
  const arc = getSunArc(at, lat, lon)
  const rise = arc.sunrise === null ? Infinity : angleApart(facingDeg, arc.sunrise.azimuth)
  const set = arc.sunset === null ? Infinity : angleApart(facingDeg, arc.sunset.azimuth)
  const toward = Math.min(rise, set) > TOWARD_SUN_EVENT_DEG ? null : rise <= set ? 'toward the sunrise' : 'toward the sunset'
  return toward === null ? head : `${head} · ${toward}`
}
