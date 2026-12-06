/*
 * A GENERIC KIT FOR TESTS (Batch SIMPLE-5, addendum 6, G1).
 *
 * The tests used to lean on DEFAULT_KIT, which was one person's own gear and
 * shooting style. DEFAULT_KIT is empty now, and a test that needs gear says
 * so by importing this. Nobody's kit: two generic full-frame bodies, generic
 * glass named by focal range, and the Mavic 3 Pro from the generic catalog.
 *
 * WHAT EACH PIECE IS FOR, so a test can pick one by role:
 *   ff-video      a full-frame body that a lens forces into APS-C crop
 *   ff-photo      a full-frame body nothing forces
 *   zoom-28-75    an everyday zoom with a recorded aperture
 *   prime-30      a prime with NO recorded aperture (the NPF reason path)
 *   zoom-70-200   a tele zoom
 *   zoom-200-600  long glass, no recorded aperture
 *   zoom-10-18    a wide zoom that forces crop on ff-video
 *   dji-mavic-3-pro  an aircraft of three fixed cameras, 24, 70 and 166mm
 *
 * Only ever imported by tests; nothing under src/ that ships may import it.
 */
import type { KitProfile } from '../core/kit.ts'
import { CATALOG_DRONES } from '../core/kitCatalog.ts'

const MAVIC = CATALOG_DRONES.find((d) => d.id === 'dji-mavic-3-pro')
if (MAVIC === undefined) throw new Error('the catalog lost the Mavic 3 Pro')

export const TEST_KIT: KitProfile = {
  id: 'test',
  name: 'Test kit',
  bodies: [
    { id: 'ff-video', name: 'Full-frame video body', role: 'video', sensor: 'fullFrame', horizontalPixels: 7008, verticalPixels: 4672, notes: '' },
    { id: 'ff-photo', name: 'Full-frame photo body', role: 'photo', sensor: 'fullFrame', horizontalPixels: 6000, verticalPixels: 4000, notes: '' },
  ],
  lenses: [
    { id: 'zoom-28-75', name: '28-75mm f2.8', minFocalLength: 28, maxFocalLength: 75, maxAperture: 2.8, forcesSensor: [], notes: '' },
    { id: 'prime-30', name: '30mm prime', minFocalLength: 30, maxFocalLength: 30, maxAperture: null, forcesSensor: [], notes: '' },
    { id: 'zoom-70-200', name: '70-200mm f2.8', minFocalLength: 70, maxFocalLength: 200, maxAperture: 2.8, forcesSensor: [], notes: '' },
    { id: 'zoom-200-600', name: '200-600mm', minFocalLength: 200, maxFocalLength: 600, maxAperture: null, forcesSensor: [], notes: '' },
    { id: 'zoom-10-18', name: '10-18mm f4', minFocalLength: 10, maxFocalLength: 18, maxAperture: 4, forcesSensor: [{ bodyId: 'ff-video', sensor: 'apsc' }], notes: '' },
  ],
  drones: [structuredClone(MAVIC)],
  style: { notes: ['A test style note.'] },
}
