/*
 * CHANGES TO EVERY STORED KIT, APPLIED ONCE.
 *
 * WHY THIS IS NOT AN EDIT TO DEFAULT_KIT. The kit that matters lives on the
 * phone, in localStorage, and DEFAULT_KIT is only what a first run starts
 * from; changing it would change nothing on a phone that already has a kit.
 * (src/core was also frozen for the offline brief.) So a requested change is
 * written here as an amendment, applied to the stored profile on load, and
 * recorded as applied so it never runs twice: removing the lens afterwards,
 * or taking the 75-300 back off the shelf, sticks.
 *
 * NOTHING IS INVENTED, and nothing about one person: see AMENDMENTS below.
 */
import type { Body, KitProfile, Lens } from '../core/kit.ts'

export const AMENDMENTS_STORAGE_KEY = 'scoutngo.kitAmendments.v1'

export interface KitAmendment {
  id: string
  /** What it did, said on the kit screen the once it is applied. */
  says: string
  addLenses: Lens[]
  /** Bodies to add when the kit does not have one with that id. Optional: older amendments added none. */
  addBodies?: Body[]
  /** Where the added bodies go: straight after the body with this id when the kit has it, else at the end. */
  bodiesAfter?: string
  shelve: string[]
  /** Fields to set on a lens the kit already has. A lens it does not have is left alone. */
  updateLenses?: { id: string; set: Partial<Pick<Lens, 'name' | 'maxAperture'>> }[]
}

/*
 * NONE SHIP (Batch SIMPLE-5, addendum 6, G1). The four that were here were
 * one person's own kit changes, each announced on the kit screen as asked for
 * on a date, and they ran on EVERY device, a fresh one included, so every
 * tester was handed that person's lenses and bodies and told they had asked
 * for them. Their result is in the owner's private kit file
 * (docs/private/jwilly-kit.json, gitignored), which he imports himself.
 *
 * The mechanism stays for a change that applies to everybody's stored kit
 * (a renamed id, a corrected spec). Never for one person's gear.
 */
export const AMENDMENTS: readonly KitAmendment[] = []

export interface Amended {
  profile: KitProfile
  shelved: string[]
  applied: string[]
  /** What was applied this time, for one line on the kit screen. Empty when nothing ran. */
  said: string[]
}

/**
 * Applies every amendment not yet applied. Pure: the caller stores the result.
 *
 * A lens already present is not added twice, and shelving only touches gear
 * the kit actually has, so a kit that already looks right is left alone apart
 * from being marked done.
 */
export function applyAmendments(
  profile: KitProfile,
  shelved: readonly string[],
  applied: readonly string[],
  amendments: readonly KitAmendment[] = AMENDMENTS,
): Amended {
  let nextProfile = profile
  let nextShelved = [...shelved]
  const nextApplied = [...applied]
  const said: string[] = []

  for (const amendment of amendments) {
    if (nextApplied.includes(amendment.id)) continue
    const before = JSON.stringify([nextProfile, nextShelved])
    const missing = amendment.addLenses.filter(
      (lens) => !nextProfile.lenses.some((existing) => existing.id === lens.id),
    )
    if (missing.length > 0) {
      nextProfile = { ...nextProfile, lenses: [...nextProfile.lenses, ...missing] }
    }
    const newBodies = (amendment.addBodies ?? []).filter(
      (body) => !nextProfile.bodies.some((existing) => existing.id === body.id),
    )
    if (newBodies.length > 0) {
      const at = nextProfile.bodies.findIndex((b) => b.id === amendment.bodiesAfter)
      const bodies = [...nextProfile.bodies]
      bodies.splice(at === -1 ? bodies.length : at + 1, 0, ...newBodies)
      nextProfile = { ...nextProfile, bodies }
    }
    for (const update of amendment.updateLenses ?? []) {
      nextProfile = {
        ...nextProfile,
        lenses: nextProfile.lenses.map((lens) =>
          lens.id === update.id ? { ...lens, ...update.set } : lens,
        ),
      }
    }
    for (const id of amendment.shelve) {
      const owned = [...nextProfile.lenses, ...nextProfile.bodies, ...nextProfile.drones].some(
        (gear) => gear.id === id,
      )
      if (owned && !nextShelved.includes(id)) nextShelved = [...nextShelved, id]
    }
    nextApplied.push(amendment.id)
    /* Said only when it changed something: a fresh kit already has the corrected lens. */
    if (JSON.stringify([nextProfile, nextShelved]) !== before) said.push(amendment.says)
  }

  return { profile: nextProfile, shelved: nextShelved, applied: nextApplied, said }
}

export function readApplied(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(AMENDMENTS_STORAGE_KEY) ?? '[]') as unknown
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function writeApplied(applied: readonly string[]): void {
  try {
    localStorage.setItem(AMENDMENTS_STORAGE_KEY, JSON.stringify(applied))
  } catch {
    /* Storage refused: it will apply again next load, which is idempotent. */
  }
}
