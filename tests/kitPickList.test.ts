import { describe, expect, it } from 'vitest'
import { PICK_BODIES, PICK_BRANDS, PICK_DRONES, PICK_LENSES } from '../src/data/kitPickList.ts'
import { CATALOG_DRONES } from '../src/core/kitCatalog.ts'
import { SENSORS, computeFOV } from '../src/core/fov.ts'
import { DEFAULT_KIT, resolveSensor } from '../src/core/kit.ts'
import { addPick, bodyOf, kitAskDue, kitSummary, lensOf, packNew, pickList, removeItem, sensorFormat, setPacking, type KitState } from '../src/core/kitPick.ts'
import { addLens } from '../src/core/kitEdit.ts'
import { readKitFile } from '../src/lib/kitImport.ts'
import { buildScoutFile } from '../src/lib/scoutFile.ts'
import { reviveKitProfile } from '../src/lib/kitSelection.ts'

/*
 * PLAN A SHOOT v2, 1 (plan2-12): the pick list the public app ships, and the
 * kit's pure moves. The list is product data: four makers' bodies and
 * lenses and DJI's drones, each body's published sensor size within 2% of the
 * format the field of view is worked from (one fact, not two).
 */
const EMPTY: KitState = { profile: DEFAULT_KIT, bag: { bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' } }

describe('the pick list', () => {
  it('has Sony, Canon, Nikon and Fuji bodies and lenses, and DJI drones', () => {
    for (const brand of PICK_BRANDS) {
      expect(PICK_BODIES.filter((b) => b.brand === brand).length).toBeGreaterThanOrEqual(4)
      expect(PICK_LENSES.filter((l) => l.brand === brand).length).toBeGreaterThanOrEqual(6)
    }
    expect(PICK_DRONES.length).toBeGreaterThanOrEqual(3)
    for (const d of PICK_DRONES) expect(d.name).toMatch(/^DJI /)
  })

  it('every body sits on its format: published size within 2% of the size the arithmetic uses', () => {
    for (const b of PICK_BODIES) {
      const f = SENSORS[sensorFormat(b.sensorMm)]
      expect(Math.abs(f.w - b.sensorMm.w) / f.w, b.name).toBeLessThanOrEqual(0.02)
      expect(Math.abs(f.h - b.sensorMm.h) / f.h, b.name).toBeLessThanOrEqual(0.02)
    }
    /* Canon's APS-C is its own (1.6x), the rest 1.5x. */
    expect(bodyOf(PICK_BODIES.find((b) => b.id === 'canon-r7')!).sensor).toBe('apscCanon')
    expect(bodyOf(PICK_BODIES.find((b) => b.id === 'fuji-xt5')!).sensor).toBe('apsc')
    expect(bodyOf(PICK_BODIES.find((b) => b.id === 'nikon-z8')!).sensor).toBe('fullFrame')
  })

  it('every lens has a real range; ids are unique and never another catalog’s', () => {
    for (const l of PICK_LENSES) {
      expect(l.minMm).toBeGreaterThan(0)
      expect(l.maxMm).toBeGreaterThanOrEqual(l.minMm)
      expect(l.aperture).toBeGreaterThan(0)
    }
    const ids = [...PICK_BODIES, ...PICK_LENSES, ...PICK_DRONES].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
    /* The recorded drones are the same objects as the old catalog's: one source. */
    for (const d of CATALOG_DRONES) expect(PICK_DRONES).toContain(d)
  })

  it('pixel counts only where recorded; a new drone has no invented wind rating', () => {
    expect(PICK_BODIES.filter((b) => b.pixels !== null).map((b) => b.id).sort()).toEqual(['sony-a6300', 'sony-a7iii', 'sony-a7iv'])
    for (const d of PICK_DRONES.filter((x) => !CATALOG_DRONES.includes(x))) expect(d.maxWindMps).toBeNull()
  })

  it('an APS-C lens on a Canon APS-C body uses Canon’s crop', () => {
    const r7 = bodyOf(PICK_BODIES.find((b) => b.id === 'canon-r7')!)
    const lens = lensOf(PICK_LENSES.find((l) => l.id === 'canon-rfs-18-150')!)
    expect(resolveSensor(lens, [r7])).toBe('apscCanon')
    expect(computeFOV(18, SENSORS.apscCanon).hFOV).toBeLessThan(computeFOV(18, SENSORS.apsc).hFOV)
  })

  it('lists a maker’s entries with their sizes', () => {
    expect(pickList('body', 'Nikon').map((x) => x.name)).toContain('Nikon Z8')
    expect(pickList('lens', 'Fuji').every((x) => /^Fujifilm /.test(x.name))).toBe(true)
    expect(pickList('drone', 'DJI').map((x) => x.id)).toContain('dji-mini-4-pro')
  })
})

describe('the kit, once', () => {
  it('a pick goes into the kit and the bag, once', () => {
    const once = addPick(EMPTY, 'lens', 'sony-fe-70-200-f2.8')
    const twice = addPick(once, 'lens', 'sony-fe-70-200-f2.8')
    expect(twice.profile.lenses).toHaveLength(1)
    expect(twice.bag.lensIds).toEqual(['sony-fe-70-200-f2.8'])
    expect(addPick(EMPTY, 'lens', 'no-such-lens')).toBe(EMPTY)
  })

  it('not packing keeps the lens owned and out of the bag; remove takes it out of both', () => {
    const k = addPick(EMPTY, 'lens', 'nikon-z-24-70-f2.8')
    const out = { ...k, bag: setPacking(k.bag, 'lens', 'nikon-z-24-70-f2.8', false) }
    expect(out.profile.lenses).toHaveLength(1)
    expect(out.bag.lensIds).toEqual([])
    expect(kitSummary(out).line).toBe('Nothing in the bag')
    const gone = removeItem(k, 'lens', 'nikon-z-24-70-f2.8')
    expect(gone.profile.lenses).toHaveLength(0)
    expect(gone.bag.lensIds).toHaveLength(0)
  })

  it('a lens added by hand is packed', () => {
    const after = addLens(DEFAULT_KIT, { name: 'Old zoom', minFocalLength: '28', maxFocalLength: '300', apscOnly: false })
    expect(packNew(DEFAULT_KIT, after, EMPTY.bag).lensIds).toEqual([after.lenses[0].id])
  })

  it('is asked once: due with no lens coming on a phone never asked, never after', () => {
    expect(kitAskDue(EMPTY, false)).toBe(true)
    expect(kitAskDue(EMPTY, true)).toBe(false)
    expect(kitAskDue(addPick(EMPTY, 'lens', 'fuji-xf-16-55-f2.8'), false)).toBe(false)
  })
})

describe('Import a kit file', () => {
  it('reads a ScoutNGo file with a kit, and a bare kit profile', () => {
    const k = addPick(addPick(EMPTY, 'body', 'sony-a7iv'), 'lens', 'sony-fe-24-70-f2.8')
    const file = JSON.stringify(buildScoutFile({ kit: { profile: k.profile, selection: k.bag, shelved: [] } }))
    const a = readKitFile(file)
    expect(a.ok && a.kit.profile.lenses.map((l) => l.id)).toEqual(['sony-fe-24-70-f2.8'])
    const b = readKitFile(JSON.stringify(k.profile))
    expect(b.ok && b.kit.selection.lensIds).toEqual(['sony-fe-24-70-f2.8'])
    /* A Canon APS-C body survives the stored kit's revive (its sensor is a known one). */
    const canon = addPick(EMPTY, 'body', 'canon-r10')
    expect(reviveKitProfile(JSON.parse(JSON.stringify(canon.profile))).bodies.map((x) => x.sensor)).toEqual(['apscCanon'])
  })
  it('says why when there is no kit in it', () => {
    expect(readKitFile('not json')).toEqual({ ok: false, reason: 'That file is not valid JSON.' })
    expect(readKitFile('{"hello":1}')).toEqual({ ok: false, reason: 'No kit in that file.' })
  })
})
