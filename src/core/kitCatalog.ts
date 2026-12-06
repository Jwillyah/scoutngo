/*
 * THE GENERIC LIST A NEW KIT IS PICKED FROM (Batch SIMPLE-5, addendum 6, G1).
 *
 * A new user's kit is EMPTY (DEFAULT_KIT in kit.ts). The first time they open
 * Kit they pick from this list, or skip it. Nothing here is anybody's: it is
 * product data, a few common bodies, focal ranges any maker sells, and drones
 * with their published specifications. Picking an entry copies it into the
 * user's own kit on this device, where it can be removed like anything added
 * by hand.
 *
 * NOTHING INVENTED. A pixel count is only filled in where a specification was
 * read and recorded (the three Sony bodies, read 2026-10-18 and 2026-10-25,
 * cross-checked against the published pixel pitch); every other body says
 * null, which makes the NPF line name the body instead of giving a number.
 * Lenses are named by what they are (focal range and widest aperture) and
 * carry nothing else. A drone's wind rating is the manufacturer's published
 * figure with its source, read 2026-12-06 from DJI's own specification pages.
 */
import type { Body, Drone, Lens } from './kit.ts'

export const CATALOG_BODIES: readonly Body[] = [
  /* 7008 x 4672 on 35.9 x 23.9 mm: Imaging Resource's ILCE-7M4 specification, read 2026-10-18. */
  { id: 'sony-a7iv', name: 'Sony a7 IV', role: 'video', sensor: 'fullFrame', horizontalPixels: 7008, verticalPixels: 4672, notes: '' },
  /* 6000 x 4000 on 35.6 x 23.8 mm: Wikipedia's ILCE-7M3 specification table, read 2026-10-25. */
  { id: 'sony-a7iii', name: 'Sony a7 III', role: 'photo', sensor: 'fullFrame', horizontalPixels: 6000, verticalPixels: 4000, notes: '' },
  /* 6000 x 4000 on 23.5 x 15.6 mm: Wikipedia's Sony a6300 specification table, read 2026-10-25. */
  { id: 'sony-a6300', name: 'Sony a6300', role: 'photo', sensor: 'apsc', horizontalPixels: 6000, verticalPixels: 4000, notes: '' },
  { id: 'other-full-frame', name: 'Full-frame camera', role: 'photo', sensor: 'fullFrame', horizontalPixels: null, verticalPixels: null, notes: '' },
  { id: 'other-apsc', name: 'APS-C camera', role: 'photo', sensor: 'apsc', horizontalPixels: null, verticalPixels: null, notes: '' },
]

const lens = (id: string, name: string, min: number, max: number, aperture: number, apscOnly = false): Lens => ({
  id,
  name,
  minFocalLength: min,
  maxFocalLength: max,
  maxAperture: aperture,
  forcesSensor: [],
  ...(apscOnly ? { apscOnly: true } : {}),
  notes: '',
})

export const CATALOG_LENSES: readonly Lens[] = [
  lens('zoom-16-35-f4', '16-35mm f/4', 16, 35, 4),
  lens('zoom-24-70-f2.8', '24-70mm f/2.8', 24, 70, 2.8),
  lens('zoom-70-200-f2.8', '70-200mm f/2.8', 70, 200, 2.8),
  lens('zoom-100-400', '100-400mm f/4.5-5.6', 100, 400, 4.5),
  lens('zoom-200-600', '200-600mm f/5.6-6.3', 200, 600, 5.6),
  lens('prime-35-f1.8', '35mm f/1.8', 35, 35, 1.8),
  lens('prime-50-f1.8', '50mm f/1.8', 50, 50, 1.8),
  lens('prime-85-f1.8', '85mm f/1.8', 85, 85, 1.8),
  lens('apsc-10-18-f4', '10-18mm f/4 (APS-C)', 10, 18, 4, true),
]

export const CATALOG_DRONES: readonly Drone[] = [
  {
    id: 'dji-mini-4-pro',
    name: 'DJI Mini 4 Pro',
    /* DJI publish "< 249 g"; 249 is the bound, which is the figure the FAA line turns on. */
    weightGrams: 249,
    maxWindMps: 10.7,
    maxWindSource: 'DJI published specs, dji.com/mini-4-pro/specs',
    cameras: [{ id: 'mini-4-pro-wide', name: 'Mini 4 Pro', equiv35: 24, maxAperture: 1.7, sensorNote: '1/1.3-inch', publishedDiagonalFOV: 82.1 }],
    notes: 'One fixed camera, 24mm equivalent.',
  },
  {
    id: 'dji-air-3s',
    name: 'DJI Air 3S',
    weightGrams: 724,
    /* "Max Wind Speed Resistance 12 m/s", DJI's published specification page for the Air 3S. */
    maxWindMps: 12,
    maxWindSource: 'DJI published specs, dji.com/air-3s/specs',
    cameras: [
      { id: 'air-3s-wide', name: 'Air 3S wide', equiv35: 24, maxAperture: 1.8, sensorNote: '1-inch', publishedDiagonalFOV: 84 },
      { id: 'air-3s-tele', name: 'Air 3S tele', equiv35: 70, maxAperture: 2.8, sensorNote: '1/1.3-inch', publishedDiagonalFOV: 35 },
    ],
    notes: 'Two fixed cameras, 24mm and 70mm equivalent. Not a zoom.',
  },
  {
    id: 'dji-mavic-3-pro',
    name: 'DJI Mavic 3 Pro',
    weightGrams: 958,
    maxWindMps: 12,
    maxWindSource: 'DJI published specs, dji.com/mavic-3-pro/specs',
    cameras: [
      { id: 'mavic-3-pro-wide', name: 'Mavic 3 Pro wide', equiv35: 24, maxAperture: 2.8, sensorNote: '4/3', publishedDiagonalFOV: 84 },
      { id: 'mavic-3-pro-mid', name: 'Mavic 3 Pro 70mm', equiv35: 70, maxAperture: 2.8, sensorNote: '1/1.3-inch', publishedDiagonalFOV: 35 },
      { id: 'mavic-3-pro-tele', name: 'Mavic 3 Pro tele', equiv35: 166, maxAperture: 3.4, sensorNote: '1/2-inch', publishedDiagonalFOV: 15 },
    ],
    notes: 'Three fixed cameras, 24, 70 and 166mm equivalent. Not a zoom.',
  },
]

export interface CatalogPick {
  bodyIds: readonly string[]
  lensIds: readonly string[]
  droneIds: readonly string[]
}

/**
 * The picked catalog entries added to a kit, copies and not references, and
 * nothing the kit already has (by id) added twice. Pure.
 */
export function addFromCatalog<K extends { bodies: Body[]; lenses: Lens[]; drones: Drone[] }>(kit: K, pick: CatalogPick): K {
  const fresh = <T extends { id: string }>(have: readonly T[], from: readonly T[], ids: readonly string[]): T[] =>
    from.filter((x) => ids.includes(x.id) && !have.some((h) => h.id === x.id)).map((x) => structuredClone(x))
  return {
    ...kit,
    bodies: [...kit.bodies, ...fresh(kit.bodies, CATALOG_BODIES, pick.bodyIds)],
    lenses: [...kit.lenses, ...fresh(kit.lenses, CATALOG_LENSES, pick.lensIds)],
    drones: [...kit.drones, ...fresh(kit.drones, CATALOG_DRONES, pick.droneIds)],
  }
}
