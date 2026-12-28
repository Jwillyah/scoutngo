/*
 * THE PLAN'S POSITIONS (PLAN A SHOOT v2, 3, board PS_Plan; patch plan2-34).
 * Where to stand, with which lens at which focal length, aimed which way, in
 * which light, for a plan's moment. ALL CODE: the model is never asked for
 * any of it (the one line "what the shot is" is code's too, from the role).
 *
 * THE TARGET. The spot's pier end, from the map's pier (src/core/planGround.ts
 * spotPier: the deck as OSM draws it, its end out over the sea). With no pier
 * near the spot there is no line-up; the positions stand on the waterline
 * nearest the spot and face the sun or the moon over the horizon.
 *
 * THE POSITIONS, in the order they are numbered:
 *
 *   1 line-up  the longest lens at its longest. Standing on the one beach
 *              point from which the pier end sits on the body's bearing at
 *              the best time (the moon or the sun CLEAR_ALTITUDE up, clear of
 *              the haze). The point is the first sand along the line from the
 *              pier end, away from the body, so the alignment is exact. As the
 *              body moves the point slides along the beach: worked out again
 *              SLIDE_MINUTES later, and the difference said.
 *   2 wide     the widest lens at its widest: the pier and the body in one
 *              frame, from the beach point where the pier end sits a third of
 *              the way across the frame from the body, at sunset (sunrise).
 *              With the body not up or not in any frame, the point that puts
 *              side light on the pier.
 *   3 mid      a 70-200 (or the lens the other two do not use) up to 200mm:
 *              people at the waterline with the body behind them, from the
 *              beach on the far side of the pier from position 1. Only with
 *              two lenses or more packed.
 *
 * ON THE BEACH. Every stand point is on the map's sand (OSM natural=beach,
 * the tiles' landcover class sand), not in the sea and not in a building; on
 * a coast the map has no sand for, just up from the mapped sea and not in a
 * building, and the position says which (`ground`). A line that reaches no
 * such point within REACH_M gives no position, and `notes` says why: a
 * position in the surf is worse than none.
 *
 * THE LIGHT on the subject from each position, at its best time, is the
 * planner's own classifier (src/core/lighting.ts classifyLighting): the sun
 * behind the camera is front light, across is side, ahead is back light, and
 * back light with the sun low (under SILHOUETTE_SUN_DEG) or down is a
 * silhouette.
 */
import { getMoonPosition } from 'suncalc'
import { centreFor } from './lineup.ts'
import { CLEAR_ALTITUDE } from './moonrisePlan.ts'
import { computeFOV, SENSORS, type SensorName } from './fov.ts'
import { bearingBetween, destinationPoint, distanceMeters, type LatLon } from './geo.ts'
import { resolveSensor, type Body, type Lens } from './kit.ts'
import { classifyLighting } from './lighting.ts'
import { groundTests, spotPier, type GroundTests, type PlanGround, type Pier } from './planGround.ts'
import { dayEvents, type DayEvents } from './shotMoments.ts'
import { momentDate, type PlanLight, type PlanMoment, type PlanPosition } from './shootPlan.ts'
import { bodyPosition, getSunPosition, normalizeBearing } from './sun.ts'

const MIN = 60_000
/** How far from the target a line is walked looking for the beach. */
export const REACH_M = 700
/** How far up from the sea the sand may start along a line. */
export const SAND_REACH_M = 80
/** Just up from the mapped sea, on a coast with no mapped sand. */
export const SHORE_STEP_M = 4
/** The line-up is worked out again this much later, for the slide. */
export const SLIDE_MINUTES = 5
/** Back light with the sun under this (or down) is a silhouette. */
export const SILHOUETTE_SUN_DEG = 10
/** How near and how far from the target a wide or mid position may stand. */
export const NEAR_M = 60
export const FAR_M = 400
/** Positions closer than this to each other are one position. */
export const APART_M = 40

export type PlanBody = 'sun' | 'moon'
/** 'long' is the line-up's lens with no pier to line up: on the body over the horizon. */
export type SpotRole = 'lineup' | 'long' | 'wide' | 'mid'

export interface PlanOptic {
  lensId: string
  lensName: string
  /** The body the lens goes on: the first packed one; null with none packed (the sensor is then the lens's own, full frame for most). */
  bodyName: string | null
  sensor: SensorName
  focalMm: number
  maxAperture: number | null
  hFOV: number
  vFOV: number
}

export interface PlanSpot {
  n: number
  role: SpotRole
  at: LatLon
  /** What the stand point was checked against: the map's sand, or just up from the mapped sea. */
  ground: 'sand' | 'shore'
  /** Where the camera points at the best time. */
  aimDeg: number
  aimsAt: 'target' | 'body'
  /** From the stand to the target, metres. */
  targetM: number
  bestAt: Date
  optic: PlanOptic | null
  light: PlanLight
  /** The line-up only: where the stand point is SLIDE_MINUTES later. */
  slide: { meters: number; bearing: number } | null
}

export interface PlanTarget {
  kind: 'pier-end' | 'horizon'
  /** The pier end; with no pier, the waterline nearest the spot. */
  at: LatLon
  pier: Pier | null
}

export interface ShootLayout {
  body: PlanBody
  date: string
  timeZone: string
  events: DayEvents
  /** The body CLEAR_ALTITUDE up: after it rises (a rise), before it sets (a set). Null when it does not get there that day. */
  clears: Date | null
  window: { from: Date; to: Date }
  target: PlanTarget | null
  spots: PlanSpot[]
  /** Why a position is missing, in words. */
  notes: string[]
}

export interface LayoutInput {
  moment: PlanMoment
  spot: { name: string; lat: number; lon: number }
  /** The map around the spot; null when its tiles could not be had (no positions then, and a note). */
  ground: PlanGround | null
  /** The beach's facing (src/lib/waterNear.ts oceanFacing); null inland or unknown. */
  facing: number | null
  /** The packed lenses and bodies (src/core/kitPick.ts packedLenses). */
  lenses: readonly Lens[]
  bodies: readonly Body[]
}

const usable = (d: Date | null | undefined): d is Date => d instanceof Date && !Number.isNaN(d.getTime())
const at = (t: number) => new Date(t)

/** Which body a moment is about. */
export function planBody(m: PlanMoment, lat: number, lon: number): PlanBody {
  if (m.kind === 'full-moonrise' || m.kind === 'full-moonset') return 'moon'
  if (m.kind !== 'custom') return 'sun'
  const sun = bodyPosition('sun', at(m.at), lat, lon).altitude
  return sun < -6 && bodyPosition('moon', at(m.at), lat, lon).altitude > 0 ? 'moon' : 'sun'
}

const isRise = (m: PlanMoment) => m.kind === 'full-moonrise' || m.kind === 'sunrise'
const isMorning = (m: PlanMoment, ev: DayEvents) => m.kind === 'full-moonset' || m.kind === 'sunrise' || (m.kind === 'custom' && ev.sunrise !== null && ev.sunset !== null && m.at < (ev.sunrise.getTime() + ev.sunset.getTime()) / 2)

/** The first minute from `from` the body is `deg` up (rising), or the last minute before `until` it still is (setting); within 6 hours. */
export function bodyAt(body: PlanBody, deg: number, edge: Date, rising: boolean, p: LatLon): Date | null {
  for (let i = 0; i <= 360; i += 1) {
    const t = at(edge.getTime() + (rising ? i : -i) * MIN)
    if (bodyPosition(body, t, p.lat, p.lon).altitude >= deg) return t
  }
  return null
}

/**
 * WHERE A LINE FROM THE TARGET REACHES THE BEACH: walked out from the target
 * along `bearing`, the first point out of the sea (the crossing found to a
 * metre), then on up the line to the first sand that is not in a building.
 * With no sand on the map here: SHORE_STEP_M up from the sea, not in a
 * building. Null when the line meets no such point within REACH_M.
 */
export function landfall(from: LatLon, bearing: number, t: GroundTests): { at: LatLon; ground: 'sand' | 'shore' } | null {
  const STEP = 5
  if (!t.sea(from)) return null
  let wet = 0
  let dry = -1
  for (let m = STEP; m <= REACH_M; m += STEP) {
    if (!t.sea(destinationPoint(from, bearing, m))) {
      dry = m
      break
    }
    wet = m
  }
  if (dry < 0) return null
  for (let i = 0; i < 4; i += 1) {
    const mid: number = (wet + dry) / 2
    if (t.sea(destinationPoint(from, bearing, mid))) wet = mid
    else dry = mid
  }
  if (!t.hasSand) {
    const p = destinationPoint(from, bearing, dry + SHORE_STEP_M)
    return t.sea(p) || t.building(p) ? null : { at: p, ground: 'shore' }
  }
  for (let m = dry; m <= dry + SAND_REACH_M; m += 2) {
    const p = destinationPoint(from, bearing, m)
    if (t.building(p)) return null
    if (t.sand(p) && !t.sea(p)) return { at: destinationPoint(from, bearing, m + 1), ground: 'sand' }
  }
  return null
}

/** The lens for a role from the packed ones, and the focal length it is planned at. */
function opticFor(role: SpotRole, lenses: readonly Lens[], bodies: readonly Body[], taken: ReadonlySet<string>): PlanOptic | null {
  if (lenses.length === 0) return null
  const longest = [...lenses].sort((a, b) => b.maxFocalLength - a.maxFocalLength)[0]
  const widest = [...lenses].sort((a, b) => a.minFocalLength - b.minFocalLength)[0]
  let lens: Lens
  let focal: number
  if (role === 'lineup' || role === 'long') [lens, focal] = [longest, longest.maxFocalLength]
  else if (role === 'wide') [lens, focal] = [widest, widest.minFocalLength]
  else {
    const tele = lenses.find((l) => l.minFocalLength <= 70 && l.maxFocalLength >= 200) ?? lenses.find((l) => !taken.has(l.id) && l.maxFocalLength >= 70) ?? lenses.find((l) => !taken.has(l.id)) ?? longest
    lens = tele
    focal = Math.max(tele.minFocalLength, Math.min(200, tele.maxFocalLength))
  }
  const sensor = resolveSensor(lens, [...bodies])
  const fov = computeFOV(focal, SENSORS[sensor])
  const body = lens.apscOnly === true ? (bodies.find((b) => b.sensor !== 'fullFrame') ?? bodies[0]) : bodies[0]
  return { lensId: lens.id, lensName: lens.name, bodyName: body?.name ?? null, sensor, focalMm: focal, maxAperture: lens.maxAperture, hFOV: fov.hFOV, vFOV: fov.vFOV }
}

/** The light on the subject for a camera pointing `aim` at `when`. */
export function lightFor(aim: number, when: Date, p: LatLon): PlanLight {
  const sun = getSunPosition(when, p.lat, p.lon)
  const read = classifyLighting({ shotType: 'framed', positionBearing: normalizeBearing(aim + 180), cameraBearing: aim }, sun)
  const c = read.shotType === 'framed' ? read.lighting.classification : 'side-lit'
  if (c === 'front-lit') return 'front'
  if (c === 'side-lit') return 'side'
  return sun.altitude < SILHOUETTE_SUN_DEG ? 'silhouette' : 'back'
}

/** Signed degrees from a to b, -180 to 180. */
const turn = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180

export function shootLayout(input: LayoutInput): ShootLayout {
  const { moment, spot } = input
  const p: LatLon = { lat: spot.lat, lon: spot.lon }
  const date = momentDate(moment)
  const ev = dayEvents(date, p.lat, p.lon, moment.timeZone)
  const body = planBody(moment, p.lat, p.lon)
  const morning = isMorning(moment, ev)
  const notes: string[] = []

  /* When: the body clear of the haze, and the window. */
  const rise = body === 'moon' ? (moment.kind === 'full-moonset' ? null : ev.moonrise) : ev.sunrise
  const set = body === 'moon' ? (moment.kind === 'full-moonset' ? ev.moonset : null) : ev.sunset
  const rising = body === 'moon' ? moment.kind !== 'full-moonset' : isRise(moment) || (moment.kind === 'custom' && morning)
  /*
   * CLEAR OF THE HAZE: the body's top edge CLEAR_ALTITUDE up, the same
   * convention its rise and set are read in (src/core/lineup.ts centreFor,
   * suncalc's apparent altitude; docs/failure-modes.md A). On 23 Dec at the
   * VB Pier the moon's centre is 1.65° up at 4:36 PM (the batch's table:
   * about 4:35); the centre at 2° would be 4:38 PM, measured minute by
   * minute in tests/planShoot23Dec.test.ts.
   */
  const clearDeg = centreFor(body, CLEAR_ALTITUDE)
  const clears = rising ? (usable(rise) ? bodyAt(body, clearDeg, rise, true, p) : null) : usable(set) ? bodyAt(body, clearDeg, set, false, p) : null
  const window = windowOf(moment, ev, clears)

  const target = (() => {
    if (input.ground === null) return null
    const t = groundTests(input.ground)
    const pier = spotPier(p, input.ground, t.sea, input.facing)
    return { t, pier }
  })()
  if (target === null) {
    notes.push('The map around the spot could not be loaded, so no positions were placed. Times and directions below are still worked out.')
    return { body, date, timeZone: moment.timeZone, events: ev, clears, window, target: null, spots: [], notes }
  }
  const { t, pier } = target
  const az = (when: Date) => bodyPosition(body, when, p.lat, p.lon).azimuth
  const alt = (when: Date) => bodyPosition(body, when, p.lat, p.lon).altitude
  const wideAt = usable(morning ? ev.sunrise : ev.sunset) ? (morning ? (ev.sunrise as Date) : (ev.sunset as Date)) : at(moment.at)
  const lineAt = clears ?? at(moment.at)
  const midAt = at(Math.min(window.to.getTime(), (clears ?? at(moment.at)).getTime() + 10 * MIN))
  const lensCount = input.lenses.length
  const taken = new Set<string>()
  const spots: PlanSpot[] = []
  const add = (role: SpotRole, stand: { at: LatLon; ground: 'sand' | 'shore' }, aimsAt: 'target' | 'body', aimTo: LatLon, when: Date, slide: PlanSpot['slide']) => {
    const optic = opticFor(role, input.lenses, input.bodies, taken)
    if (optic !== null) taken.add(optic.lensId)
    const aimDeg = aimsAt === 'target' ? bearingBetween(stand.at, aimTo) : az(when)
    spots.push({ n: spots.length + 1, role, at: stand.at, ground: stand.ground, aimDeg, aimsAt, targetM: distanceMeters(stand.at, aimTo), bestAt: when, optic, light: lightFor(aimDeg, when, stand.at), slide })
  }
  const apart = (q: LatLon) => spots.every((s) => distanceMeters(s.at, q) >= APART_M)

  if (pier === null) {
    /* No pier: the waterline nearest the spot, both lenses on the body. */
    const shore = nearestShore(p, input.facing, t)
    if (shore === null) {
      notes.push('No beach was found on the map near the spot, so no positions were placed.')
      return { body, date, timeZone: moment.timeZone, events: ev, clears, window, target: null, spots, notes }
    }
    notes.push('No pier on the map near the spot, so there is no line-up: both positions face the horizon.')
    add('long', shore.stand, 'body', shore.stand.at, lineAt, null)
    const along = input.facing === null ? null : landfall(destinationPoint(shore.sea, normalizeBearing(input.facing + 90), 60), normalizeBearing(input.facing + 180), t)
    if (along !== null && apart(along.at)) add('wide', along, 'body', along.at, wideAt, null)
    return { body, date, timeZone: moment.timeZone, events: ev, clears, window, target: { kind: 'horizon', at: shore.stand.at, pier: null }, spots, notes }
  }

  /* 1. The line-up: the pier end on the body's bearing, CLEAR_ALTITUDE up. */
  const behind = (when: Date) => normalizeBearing(az(when) + 180)
  const stand = alt(lineAt) > -1 ? landfall(pier.end, behind(lineAt), t) : null
  if (stand === null) notes.push(body === 'moon' ? 'From no beach point does the pier end sit in front of the moon at this time: the line from it runs out to sea or into the town.' : 'From no beach point does the pier end sit in front of the sun at this time: the line from it runs out to sea or into the town.')
  else {
    const later = landfall(pier.end, behind(at(lineAt.getTime() + SLIDE_MINUTES * MIN)), t)
    add('lineup', stand, 'target', pier.end, lineAt, later === null ? null : { meters: distanceMeters(stand.at, later.at), bearing: bearingBetween(stand.at, later.at) })
  }

  /* The beach around the pier, as lines out from its end every 2 degrees, landward. */
  const candidates: { at: LatLon; ground: 'sand' | 'shore'; d: number }[] = []
  const toLand = bearingBetween(pier.end, pier.base)
  for (let k = -84; k <= 84; k += 2) {
    const c = landfall(pier.end, normalizeBearing(toLand + k), t)
    if (c === null) continue
    const d = distanceMeters(c.at, pier.end)
    if (d >= NEAR_M && d <= FAR_M) candidates.push({ ...c, d })
  }

  /* 2. The wide: the pier end a third of the frame from the body, at sunset (sunrise). */
  const wideOptic = opticFor('wide', input.lenses, input.bodies, new Set())
  const wideH = wideOptic?.hFOV ?? 63
  const bodyUp = alt(wideAt) > -1 && alt(wideAt) < (wideOptic?.vFOV ?? 40) / 2
  const pickWide = () => {
    const free = candidates.filter((c) => apart(c.at))
    if (free.length === 0) return null
    if (bodyUp) {
      const inFrame = free.filter((c) => Math.abs(turn(bearingBetween(c.at, pier.end), az(wideAt))) <= wideH / 2 - 3)
      if (inFrame.length > 0) return inFrame.reduce((a, b) => (Math.abs(Math.abs(turn(bearingBetween(a.at, pier.end), az(wideAt))) - wideH / 3) <= Math.abs(Math.abs(turn(bearingBetween(b.at, pier.end), az(wideAt))) - wideH / 3) ? a : b))
    }
    const sunAz = getSunPosition(wideAt, p.lat, p.lon).azimuth
    return free.reduce((a, b) => (Math.abs(Math.abs(turn(bearingBetween(a.at, pier.end), sunAz)) - 90) <= Math.abs(Math.abs(turn(bearingBetween(b.at, pier.end), sunAz)) - 90) ? a : b))
  }
  const wide = pickWide()
  if (wide === null) notes.push('No second beach point near the pier was found on the map for the wide shot.')
  else add('wide', wide, 'target', pier.end, wideAt, null)

  /* 3. The mid: the far side of the pier from position 1, the body behind people at the waterline. */
  if (lensCount >= 2) {
    const first = spots[0]?.at ?? pier.base
    const side = (q: LatLon) => Math.sign(turn(toLand, bearingBetween(pier.end, q)))
    const far = candidates.filter((c) => apart(c.at) && side(c.at) !== side(first) && c.d >= 80 && c.d <= 300)
    const pool = far.length > 0 ? far : candidates.filter((c) => apart(c.at))
    if (pool.length > 0) {
      const pick = pool.reduce((a, b) => (Math.abs(a.d - 150) <= Math.abs(b.d - 150) ? a : b))
      add('mid', pick, alt(midAt) > -1 ? 'body' : 'target', pier.end, midAt, null)
    }
  }
  return { body, date, timeZone: moment.timeZone, events: ev, clears, window, target: { kind: 'pier-end', at: pier.end, pier }, spots, notes }
}

/** The window the plan covers: the header's span and the time bar's. */
export function windowOf(m: PlanMoment, ev: DayEvents, clears: Date | null): { from: Date; to: Date } {
  const t = at(m.at)
  const or = (d: Date | null, fallback: number) => (usable(d) ? d : at(fallback))
  switch (m.kind) {
    case 'full-moonrise':
      return { from: clears ?? t, to: or(ev.lastLight, m.at + 60 * MIN) }
    case 'full-moonset':
      return { from: or(ev.firstLight, m.at - 60 * MIN), to: t }
    case 'sunset':
    case 'golden':
      return { from: or(ev.goldenStarts, m.at - 60 * MIN), to: or(ev.lastLight, m.at + 30 * MIN) }
    case 'sunrise':
      return { from: or(ev.firstLight, m.at - 30 * MIN), to: clears ?? at(m.at + 30 * MIN) }
    case 'custom':
      return { from: at(m.at - 30 * MIN), to: at(m.at + 30 * MIN) }
  }
}

/** The waterline nearest a spot with no pier: out along the facing to the sea, then back to the sand. */
function nearestShore(p: LatLon, facing: number | null, t: GroundTests): { stand: { at: LatLon; ground: 'sand' | 'shore' }; sea: LatLon } | null {
  if (facing === null) return null
  for (let m = 0; m <= REACH_M; m += 10) {
    const q = destinationPoint(p, facing, m)
    if (t.sea(q)) {
      const sea = destinationPoint(q, facing, 20)
      const stand = landfall(sea, normalizeBearing(facing + 180), t)
      return stand === null ? null : { stand, sea }
    }
  }
  return null
}

/** The moon's apparent diameter at an instant, degrees (its distance from suncalc). */
export function moonDiameterDeg(when: Date, p: LatLon): number {
  const km = getMoonPosition(when, p.lat, p.lon).distance
  return (2 * Math.atan(1737.4 / km) * 180) / Math.PI
}

/** The positions as the plan stores them (src/core/shootPlan.ts). */
export function storedPositions(layout: ShootLayout): PlanPosition[] {
  return layout.spots.map((s) => ({ id: `p${s.n}-${s.role}`, n: s.n, at: s.at, opticId: s.optic?.lensId ?? null, focalMm: s.optic?.focalMm ?? null, aimDeg: Math.round(s.aimDeg * 10) / 10, light: s.light }))
}
