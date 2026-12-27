/*
 * KIT, ONCE (PLAN A SHOOT v2, 1, board PS_Kit; patch plan2-12).
 *
 * "What's coming with you?": bodies, lenses, a drone, each picked from the
 * list (src/data/kitPickList.ts) or added by hand, a lens marked "not
 * packing", an optional "How you shoot" line, and "Import a kit file".
 *
 * ONE KIT, NOT TWO. The kit the plan reads is the kit the rest of the app
 * reads: the profile (what you own) and the bag (what is coming), stored on
 * the phone by App (src/lib/kitSelection.ts). "Not packing" is owned and out
 * of the bag; "How you shoot" is the bag's own `styleNotes`. Everything here
 * is pure: a kit and a bag in, a kit and a bag out.
 *
 * ASKED ONCE. The first time a plan needs a lens and the bag has none, the
 * kit opens as a sheet over the plan, and closing it (Done or Not now) goes
 * on with the plan. It is never asked again on this phone (kitAskDue).
 */
import { SENSORS, type SensorName, type SensorSize } from './fov.ts'
import type { Body, Drone, KitProfile, Lens } from './kit.ts'
import { kitCounts } from './kit.ts'
import { PICK_BODIES, PICK_DRONES, PICK_LENSES, type PickBody, type PickBrand, type PickLens } from '../data/kitPickList.ts'

/** The bag, as src/lib/kitSelection.ts stores it. */
export interface KitBag {
  bodyIds: string[]
  lensIds: string[]
  droneIds: string[]
  /** "How you shoot", one optional line. */
  styleNotes: string
}

export interface KitState {
  profile: KitProfile
  bag: KitBag
}

/** The sensor format a published size belongs to: the nearest by width. */
export function sensorFormat(mm: SensorSize): SensorName {
  const names = Object.keys(SENSORS) as SensorName[]
  return names.reduce((best, n) => (Math.abs(SENSORS[n].w - mm.w) < Math.abs(SENSORS[best].w - mm.w) ? n : best), names[0])
}

export function bodyOf(p: PickBody): Body {
  return { id: p.id, name: p.name, role: 'photo', sensor: sensorFormat(p.sensorMm), horizontalPixels: p.pixels?.h ?? null, verticalPixels: p.pixels?.v ?? null, notes: '' }
}

export function lensOf(p: PickLens): Lens {
  return { id: p.id, name: p.name, minFocalLength: p.minMm, maxFocalLength: p.maxMm, maxAperture: p.aperture, forcesSensor: [], ...(p.apscOnly ? { apscOnly: true } : {}), notes: '' }
}

export type PickKind = 'body' | 'lens' | 'drone'

/** The list for one kind and brand (drones are DJI's). */
export function pickList(kind: PickKind, brand: PickBrand): { id: string; name: string; meta: string }[] {
  if (kind === 'drone') return PICK_DRONES.map((d) => ({ id: d.id, name: d.name, meta: d.cameras.map((c) => `${c.equiv35}mm`).join(' · ') }))
  if (kind === 'body') return PICK_BODIES.filter((b) => b.brand === brand).map((b) => ({ id: b.id, name: b.name, meta: `${sensorFormat(b.sensorMm) === 'fullFrame' ? 'Full frame' : 'APS-C'} · ${b.sensorMm.w} x ${b.sensorMm.h} mm` }))
  return PICK_LENSES.filter((l) => l.brand === brand).map((l) => ({ id: l.id, name: l.name, meta: l.minMm === l.maxMm ? `${l.minMm}mm` : `${l.minMm}-${l.maxMm}mm` }))
}

const has = (list: readonly { id: string }[], id: string) => list.some((x) => x.id === id)

/** A picked entry into the kit and into the bag (a copy, never twice). Unknown ids change nothing. */
export function addPick(state: KitState, kind: PickKind, id: string): KitState {
  const { profile, bag } = state
  if (kind === 'body') {
    const p = PICK_BODIES.find((b) => b.id === id)
    if (p === undefined) return state
    return {
      profile: has(profile.bodies, id) ? profile : { ...profile, bodies: [...profile.bodies, bodyOf(p)] },
      bag: bag.bodyIds.includes(id) ? bag : { ...bag, bodyIds: [...bag.bodyIds, id] },
    }
  }
  if (kind === 'lens') {
    const p = PICK_LENSES.find((l) => l.id === id)
    if (p === undefined) return state
    return {
      profile: has(profile.lenses, id) ? profile : { ...profile, lenses: [...profile.lenses, lensOf(p)] },
      bag: bag.lensIds.includes(id) ? bag : { ...bag, lensIds: [...bag.lensIds, id] },
    }
  }
  const p = PICK_DRONES.find((d) => d.id === id)
  if (p === undefined) return state
  return {
    profile: has(profile.drones, id) ? profile : { ...profile, drones: [...profile.drones, structuredClone(p) as Drone] },
    bag: bag.droneIds.includes(id) ? bag : { ...bag, droneIds: [...bag.droneIds, id] },
  }
}

/** Something added by hand (src/core/kitEdit.ts made it): it is coming, too. */
export function packNew(before: KitProfile, after: KitProfile, bag: KitBag): KitBag {
  const fresh = (a: readonly { id: string }[], b: readonly { id: string }[]) => b.filter((x) => !has(a, x.id)).map((x) => x.id)
  return {
    ...bag,
    bodyIds: [...bag.bodyIds, ...fresh(before.bodies, after.bodies)],
    lensIds: [...bag.lensIds, ...fresh(before.lenses, after.lenses)],
    droneIds: [...bag.droneIds, ...fresh(before.drones, after.drones)],
  }
}

/** "Not packing" on or off for a lens (or any item): out of the bag, still owned. */
export function setPacking(bag: KitBag, kind: PickKind, id: string, packing: boolean): KitBag {
  const key = kind === 'body' ? 'bodyIds' : kind === 'lens' ? 'lensIds' : 'droneIds'
  const without = bag[key].filter((x) => x !== id)
  return { ...bag, [key]: packing ? [...without, id] : without }
}

/** Taken out of the kit altogether, and out of the bag. */
export function removeItem(state: KitState, kind: PickKind, id: string): KitState {
  const { profile, bag } = state
  const p =
    kind === 'body'
      ? { ...profile, bodies: profile.bodies.filter((b) => b.id !== id) }
      : kind === 'lens'
        ? { ...profile, lenses: profile.lenses.filter((l) => l.id !== id) }
        : { ...profile, drones: profile.drones.filter((d) => d.id !== id) }
  return { profile: p, bag: setPacking(bag, kind, id, false) }
}

/** The bag's lenses that the kit really has. */
export const packedLenses = (state: KitState): Lens[] => state.profile.lenses.filter((l) => state.bag.lensIds.includes(l.id))

/** Whether the kit sheet opens by itself now: the plan needs a lens, none is coming, and it was never asked on this phone. */
export function kitAskDue(state: KitState, asked: boolean): boolean {
  return !asked && packedLenses(state).length === 0
}

/** The Pick page's kit line: what is coming ("1 camera · 2 lenses · Mini 4 Pro"), and the style line under it. */
export function kitSummary(state: KitState): { line: string; style: string | null } {
  const coming: KitProfile = {
    ...state.profile,
    bodies: state.profile.bodies.filter((b) => state.bag.bodyIds.includes(b.id)),
    lenses: packedLenses(state),
    drones: state.profile.drones.filter((d) => state.bag.droneIds.includes(d.id)),
  }
  const style = state.bag.styleNotes.trim()
  return { line: kitCounts(coming, state.bag.droneIds), style: style === '' ? null : style }
}
