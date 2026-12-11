import { afterEach, describe, expect, it } from 'vitest'
import { NICKNAMES, nicknameOf } from '../src/core/placeNicknames.ts'
import { parsePlaceQuery, withoutState } from '../src/core/placeQuery.ts'
import { nicknameResults } from '../src/core/spotSearch.ts'
import { geocodePlace } from '../src/lib/spotSearchData.ts'
import { markNominatim } from '../src/lib/search.ts'
import { requestKey } from './geocodeKey.ts'
import { runPicker } from './searchAddressRun.ts'

/*
 * SIMPLE-8c, 7 (10 Dec): "LBI new jersey" found nothing; "Long Beach" found
 * Long Beach Island third. A nickname list on the phone, matched before any
 * network call, and a search with a state that finds nothing asked once more
 * without the state; "Nothing found by that name" only when both find nothing.
 */

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

/** A fetch that records each upstream question and answers it with `answer`. */
function stubFetch(answer: (url: URL) => unknown, asked: string[]): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const k = requestKey(input, init)
    asked.push(k)
    return new Response(JSON.stringify(answer(new URL(k))), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
}
const EMPTY_PHOTON = { type: 'FeatureCollection', features: [] }

describe('nicknames, on the phone', () => {
  it('LBI, OBX, VB, Hatteras: each the place it stands for, with a state or a category word after it too', () => {
    expect(nicknameOf('LBI new jersey')?.name).toBe('Long Beach Island')
    expect(nicknameOf('lbi')?.name).toBe('Long Beach Island')
    expect(nicknameOf('Long Beach Island NJ')?.name).toBe('Long Beach Island')
    expect(nicknameOf('OBX')?.name).toBe('Outer Banks')
    expect(nicknameOf('obx beach')?.name).toBe('Outer Banks')
    expect(nicknameOf('VB')?.name).toBe('Virginia Beach')
    expect(nicknameOf('Hatteras')?.name).toBe('Cape Hatteras')
  })
  it('never a nickname inside other words: "first st obx" is still 1st St in the Outer Banks, "long beach" is not LBI', () => {
    expect(nicknameOf('first st obx')).toBeNull()
    expect(nicknameOf('long beach')).toBeNull()
    expect(nicknameOf('lbis')).toBeNull()
  })
  it('every nickname a place in the US East, its words lower case', () => {
    for (const n of NICKNAMES) {
      expect(n.at.lat).toBeGreaterThan(24)
      expect(n.at.lon).toBeLessThan(-66)
      for (const w of n.words) expect(w).toBe(w.toLowerCase())
    }
  })
  it('"LBI new jersey" in the picker: Long Beach Island first, and nothing asked of the network', async () => {
    const asked: string[] = []
    globalThis.fetch = stubFetch(() => [], asked)
    const run = await runPicker('LBI new jersey')
    expect(run.results[0]?.name).toBe('Long Beach Island')
    expect(run.results[0]?.where).toBe('NJ')
    expect(run.asked).toBeNull()
    expect(asked).toEqual([])
    expect(nicknameResults('obx', null)[0]).toMatchObject({ name: 'Outer Banks', rank: -1 })
  })
})

describe('a state typed and nothing found: asked once more without it', () => {
  it('the words without the state at the end (and a zip after it); null when no state was typed', () => {
    expect(withoutState('surf city new jersey')).toBe('surf city')
    expect(withoutState('Surf City, NJ 08008')).toBe('surf city')
    expect(withoutState('norfolk virginia')).toBe('norfolk')
    expect(withoutState('virginia beach')).toBeNull()
    expect(withoutState('nj')).toBeNull()
  })
  it('"surf city new jersey": nothing by the name with the state, so once more without it, and its row is found', async () => {
    const asked: string[] = []
    /* Only the ask without the state (anywhere, no countrycodes) has the row. */
    globalThis.fetch = stubFetch((u) => {
      if (u.host.includes('photon')) return EMPTY_PHOTON
      return u.searchParams.has('countrycodes') ? [] : [{ lat: '39.66', lon: '-74.17', name: 'Surf City', display_name: 'Surf City, Ocean County, New Jersey, United States', class: 'place', type: 'town', osm_type: 'relation', osm_id: 1 }]
    }, asked)
    markNominatim(0)
    const a = await geocodePlace(parsePlaceQuery('surf city new jersey'))
    expect(a.status).toBe('ok')
    expect(a.status === 'ok' ? a.rows.map((r) => r.name) : []).toContain('Surf City')
    const nominatimAnywhere = asked.filter((k) => k.includes('nominatim') && !k.includes('countrycodes'))
    expect(nominatimAnywhere).toHaveLength(1)
  }, 20_000)
  it('both find nothing: one retry, no more, and the answer is an empty list (the picker\'s "Nothing found by that name")', async () => {
    const asked: string[] = []
    globalThis.fetch = stubFetch((u) => (u.host.includes('photon') ? EMPTY_PHOTON : []), asked)
    markNominatim(0)
    const a = await geocodePlace(parsePlaceQuery('qzxv new jersey'))
    expect(a).toEqual({ status: 'ok', rows: [], addresses: [] })
    /* The first ask (Photon, Nominatim in the US) and the one again without the state (Photon, Nominatim in the US, Nominatim anywhere). */
    expect(asked.filter((k) => k.includes('photon'))).toHaveLength(2)
    expect(asked.filter((k) => k.includes('nominatim'))).toHaveLength(3)
  }, 20_000)
  it('found with the state: not asked again', async () => {
    const asked: string[] = []
    globalThis.fetch = stubFetch((u) => (u.host.includes('photon') ? EMPTY_PHOTON : [{ lat: '39.66', lon: '-74.17', name: 'Surf City', display_name: 'Surf City, Ocean County, New Jersey, United States', class: 'place', type: 'town', osm_type: 'relation', osm_id: 1 }]), asked)
    markNominatim(0)
    await geocodePlace(parsePlaceQuery('surf city new jersey'))
    expect(asked.filter((k) => k.includes('nominatim'))).toHaveLength(1)
  }, 20_000)
})
