import { describe, expect, it } from 'vitest'
import { DEFAULT_KIT, type Body, type KitProfile } from '../core/kit.ts'
import { opticsFor, defaultOpticFor } from '../core/optics.ts'
import { applyAmendments, AMENDMENTS, type KitAmendment } from './kitAmendments.ts'
import {
  defaultSelection,
  gearState,
  pickableKit,
  reviveSelection,
  reviveShelved,
  setShelved,
  withoutShelved,
} from './kitSelection.ts'
import { bagOptics } from './suggestRun.ts'
import { TEST_KIT } from '../test/testKit.ts'

/*
 * SHELVED: MINE, BUT STOP OFFERING IT. Three states, and the one this file is
 * about is the third: never suggested, never auto-selected, still findable.
 */
const SHELF = ['zoom-70-200']

describe('three states for one piece of gear', () => {
  const bag = defaultSelection(TEST_KIT, SHELF)

  it('in the bag, owned, or shelved', () => {
    expect(gearState('zoom-200-600', bag, SHELF)).toBe('bag')
    expect(gearState('zoom-200-600', { ...bag, lensIds: [] }, SHELF)).toBe('owned')
    expect(gearState('zoom-70-200', bag, SHELF)).toBe('shelved')
  })

  it('is never auto-selected: a first run and a reset leave it out', () => {
    expect(bag.lensIds).not.toContain('zoom-70-200')
    expect(bag.lensIds).toContain('zoom-200-600')
  })

  /*
   * A SAVED SPOT IS THE TRAP. It carries the selection of the day it was
   * saved, with the shelved lens ticked. Loading it must not take it off the shelf.
   */
  it('a spot saved with it ticked does not put it back in the bag', () => {
    const fromSpot = reviveSelection(defaultSelection(TEST_KIT), TEST_KIT, SHELF)
    expect(fromSpot.lensIds).not.toContain('zoom-70-200')
  })

  it('never appears in what the position card offers or the model is sent', () => {
    expect(opticsFor('ground', TEST_KIT, bag).map((o) => o.id)).not.toContain('zoom-70-200')
    expect(bagOptics(TEST_KIT, bag).map((o) => o.id)).not.toContain('zoom-70-200')
    expect(defaultOpticFor('ground', TEST_KIT, bag)?.id).not.toBe('zoom-70-200')
  })

  it('is left out of the pickers but kept in the profile, which is how it stays findable', () => {
    expect(pickableKit(TEST_KIT, SHELF).lenses.map((l) => l.id)).not.toContain('zoom-70-200')
    expect(TEST_KIT.lenses.map((l) => l.id)).toContain('zoom-70-200')
  })

  it('unshelving returns it to owned, not to the bag', () => {
    const shelf = setShelved(SHELF, 'zoom-70-200', false)
    expect(shelf).toEqual([])
    expect(gearState('zoom-70-200', bag, shelf)).toBe('owned')
  })

  it('stripping is what every write of the bag does', () => {
    expect(withoutShelved(defaultSelection(TEST_KIT), SHELF).lensIds).not.toContain('zoom-70-200')
  })

  it('forgets a shelved id for gear that no longer exists', () => {
    expect(reviveShelved(['zoom-70-200', 'gone-lens', 4], TEST_KIT)).toEqual(['zoom-70-200'])
  })
})

/*
 * NO AMENDMENT SHIPS (Batch SIMPLE-5, addendum 6, G1). The ones that did were
 * one person's own gear changes and ran on every device, a fresh one too.
 */
describe('amendments', () => {
  it('none ship', () => {
    expect(AMENDMENTS).toEqual([])
  })

  it('a fresh, empty kit stays empty and nothing is said', () => {
    const fresh = applyAmendments(DEFAULT_KIT, [], [])
    expect(fresh.profile).toEqual(DEFAULT_KIT)
    expect(fresh.shelved).toEqual([])
    expect(fresh.said).toEqual([])
  })

  it('a stored kit is left exactly as it was', () => {
    const stored = applyAmendments(TEST_KIT, ['zoom-70-200'], ['some-old-id'])
    expect(stored.profile).toEqual(TEST_KIT)
    expect(stored.shelved).toEqual(['zoom-70-200'])
    expect(stored.said).toEqual([])
  })
})

/*
 * THE MECHANISM, on generic amendments written here: it is kept for a change
 * that applies to everybody's stored kit, so it keeps its guarantees.
 */
describe('the amendment mechanism', () => {
  const PRIME_35 = { id: 'prime-35', name: '35mm f1.8', minFocalLength: 35, maxFocalLength: 35, maxAperture: null, forcesSensor: [], notes: '' }
  const APSC: Body = { id: 'apsc-body', name: 'APS-C body', role: 'photo', sensor: 'apsc', horizontalPixels: 6000, verticalPixels: 4000, notes: '' }
  const ADD: KitAmendment = { id: 'add-35', says: 'Added the 35mm.', addLenses: [PRIME_35], shelve: ['zoom-70-200'] }
  const FIX: KitAmendment = { id: 'fix-35', says: 'The 35mm is f1.8.', addLenses: [], shelve: [], updateLenses: [{ id: 'prime-35', set: { maxAperture: 1.8 } }] }
  const BODY: KitAmendment = { id: 'add-apsc', says: 'Added the APS-C body.', addLenses: [], addBodies: [APSC], bodiesAfter: 'ff-video', shelve: [] }
  const ALL = [ADD, FIX, BODY]

  it('adds and shelves once, and a removal afterwards sticks', () => {
    const first = applyAmendments(TEST_KIT, [], [], ALL)
    expect(first.profile.lenses.map((l) => l.id)).toContain('prime-35')
    expect(first.shelved).toEqual(['zoom-70-200'])
    expect(first.said).toEqual(['Added the 35mm.', 'The 35mm is f1.8.', 'Added the APS-C body.'])

    const removed: KitProfile = { ...first.profile, lenses: first.profile.lenses.filter((l) => l.id !== 'prime-35') }
    const second = applyAmendments(removed, [], first.applied, ALL)
    expect(second.profile.lenses.map((l) => l.id)).not.toContain('prime-35')
    expect(second.said).toEqual([])
  })

  it('corrects a lens in place and touches nothing else', () => {
    const before = { ...TEST_KIT, lenses: [...TEST_KIT.lenses, PRIME_35] }
    const after = applyAmendments(before, [], ['add-35', 'add-apsc'], ALL)
    expect(after.profile.lenses.find((l) => l.id === 'prime-35')?.maxAperture).toBe(1.8)
    expect(after.profile.lenses.filter((l) => l.id !== 'prime-35')).toEqual(TEST_KIT.lenses)
    expect(after.said).toEqual(['The 35mm is f1.8.'])
  })

  it('does not add a lens that is already there', () => {
    const once = applyAmendments(TEST_KIT, [], [], ALL).profile
    const twice = applyAmendments(once, [], [], ALL).profile
    expect(twice.lenses.filter((l) => l.id === 'prime-35')).toHaveLength(1)
  })

  it('puts an added body after the one it names', () => {
    const after = applyAmendments(TEST_KIT, [], ['add-35', 'fix-35'], ALL)
    expect(after.profile.bodies.map((b) => b.id)).toEqual(['ff-video', 'apsc-body', 'ff-photo'])
  })

  it('says nothing on a phone that already has it', () => {
    const has = { ...TEST_KIT, bodies: [...TEST_KIT.bodies, APSC] }
    expect(applyAmendments(has, [], ['add-35', 'fix-35'], ALL).said).toEqual([])
  })
})

/*
 * SUGGEST WORKS FROM THE SHOOTER'S OWN KIT. The model request it replaced read
 * DEFAULT_KIT, so a lens added by hand was never offered; Suggest's optics come
 * from the live profile and the bag, and shelved gear never reaches it.
 */
describe('Suggest is given the shooter\'s own kit', () => {
  it('offers a lens the shooter added, and nothing shelved', () => {
    const profile = { ...TEST_KIT, lenses: [...TEST_KIT.lenses, { id: 'mine-85', name: '85mm f1.8', minFocalLength: 85, maxFocalLength: 85, maxAperture: 1.8, forcesSensor: [], notes: '' }] }
    const bag = defaultSelection(profile, ['zoom-70-200'])
    const ids = bagOptics(profile, bag).map((o) => o.id)
    expect(ids).toContain('mine-85')
    expect(ids).not.toContain('zoom-70-200')
  })

  it('offers nothing at all from an empty kit', () => {
    expect(bagOptics(DEFAULT_KIT, defaultSelection(DEFAULT_KIT))).toEqual([])
  })
})
