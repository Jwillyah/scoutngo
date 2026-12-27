import type { SensorName } from './fov.ts'

export type BodyRole = 'video' | 'photo' | 'drone'

export interface Body {
  id: string
  name: string
  role: BodyRole
  /** Native sensor area of the body. A lens may force a smaller one. */
  sensor: SensorName
  /**
   * Pixels across the full sensor width, or null when not recorded.
   *
   * WHY THIS IS ON THE BODY AND NOT ON THE SENSOR. It was asked for on the
   * SENSORS table in fov.ts, and it cannot live there and be right: two full
   * frame bodies can be 7008 across and 6000 across (the a7 IV and a7 III),
   * so one pixel count per sensor FORMAT would be wrong for one of them. The
   * pitch that follows differs by 16 percent, and the pitch is half of the NPF
   * rule, so that error would land directly on the shutter time. SENSORS keeps
   * the physical dimensions, which really are a property of the format.
   *
   * NULL IS A REAL VALUE and means exactly "nobody has recorded this". It
   * makes npfForCamera return a reason naming the body rather than a number.
   * Nothing in this codebase may infer a pixel count from a sensor size, a
   * megapixel headline or another body.
   *
   * A CROP DOES NOT CHANGE THE PITCH, which is why there is no second field
   * for APS-C mode. The a7IV in crop reads a smaller rectangle of the same
   * photosites, so pixelPitchMicrons must be given the FULL sensor width and
   * this full-width count whatever mode the lens forces.
   */
  horizontalPixels: number | null
  /** Pixels down the full sensor height, or null. Same rules as above. */
  verticalPixels: number | null
  notes: string
}

export interface Lens {
  id: string
  name: string
  minFocalLength: number
  maxFocalLength: number
  /** Widest aperture, or null when not stated in the profile. */
  maxAperture: number | null
  /**
   * Bodies on which this lens forces a sensor area other than the body's native
   * one. The Sony 10-18 f4 triggers APS-C crop automatically on the a7IV.
   */
  forcesSensor: { bodyId: string; sensor: SensorName }[]
  /**
   * An APS-C lens: it only covers a crop circle, so it is cropped on every
   * body, not just on the one or two listed in forcesSensor.
   *
   * Separate from forcesSensor because they are different facts. forcesSensor
   * is "this full frame lens triggers a crop mode on that body"; this is "this
   * lens is not a full frame lens at all". A user adding their own glass knows
   * the second and cannot be expected to enumerate the first.
   */
  apscOnly?: boolean
  notes: string
}

/**
 * One fixed camera on a drone.
 *
 * THE AIR 3S IS NOT A ZOOM. It carries two separate cameras at two fixed focal
 * lengths, and the kit used to model it as a focal RANGE, which let the model
 * ask for 45mm on an aircraft that cannot produce 45mm. Each camera is its own
 * entry here, with one focal length and no range.
 *
 * `equiv35` is the 35mm equivalent, which is how DJI publish these. Field of view
 * is computed from it against a full frame sensor, because that is precisely what
 * "35mm equivalent" means: the focal length giving this angle of view on full
 * frame. That keeps drone optics on the same arithmetic as the ground lenses
 * instead of a second, parallel calculation. The check that it is right: DJI
 * quote 84 degrees for the wide camera and 35 for the tele, and computeFOV at 24
 * and 70 on full frame returns 84.1 and 34.4 diagonal. Pinned in kit.test.ts.
 */
export interface DroneCamera {
  id: string
  name: string
  /** 35mm equivalent focal length. The only focal length this camera has. */
  equiv35: number
  maxAperture: number
  /** The physical sensor, recorded from the spec sheet. NOT used by the FOV math. */
  sensorNote: string
  /** The manufacturer's published diagonal FOV, kept so the math can be checked. */
  publishedDiagonalFOV: number
}

export interface Drone {
  id: string
  name: string
  weightGrams: number
  cameras: DroneCamera[]
  notes: string
  /**
   * The manufacturer's published maximum wind speed resistance, in m/s.
   *
   * RECORDED FROM THE SPEC SHEET, the same way the camera figures are, and
   * NULL when it has not been confirmed. It is stated on screen beside a
   * measured gust and nothing more: not a verdict, not a go or no-go, exactly
   * like the Part 107 ceiling. Whether to fly is the operator's call.
   *
   * An unconfirmed limit is left null rather than guessed, because a wind
   * limit invented for an aircraft is the worst kind of confident wrong
   * answer: somebody could fly on it.
   */
  maxWindMps: number | null
  /** Where maxWindMps came from, so it can be checked. Empty when null. */
  maxWindSource: string
}

/*
 * Only `notes` is read anywhere (it seeds the free-text style on a first run).
 * The other fields are optional and kept so a stored or imported profile that
 * carries them reads back unchanged.
 */
export interface ShootingStyle {
  /** Roughly what share of ground time is spent on long glass, 0 to 1. */
  longGlassShareOfGroundTime?: number
  droneHeavy?: boolean
  rarelyShootsWide?: boolean
  deliverables?: {
    orientation: 'vertical' | 'horizontal'
    minSeconds: number
    maxSeconds: number
  }
  notes: string[]
}

export interface KitProfile {
  id: string
  name: string
  bodies: Body[]
  lenses: Lens[]
  drones: Drone[]
  style: ShootingStyle
}

/** Batch Polish, Section 4: every lens picker offers the whole kit, the bag's lenses first (it offered the bag's only). */
export function bagFirst<T extends { id: string }>(all: readonly T[], bagIds: readonly string[]): T[] {
  return [...all.filter((x) => bagIds.includes(x.id)), ...all.filter((x) => !bagIds.includes(x.id))]
}

/** Batch Polish, Section 4: the menu's Kit row, counts and the drone: "1 camera · 3 lenses · Mini 4 Pro". */
export function kitCounts(profile: KitProfile, droneIds: readonly string[]): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`
  const drone = profile.drones.find((d) => droneIds.includes(d.id)) ?? profile.drones[0] ?? null
  const parts = [profile.bodies.length > 0 ? n(profile.bodies.length, 'camera', 'cameras') : null, profile.lenses.length > 0 ? n(profile.lenses.length, 'lens', 'lenses') : null, drone === null ? null : drone.name.replace(/^DJI /, '')]
  return parts.filter((x): x is string => x !== null).join(' · ') || 'Nothing in the bag'
}

/**
 * THE KIT A NEW USER STARTS WITH: NOTHING (Batch SIMPLE-5, addendum 6, G1).
 *
 * This used to be one person's own bodies, lenses, drone and shooting style,
 * lifted from the brief, and every fresh install on scoutngo.com showed them
 * as the tester's own. A kit is the user's: they pick from the generic list
 * in kitCatalog.ts, add their own, import a file, or skip. With nothing in it
 * every screen says what it needs ("Add a camera to get lens picks") rather
 * than computing from somebody else's glass.
 *
 * A STORED KIT IS NOT TOUCHED. This only applies where localStorage has no
 * kit at all; reviveKitProfile brings a stored one back as it was.
 */
export const DEFAULT_KIT: KitProfile = {
  id: 'default',
  name: 'Your kit',
  bodies: [],
  lenses: [],
  drones: [],
  style: { notes: [] },
}

/** True when the kit has nothing in it at all: no body, no lens, no drone. */
export function kitIsEmpty(kit: KitProfile): boolean {
  return kit.bodies.length === 0 && kit.lenses.length === 0 && kit.drones.length === 0
}

/** The sensor area actually in use for a lens and body pairing. */
export function effectiveSensor(lens: Lens, body: Body): SensorName {
  const forced = lens.forcesSensor.find((f) => f.bodyId === body.id)
  return forced ? forced.sensor : body.sensor
}

/**
 * The sensor a lens will actually be shooting on, given the bodies in the kit.
 *
 * Positions no longer carry a body: which camera comes off the shoulder is a
 * decision made on the day, not something to plan. But the a7IV's forced APS-C
 * crop with the Sony 10-18 changes the field of view, and a field of view that is
 * wrong is a cone that is wrong. So bodies stay in the kit for exactly this: if a
 * body that forces a crop for this lens is in play, the crop applies.
 *
 * Conservative on purpose. If the a7IV is packed, the 10-18 is treated as cropped,
 * because planning the wider frame and then not getting it is the worse error.
 */
export function resolveSensor(lens: Lens, bodies: Body[]): SensorName {
  // An APS-C lens is cropped everywhere. No body in the bag changes that.
  /* plan2-12: on a Canon APS-C body it is Canon's smaller crop (src/core/fov.ts apscCanon). */
  if (lens.apscOnly === true) return bodies.some((b) => b.sensor === 'apscCanon') && !bodies.some((b) => b.sensor === 'apsc') ? 'apscCanon' : 'apsc'
  const forcing = bodies.find((body) =>
    lens.forcesSensor.some((f) => f.bodyId === body.id),
  )
  if (forcing !== undefined) return effectiveSensor(lens, forcing)
  return bodies[0]?.sensor ?? 'fullFrame'
}

/** Every drone camera across the drones that are actually coming. */
export function selectedDroneCameras(kit: KitProfile, droneIds: string[]): DroneCamera[] {
  return kit.drones.filter((d) => droneIds.includes(d.id)).flatMap((d) => d.cameras)
}

export function findDroneCamera(kit: KitProfile, cameraId: string): DroneCamera | undefined {
  return kit.drones.flatMap((d) => d.cameras).find((c) => c.id === cameraId)
}
