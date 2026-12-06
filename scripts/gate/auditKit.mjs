/*
 * THE KIT THE AUDITS' TESTER HAS SET UP (Batch SIMPLE-5, addendum 6, G1).
 *
 * The app's default kit used to be one person's, and every audit leaned on it
 * without saying so: a share link naming `dji-air-3s` found that drone because
 * the shipped kit had it. The default is empty now. The audits are a tester
 * who has picked a kit from the generic list, so each browser context starts
 * with this one stored, unless the page already has a kit. Generic catalog
 * entries only (src/core/kitCatalog.ts), nobody's own gear or notes.
 *
 * The drone is the catalog's DJI Air 3S, whose id is the one the audits' share
 * links have always named, and whose published 12 m/s rating the wind audit
 * reads back.
 */
import { CATALOG_BODIES, CATALOG_DRONES, CATALOG_LENSES } from '../../src/core/kitCatalog.ts'

const pick = (list, ids) => ids.map((id) => {
  const found = list.find((x) => x.id === id)
  if (found === undefined) throw new Error(`audit kit: the catalog has no ${id}`)
  return found
})

export const AUDIT_KIT = {
  id: 'audit',
  name: 'Audit kit',
  bodies: pick(CATALOG_BODIES, ['sony-a7iv', 'other-apsc']),
  lenses: pick(CATALOG_LENSES, ['zoom-24-70-f2.8', 'zoom-70-200-f2.8', 'zoom-200-600', 'apsc-10-18-f4']),
  drones: pick(CATALOG_DRONES, ['dji-air-3s']),
  style: { notes: [] },
}

export const AUDIT_SELECTION = {
  bodyIds: AUDIT_KIT.bodies.map((b) => b.id),
  lensIds: AUDIT_KIT.lenses.map((l) => l.id),
  droneIds: AUDIT_KIT.drones.map((d) => d.id),
  styleNotes: '',
}

/**
 * The init script: stores the audit kit where the page has none. Runs in the
 * page, so it takes the kit as its argument. `scoutngo.kitStart.v1` is left
 * alone: with a kit stored, Kit opens on the kit, not the first-run list.
 */
export function seedAuditKit([profile, selection]) {
  try {
    if (localStorage.getItem('scoutngo.kitProfile.v1') === null) {
      localStorage.setItem('scoutngo.kitProfile.v1', JSON.stringify(profile))
      if (localStorage.getItem('scoutngo.kit.v1') === null) localStorage.setItem('scoutngo.kit.v1', JSON.stringify(selection))
    }
  } catch {
    /* about:blank */
  }
}

/*
 * The same, as an expression for the audits that drive Chrome over CDP
 * (scripts/preflight.mjs) rather than through playwright.mjs: they clear
 * storage themselves, so they run this after the clear, before the reload.
 */
export const AUDIT_KIT_SEED_JS = `(${seedAuditKit.toString()})(${JSON.stringify([AUDIT_KIT, AUDIT_SELECTION])}), 'seeded'`
