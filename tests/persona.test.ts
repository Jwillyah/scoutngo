import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_SHOW_KEY, LEGACY_ACTIVITIES_KEY, PERSONA_KEY, personaFromLegacy, readPersona, revivePersona, writePersona } from '../src/lib/persona.ts'
import { readActivities, writeActivities } from '../src/lib/activities.ts'

/* Batch SIMPLE-2, Section 2: one persona, on this phone only; Batch M's list read once as the migration. */
describe('the persona store', () => {
  let store: Record<string, string> = {}
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
  })

  it('never asked: null', () => {
    expect(readPersona()).toBeNull()
    expect(readActivities()).toBeNull()
  })
  it('a pick is kept under scoutngo.* and read back', () => {
    writePersona('drone')
    /* Batch SIMPLE-6, H4: the picks store; the old key is never written again. */
    expect(JSON.parse(store[HOME_SHOW_KEY])).toEqual({ picks: ['drone'], tiles: ['drone', 'wind'] })
    expect(store[PERSONA_KEY]).toBeUndefined()
    expect(HOME_SHOW_KEY.startsWith('scoutngo.')).toBe(true)
    expect(readPersona()).toBe('drone')
    expect(readActivities()).toEqual(['drone'])
  })
  /* Batch SIMPLE-5, addendum 6, G3: Fish is off (HOME_FISH_TILE); a phone that picked it reads as not answered, and what it stored is kept. */
  it('a stored Fish reads as not yet answered while Fish is off, and stays stored', () => {
    writePersona('fish')
    expect(JSON.parse(store[HOME_SHOW_KEY]).picks).toEqual(['fish'])
    expect(readPersona()).toBeNull()
    expect(readActivities()).toBeNull()
  })
  it('migrates Batch M’s list: its first pick leads, and the list is never written', () => {
    store[LEGACY_ACTIVITIES_KEY] = JSON.stringify(['shoot', 'drone', 'surf'])
    expect(readPersona()).toBe('shoot')
    expect(store[PERSONA_KEY]).toBeUndefined()
    /* A pick made since wins over the old list. */
    writePersona('surf')
    expect(readPersona()).toBe('surf')
    expect(store[LEGACY_ACTIVITIES_KEY]).toBe(JSON.stringify(['shoot', 'drone', 'surf']))
  })
  it('the activities API writes the persona (one source)', () => {
    writeActivities(['drone', 'surf'])
    expect(readPersona()).toBe('drone')
    expect(store[LEGACY_ACTIVITIES_KEY]).toBeUndefined()
  })
  it('unreadable values are not a persona', () => {
    expect(revivePersona('kite')).toBeNull()
    expect(revivePersona('"surf"')).toBe('surf')
    expect(personaFromLegacy('not json')).toBeNull()
    expect(personaFromLegacy('[]')).toBeNull()
    expect(personaFromLegacy('["kite","fish"]')).toBe('fish')
  })
})
