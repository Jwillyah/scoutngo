import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { DEFAULT_KIT, type KitProfile } from '../src/core/kit.ts'
import { TEST_KIT } from '../src/test/testKit.ts'
import {
  canonicalJson,
  cleanUpOldDefaultKit,
  KIT_CLEANUP_STORAGE_KEY,
  OLD_DEFAULT_PROFILE_SHA256,
  OLD_DEFAULT_STYLE_SHA256,
  sha256Hex,
  storedFingerprint,
} from '../src/lib/kitCleanup.ts'
import { defaultSelection, KIT_PROFILE_STORAGE_KEY, KIT_STORAGE_KEY, SHELVED_STORAGE_KEY } from '../src/lib/kitSelection.ts'
import { KIT_START_STORAGE_KEY } from '../src/lib/kitStart.ts'

/*
 * THE OLD DEFAULT KIT IS WIPED, AND NOTHING ELSE IS (Batch SIMPLE-6, k1).
 *
 * The real old kit is one person's and may not be in the repo, so these tests
 * stand a GENERIC kit (TEST_KIT) in its place: its fingerprint is passed as
 * the one to wipe, and the near misses are built from it. The historical
 * fingerprints themselves were computed from git history by a one-off replay
 * (see src/lib/kitCleanup.ts); here they are held to their form, and to not
 * matching anything that ships.
 */

class FakeStorage {
  readonly map = new Map<string, string>()
  writes = 0
  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.writes++
    this.map.set(key, value)
  }
  removeItem(key: string): void {
    this.writes++
    this.map.delete(key)
  }
}

const OLD = TEST_KIT
const OLD_STYLE = 'A generic style note.\nAnother line.'
const oldKit: KitProfile = { ...OLD, style: { ...OLD.style, notes: OLD_STYLE.split('\n') } }
const PROFILES = [sha256Hex(canonicalJson(JSON.parse(JSON.stringify(oldKit))))]
const STYLES = [sha256Hex(OLD_STYLE)]

function deviceWith(profile: string | null, selectionNotes: string | null = OLD_STYLE): FakeStorage {
  const storage = new FakeStorage()
  if (profile !== null) storage.map.set(KIT_PROFILE_STORAGE_KEY, profile)
  if (selectionNotes !== null) {
    storage.map.set(KIT_STORAGE_KEY, JSON.stringify({ ...defaultSelection(oldKit), styleNotes: selectionNotes }))
  }
  storage.map.set(SHELVED_STORAGE_KEY, JSON.stringify([OLD.lenses[1].id]))
  storage.map.set('scoutngo.kitAmendments.v1', '["a","b"]')
  return storage
}

const run = (storage: FakeStorage) => cleanUpOldDefaultKit(storage, PROFILES, STYLES)

describe('SHA-256', () => {
  it('matches node:crypto across block boundaries and on non-ASCII text', () => {
    const samples = ['', 'abc', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(63), 'a'.repeat(64), 'a'.repeat(65), 'x'.repeat(1000), 'f/2.8 — 70–200 mm, « é » 漢字 🙂']
    for (const text of samples) {
      expect(sha256Hex(text)).toBe(createHash('sha256').update(text, 'utf8').digest('hex'))
    }
  })

  it('gives the FIPS 180-4 test vector for "abc"', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('canonical JSON', () => {
  it('is the same text whatever the key order and whitespace', () => {
    const a = { b: 1, a: [{ y: null, x: 'é' }, 2], c: { e: true, d: 2.8 } }
    const b = { c: { d: 2.8, e: true }, a: [{ x: 'é', y: null }, 2], b: 1 }
    expect(canonicalJson(a)).toBe(canonicalJson(b))
    expect(canonicalJson(JSON.parse(JSON.stringify(a, null, 2)))).toBe(canonicalJson(b))
    expect(canonicalJson(a)).toBe('{"a":[{"x":"é","y":null},2],"b":1,"c":{"d":2.8,"e":true}}')
  })

  it('keeps array order: a reordered list is a different kit', () => {
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]))
  })

  it('is stable: the same kit gives the same fingerprint every time, stored either way', () => {
    const compact = JSON.stringify(oldKit)
    const pretty = JSON.stringify(oldKit, null, 2)
    const reordered = JSON.stringify({ style: oldKit.style, drones: oldKit.drones, lenses: oldKit.lenses, bodies: oldKit.bodies, name: oldKit.name, id: oldKit.id })
    expect(storedFingerprint(compact)).toBe(PROFILES[0])
    expect(storedFingerprint(pretty)).toBe(PROFILES[0])
    expect(storedFingerprint(reordered)).toBe(PROFILES[0])
    expect(storedFingerprint('{not json')).toBeNull()
  })
})

describe('the old default kit is wiped, once', () => {
  it('the exact kit: gone with its shelf and its bag, marker set, the rest untouched', () => {
    const storage = deviceWith(JSON.stringify(oldKit))
    expect(run(storage)).toEqual({ alreadyRan: false, wiped: true, selectionWiped: true })
    expect(storage.getItem(KIT_PROFILE_STORAGE_KEY)).toBeNull()
    expect(storage.getItem(KIT_STORAGE_KEY)).toBeNull()
    expect(storage.getItem(SHELVED_STORAGE_KEY)).toBeNull()
    expect(storage.getItem(KIT_CLEANUP_STORAGE_KEY)).toBe('wiped')
    expect(storage.getItem('scoutngo.kitAmendments.v1')).toBe('["a","b"]')
    /* Kit's first open is not skipped: the generic list or Skip comes next (KitProfile.tsx). */
    expect(storage.getItem(KIT_START_STORAGE_KEY)).toBeNull()
  })

  it('the exact kit stored with other key order or whitespace is the same kit', () => {
    const storage = deviceWith(JSON.stringify(oldKit, null, 1))
    expect(run(storage).wiped).toBe(true)
  })

  it('a bag whose style text was rewritten stays as it was', () => {
    const storage = deviceWith(JSON.stringify(oldKit), 'My own words')
    const bag = storage.getItem(KIT_STORAGE_KEY)
    expect(run(storage)).toEqual({ alreadyRan: false, wiped: true, selectionWiped: false })
    expect(storage.getItem(KIT_STORAGE_KEY)).toBe(bag)
  })

  it('runs once: a second load reads only the marker, even if the kit came back', () => {
    const storage = deviceWith(JSON.stringify(oldKit))
    run(storage)
    storage.map.set(KIT_PROFILE_STORAGE_KEY, JSON.stringify(oldKit))
    const writes = storage.writes
    expect(run(storage)).toEqual({ alreadyRan: true, wiped: false, selectionWiped: false })
    expect(storage.writes).toBe(writes)
    expect(storage.getItem(KIT_PROFILE_STORAGE_KEY)).toBe(JSON.stringify(oldKit))
  })

  it('empty storage: nothing read beyond two keys, nothing written', () => {
    const storage = new FakeStorage()
    expect(run(storage)).toEqual({ alreadyRan: false, wiped: false, selectionWiped: false })
    expect(storage.writes).toBe(0)
    expect(storage.map.size).toBe(0)
  })

  it('storage that throws: nothing happens and nothing breaks', () => {
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => {}, removeItem: () => {} }
    expect(cleanUpOldDefaultKit(broken, PROFILES, STYLES).wiped).toBe(false)
  })
})

describe('a kit edited in any way is kept byte for byte', () => {
  const edits: [string, KitProfile][] = [
    ['one lens removed', { ...oldKit, lenses: oldKit.lenses.slice(1) }],
    ['one lens renamed', { ...oldKit, lenses: oldKit.lenses.map((l, i) => (i === 0 ? { ...l, name: `${l.name} II` } : l)) }],
    ['one aperture changed', { ...oldKit, lenses: oldKit.lenses.map((l, i) => (i === 0 ? { ...l, maxAperture: 4 } : l)) }],
    ['a note written', { ...oldKit, bodies: oldKit.bodies.map((b, i) => (i === 0 ? { ...b, notes: 'mine' } : b)) }],
    ['a body added', { ...oldKit, bodies: [...oldKit.bodies, { ...oldKit.bodies[0], id: 'extra' }] }],
    ['the drone removed', { ...oldKit, drones: [] }],
    ['the lenses reordered', { ...oldKit, lenses: [...oldKit.lenses].reverse() }],
    ['the style changed', { ...oldKit, style: { ...oldKit.style, notes: ['Mine'] } }],
    ['the kit renamed', { ...oldKit, name: 'My kit' }],
  ]
  for (const [what, kit] of edits) {
    it(what, () => {
      const raw = JSON.stringify(kit)
      const storage = deviceWith(raw)
      const before = new Map(storage.map)
      expect(run(storage)).toEqual({ alreadyRan: false, wiped: false, selectionWiped: false })
      expect(storage.getItem(KIT_PROFILE_STORAGE_KEY)).toBe(raw)
      for (const [key, value] of before) expect(storage.getItem(key)).toBe(value)
      /* Checked, so never checked again. */
      expect(storage.getItem(KIT_CLEANUP_STORAGE_KEY)).toBe('kept')
    })
  }

  it('an extra field on a lens', () => {
    const raw = JSON.stringify({ ...oldKit, lenses: oldKit.lenses.map((l, i) => (i === 0 ? { ...l, extra: 1 } : l)) })
    const storage = deviceWith(raw)
    expect(run(storage).wiped).toBe(false)
    expect(storage.getItem(KIT_PROFILE_STORAGE_KEY)).toBe(raw)
  })
})

describe('the historical fingerprints', () => {
  it('are three profile shapes and one style text, each a SHA-256 in lowercase hex, all distinct', () => {
    expect(OLD_DEFAULT_PROFILE_SHA256).toHaveLength(3)
    expect(OLD_DEFAULT_STYLE_SHA256).toHaveLength(1)
    const all = [...OLD_DEFAULT_PROFILE_SHA256, ...OLD_DEFAULT_STYLE_SHA256]
    for (const h of all) expect(h).toMatch(/^[0-9a-f]{64}$/)
    expect(new Set(all).size).toBe(all.length)
  })

  it('match nothing a person can have now: the empty default, the generic test kit, an empty bag', () => {
    for (const kit of [DEFAULT_KIT, TEST_KIT, oldKit]) {
      expect(OLD_DEFAULT_PROFILE_SHA256).not.toContain(storedFingerprint(JSON.stringify(kit)))
    }
    expect(OLD_DEFAULT_STYLE_SHA256).not.toContain(sha256Hex(''))
    const storage = deviceWith(JSON.stringify(DEFAULT_KIT))
    expect(cleanUpOldDefaultKit(storage).wiped).toBe(false)
  })
})
