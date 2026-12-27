/*
 * THE PICK LIST (PLAN A SHOOT v2, 1, board PS_Kit; patch plan2-12).
 *
 * "What's coming with you?" › Pick from the list. Product data only: common
 * Sony, Canon, Nikon and Fuji bodies and lenses, and DJI drones. Nothing here
 * is anybody's kit. A user's own kit is what they pick, add or import, kept on
 * the phone (src/lib/kitSelection.ts KIT_PROFILE_STORAGE_KEY). The personal
 * kit file lives in docs/private (gitignored) and is never read into the app.
 *
 * WHAT IS RECORDED AND WHAT IS NOT.
 *   - `sensorMm` is the maker's published sensor size. The field of view is
 *     computed from the sensor FORMAT it belongs to (src/core/fov.ts SENSORS),
 *     and tests/kitPickList.test.ts holds every body within 2% of its format,
 *     so the size here and the size the arithmetic uses cannot drift apart.
 *   - Pixel counts are given only for the three Sony bodies whose counts were
 *     read and recorded before (src/core/kitCatalog.ts, 18 and 25 Oct). Every
 *     other body says null, so the NPF line names the body instead of
 *     borrowing a number (src/core/exposure.ts).
 *   - A lens is its focal range and widest aperture, by its maker's name.
 *     `apscOnly` marks glass that only covers an APS-C circle.
 *   - Drones: the three already recorded with their published wind rating
 *     and source (kitCatalog.ts, read 6 Dec) come from there; the others have
 *     no wind rating recorded and say null, never a guess.
 */
import type { SensorSize } from '../core/fov.ts'
import { CATALOG_DRONES } from '../core/kitCatalog.ts'
import type { Drone } from '../core/kit.ts'

export type PickBrand = 'Sony' | 'Canon' | 'Nikon' | 'Fuji' | 'DJI'

export interface PickBody {
  id: string
  brand: PickBrand
  name: string
  /** The published sensor size, mm. */
  sensorMm: SensorSize
  /** Recorded pixel counts, or null where nobody recorded them. */
  pixels: { h: number; v: number } | null
}

export interface PickLens {
  id: string
  brand: PickBrand
  name: string
  minMm: number
  maxMm: number
  /** Widest aperture at the short end. */
  aperture: number
  apscOnly: boolean
}

const FF = { w: 35.9, h: 23.9 }
const SONY_APSC = { w: 23.5, h: 15.6 }
const CANON_APSC = { w: 22.3, h: 14.9 }
const NIKON_DX = { w: 23.5, h: 15.7 }
const FUJI_X = { w: 23.5, h: 15.6 }

const body = (id: string, brand: PickBrand, name: string, sensorMm: SensorSize, pixels: { h: number; v: number } | null = null): PickBody => ({ id, brand, name, sensorMm, pixels })

export const PICK_BODIES: readonly PickBody[] = [
  /* The three counts recorded in src/core/kitCatalog.ts. */
  body('sony-a7iv', 'Sony', 'Sony a7 IV', FF, { h: 7008, v: 4672 }),
  body('sony-a7iii', 'Sony', 'Sony a7 III', { w: 35.6, h: 23.8 }, { h: 6000, v: 4000 }),
  body('sony-a7rv', 'Sony', 'Sony a7R V', { w: 35.7, h: 23.8 }),
  body('sony-a7cii', 'Sony', 'Sony a7C II', FF),
  body('sony-a7siii', 'Sony', 'Sony a7S III', { w: 35.6, h: 23.8 }),
  body('sony-a6700', 'Sony', 'Sony a6700', { w: 23.3, h: 15.5 }),
  body('sony-a6400', 'Sony', 'Sony a6400', SONY_APSC),
  body('sony-a6300', 'Sony', 'Sony a6300', SONY_APSC, { h: 6000, v: 4000 }),
  body('canon-r5', 'Canon', 'Canon EOS R5', { w: 36, h: 24 }),
  body('canon-r6ii', 'Canon', 'Canon EOS R6 Mark II', FF),
  body('canon-r8', 'Canon', 'Canon EOS R8', FF),
  body('canon-rp', 'Canon', 'Canon EOS RP', { w: 35.9, h: 24 }),
  body('canon-r7', 'Canon', 'Canon EOS R7', { w: 22.3, h: 14.8 }),
  body('canon-r10', 'Canon', 'Canon EOS R10', CANON_APSC),
  body('canon-r50', 'Canon', 'Canon EOS R50', CANON_APSC),
  body('nikon-z8', 'Nikon', 'Nikon Z8', FF),
  body('nikon-z9', 'Nikon', 'Nikon Z9', FF),
  body('nikon-z6iii', 'Nikon', 'Nikon Z6 III', FF),
  body('nikon-z7ii', 'Nikon', 'Nikon Z7 II', FF),
  body('nikon-z5', 'Nikon', 'Nikon Z5', { w: 35.9, h: 24 }),
  body('nikon-zf', 'Nikon', 'Nikon Zf', FF),
  body('nikon-z50', 'Nikon', 'Nikon Z50', NIKON_DX),
  body('nikon-zfc', 'Nikon', 'Nikon Z fc', NIKON_DX),
  body('fuji-xt5', 'Fuji', 'Fujifilm X-T5', FUJI_X),
  body('fuji-xt4', 'Fuji', 'Fujifilm X-T4', FUJI_X),
  body('fuji-xh2', 'Fuji', 'Fujifilm X-H2', FUJI_X),
  body('fuji-xs20', 'Fuji', 'Fujifilm X-S20', FUJI_X),
  body('fuji-xt30ii', 'Fuji', 'Fujifilm X-T30 II', FUJI_X),
]

const lens = (id: string, brand: PickBrand, name: string, minMm: number, maxMm: number, aperture: number, apscOnly = false): PickLens => ({ id, brand, name, minMm, maxMm, aperture, apscOnly })

export const PICK_LENSES: readonly PickLens[] = [
  lens('sony-fe-16-35-f4', 'Sony', 'Sony FE 16-35mm f/4', 16, 35, 4),
  lens('sony-fe-20-f1.8', 'Sony', 'Sony FE 20mm f/1.8 G', 20, 20, 1.8),
  lens('sony-fe-24-70-f2.8', 'Sony', 'Sony FE 24-70mm f/2.8 GM II', 24, 70, 2.8),
  lens('sony-fe-24-105-f4', 'Sony', 'Sony FE 24-105mm f/4 G', 24, 105, 4),
  lens('sony-fe-70-200-f2.8', 'Sony', 'Sony FE 70-200mm f/2.8 GM II', 70, 200, 2.8),
  lens('sony-fe-100-400', 'Sony', 'Sony FE 100-400mm f/4.5-5.6 GM', 100, 400, 4.5),
  lens('sony-fe-200-600', 'Sony', 'Sony FE 200-600mm f/5.6-6.3 G', 200, 600, 5.6),
  lens('sony-fe-85-f1.8', 'Sony', 'Sony FE 85mm f/1.8', 85, 85, 1.8),
  lens('sony-e-10-18-f4', 'Sony', 'Sony E 10-18mm f/4 (APS-C)', 10, 18, 4, true),
  lens('sony-e-18-135', 'Sony', 'Sony E 18-135mm f/3.5-5.6 (APS-C)', 18, 135, 3.5, true),
  lens('sony-e-70-350', 'Sony', 'Sony E 70-350mm f/4.5-6.3 G (APS-C)', 70, 350, 4.5, true),
  lens('canon-rf-15-35-f2.8', 'Canon', 'Canon RF 15-35mm f/2.8L', 15, 35, 2.8),
  lens('canon-rf-24-70-f2.8', 'Canon', 'Canon RF 24-70mm f/2.8L', 24, 70, 2.8),
  lens('canon-rf-24-105-f4', 'Canon', 'Canon RF 24-105mm f/4L', 24, 105, 4),
  lens('canon-rf-70-200-f2.8', 'Canon', 'Canon RF 70-200mm f/2.8L', 70, 200, 2.8),
  lens('canon-rf-100-400', 'Canon', 'Canon RF 100-400mm f/5.6-8', 100, 400, 5.6),
  lens('canon-rf-100-500', 'Canon', 'Canon RF 100-500mm f/4.5-7.1L', 100, 500, 4.5),
  lens('canon-rf-50-f1.8', 'Canon', 'Canon RF 50mm f/1.8', 50, 50, 1.8),
  lens('canon-rfs-10-18', 'Canon', 'Canon RF-S 10-18mm f/4.5-6.3 (APS-C)', 10, 18, 4.5, true),
  lens('canon-rfs-18-150', 'Canon', 'Canon RF-S 18-150mm f/3.5-6.3 (APS-C)', 18, 150, 3.5, true),
  lens('nikon-z-14-30-f4', 'Nikon', 'Nikon Z 14-30mm f/4 S', 14, 30, 4),
  lens('nikon-z-24-70-f2.8', 'Nikon', 'Nikon Z 24-70mm f/2.8 S', 24, 70, 2.8),
  lens('nikon-z-24-120-f4', 'Nikon', 'Nikon Z 24-120mm f/4 S', 24, 120, 4),
  lens('nikon-z-70-200-f2.8', 'Nikon', 'Nikon Z 70-200mm f/2.8 VR S', 70, 200, 2.8),
  lens('nikon-z-100-400', 'Nikon', 'Nikon Z 100-400mm f/4.5-5.6 VR S', 100, 400, 4.5),
  lens('nikon-z-180-600', 'Nikon', 'Nikon Z 180-600mm f/5.6-6.3 VR', 180, 600, 5.6),
  lens('nikon-z-50-f1.8', 'Nikon', 'Nikon Z 50mm f/1.8 S', 50, 50, 1.8),
  lens('nikon-zdx-16-50', 'Nikon', 'Nikon Z DX 16-50mm f/3.5-6.3 (APS-C)', 16, 50, 3.5, true),
  lens('nikon-zdx-50-250', 'Nikon', 'Nikon Z DX 50-250mm f/4.5-6.3 (APS-C)', 50, 250, 4.5, true),
  lens('fuji-xf-10-24-f4', 'Fuji', 'Fujifilm XF 10-24mm f/4', 10, 24, 4, true),
  lens('fuji-xf-16-55-f2.8', 'Fuji', 'Fujifilm XF 16-55mm f/2.8', 16, 55, 2.8, true),
  lens('fuji-xf-18-55', 'Fuji', 'Fujifilm XF 18-55mm f/2.8-4', 18, 55, 2.8, true),
  lens('fuji-xf-50-140-f2.8', 'Fuji', 'Fujifilm XF 50-140mm f/2.8', 50, 140, 2.8, true),
  lens('fuji-xf-70-300', 'Fuji', 'Fujifilm XF 70-300mm f/4-5.6', 70, 300, 4, true),
  lens('fuji-xf-100-400', 'Fuji', 'Fujifilm XF 100-400mm f/4.5-5.6', 100, 400, 4.5, true),
  lens('fuji-xf-150-600', 'Fuji', 'Fujifilm XF 150-600mm f/5.6-8', 150, 600, 5.6, true),
  lens('fuji-xf-23-f1.4', 'Fuji', 'Fujifilm XF 23mm f/1.4', 23, 23, 1.4, true),
  lens('fuji-xf-56-f1.2', 'Fuji', 'Fujifilm XF 56mm f/1.2', 56, 56, 1.2, true),
]

/**
 * DJI drones: the three recorded in kitCatalog.ts (one source: the same
 * objects), and two more with their cameras' 35mm equivalents and published
 * diagonal FOV, wind rating not recorded (null).
 */
export const PICK_DRONES: readonly Drone[] = [
  ...CATALOG_DRONES,
  {
    id: 'dji-mini-3',
    name: 'DJI Mini 3',
    weightGrams: 249,
    maxWindMps: null,
    maxWindSource: '',
    cameras: [{ id: 'mini-3-wide', name: 'Mini 3', equiv35: 24, maxAperture: 1.7, sensorNote: '1/1.3-inch', publishedDiagonalFOV: 82.1 }],
    notes: 'One fixed camera, 24mm equivalent.',
  },
  {
    id: 'dji-air-3',
    name: 'DJI Air 3',
    weightGrams: 720,
    maxWindMps: null,
    maxWindSource: '',
    cameras: [
      { id: 'air-3-wide', name: 'Air 3 wide', equiv35: 24, maxAperture: 1.7, sensorNote: '1/1.3-inch', publishedDiagonalFOV: 82 },
      { id: 'air-3-tele', name: 'Air 3 tele', equiv35: 70, maxAperture: 2.8, sensorNote: '1/1.3-inch', publishedDiagonalFOV: 35 },
    ],
    notes: 'Two fixed cameras, 24mm and 70mm equivalent. Not a zoom.',
  },
]

export const PICK_BRANDS: readonly PickBrand[] = ['Sony', 'Canon', 'Nikon', 'Fuji']
