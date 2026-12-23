import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { nearestStations, openCoastFirst } from '../src/core/tide.ts'
import { BACK_BAY_TIDE_LINE, borrowedTideWords, isOceanSpot, noTideLine, OCEAN_PULL_KM, RUDEE_OWN_STATION, VB_STATION, oceanFirst, openCoastStation, stationLabel, tideStationOrder, waterOf } from '../src/core/tideWater.ts'
import { STARTER_SPOTS } from '../src/data/bestSkySpots.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { parseStations } from '../src/lib/noaa.ts'

/*
 * SIMPLE-7b, item 4: the tide station on the same water. NOAA's own list,
 * trimmed to Hampton Roads and Virginia Beach (tests/data/tide-stations-
 * hampton-roads.json, fetched 8 Dec), through the app's own parser.
 */
const STATIONS = parseStations(JSON.parse(readFileSync('tests/data/tide-stations-hampton-roads.json', 'utf8')))
const NORFOLK = { lat: 36.85, lon: -76.29 }
const VB_OCEANFRONT = { lat: 36.85, lon: -75.98 }

describe('the station on the same water', () => {
  it('the parser keeps NOAA reference_id for a subordinate, none for a reference', () => {
    expect(STATIONS.find((s) => s.id === '8638654')?.referenceId).toBe('8638610')
    expect(STATIONS.find((s) => s.id === '8638854')?.referenceId).toBe('8638863')
    expect(STATIONS.find((s) => s.id === '8638610')?.referenceId).toBeUndefined()
  })

  it('evidence: before the rule, Norfolk read "Norfolk" (8638654), a subordinate 0.8 km off; Buchanan Creek is 16 km east', () => {
    const before = openCoastFirst(nearestStations(NORFOLK, STATIONS, 6))
    expect(before[0].station.id).toBe('8638654')
    const buchanan = nearestStations(NORFOLK, STATIONS, 40).find((c) => c.station.id === '8638854')
    expect(buchanan?.distanceKm).toBeGreaterThan(15)
  })

  it('Norfolk (36.85, -76.29) reads Sewells Point (8638610), the harbour', () => {
    const [first] = tideStationOrder(NORFOLK, STATIONS, 3)
    expect(first.station.id).toBe('8638610')
    expect(first.proximity).toBe('local')
    expect(stationLabel(first.station)).toBe('Sewells Point')
    expect(waterOf(first.station)?.water).toBe('harbor')
  })

  it('Virginia Beach oceanfront (36.85, -75.98) reads an ocean station, and its fallbacks are on the ocean before anything inland', () => {
    const order = tideStationOrder(VB_OCEANFRONT, STATIONS, 3)
    expect(order[0].station.id).toBe('8639168')
    expect(waterOf(order[0].station)?.water).toBe('ocean')
    expect(order.slice(0, 2).every((c) => waterOf(c.station)?.water === 'ocean')).toBe(true)
  })

  it('a creek off the bay keeps its own published station: the Bay Bridge Tunnel does not read for Lynnhaven', () => {
    const [first] = tideStationOrder({ lat: 36.8617, lon: -76.115 }, STATIONS, 3)
    expect(first.station.id).toBe('8638854')
    expect(waterOf(first.station)?.water).toBe('bay')
  })

  it('a reference further than STATION_LOCAL_KM is not put first', () => {
    /* Pig Point (8638514) is on Sewells Point's water at 15 km from it; 30 km west of Norfolk, Sewells Point is too far to read for it. */
    const far = STATIONS.map((s) => (s.id === '8638610' ? { ...s, at: { lat: 36.85, lon: -76.75 } } : s))
    expect(tideStationOrder(NORFOLK, far, 3)[0].station.id).toBe('8638654')
  })

  it('a list without reference ids keeps the open-coast order (no water known, no reordering)', () => {
    const bare = STATIONS.map(({ referenceId: _r, ...s }) => s)
    expect(tideStationOrder(NORFOLK, bare, 3).map((c) => c.station.id)).toEqual(openCoastFirst(nearestStations(NORFOLK, bare, 6)).slice(0, 3).map((c) => c.station.id))
  })

  it('every screen asks the one order: useTide, the Sky page’s mirror water, the venue pack', () => {
    for (const f of ['src/lib/useTide.ts', 'src/lib/specialLightData.ts', 'src/lib/venuePack.ts']) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).toMatch(/tideStationOrder\(/)
      expect(src, f).not.toMatch(/nearestStations\(/)
    }
  })
})

/* SIMPLE-8d-2f 4d: an ocean spot reads an open-coast station; a harbour or bay pin keeps its own, named. */
describe('an ocean spot reads an open-coast station', () => {
  const creek = { id: '8638854', name: 'Buchanan Creek entrance', at: { lat: 36.8617, lon: -76.115 }, state: 'VA', referenceId: '8638863' }
  const ocean = { id: '8639168', name: 'Virginia Beach', at: { lat: 36.8433, lon: -75.9717 }, state: 'VA', referenceId: '8651370' }
  const SPOT = { lat: 36.86, lon: -76.07 }
  it('which stations are open coast: Duck\'s family, or an unknown water with no inland word', () => {
    expect(openCoastStation(ocean)).toBe(true)
    expect(openCoastStation(creek)).toBe(false)
    expect(openCoastStation(STATIONS.find((s) => s.id === '8638610')!)).toBe(false)
    expect(openCoastStation({ id: 'x', name: 'Rodanthe, ocean', at: SPOT, state: 'NC' })).toBe(true)
    expect(openCoastStation({ id: 'y', name: 'Oregon Inlet Marina', at: SPOT, state: 'NC' })).toBe(false)
  })
  it('the creek 4 km off is first for a pin; for an ocean spot the ocean station within reach goes first (the creek first on cd05f16)', () => {
    expect(isOceanSpot(SPOT)).toBe(false)
    expect(tideStationOrder(SPOT, [creek, ocean], 2).map((c) => c.station.id)).toEqual(['8638854', '8639168'])
    expect(tideStationOrder(SPOT, [creek, ocean], 2, true).map((c) => c.station.id)).toEqual(['8639168', '8638854'])
  })
  it('never further than OCEAN_PULL_KM past the nearest: Lynnhaven Inlet keeps its own even if read as open; Norfolk keeps Sewells Point', () => {
    expect(OCEAN_PULL_KM).toBe(6)
    expect(tideStationOrder({ lat: 36.9076, lon: -76.0915 }, STATIONS, 1, true)[0].station.id).toBe('8638888')
    expect(tideStationOrder(NORFOLK, STATIONS, 1)[0].station.id).toBe('8638610')
    expect(tideStationOrder({ lat: 36.8985, lon: -75.9873 }, STATIONS, 1, true)[0].station.id).toBe('8639168')
    expect(tideStationOrder(VB_OCEANFRONT, STATIONS, 1, true)[0].station.id).toBe(tideStationOrder(VB_OCEANFRONT, STATIONS, 1)[0].station.id)
    expect(oceanFirst([])).toEqual([])
  })
})

/* SIMPLE-8d-2g 4d (Jwilly, 23 Dec): an ocean spot is a beach that faces open ocean, from the shipped beach-facing data; a bay, inlet or river spot is a harbour spot. */
describe('which spots are ocean spots', () => {
  const byId = (id: string) => STARTER_SPOTS.find((s) => s.id === id)!.at
  it('every surf spot, and the east-facing beaches: VB Pier, Rudee Inlet, Sandbridge, Ft Story', () => {
    for (const s of SURF_SPOTS) expect(isOceanSpot(s.at), s.name).toBe(true)
    for (const id of ['vb-pier', 'rudee-inlet', 'sandbridge', 'fort-story']) expect(isOceanSpot(byId(id)), id).toBe(true)
  })
  it('the bay, inlet, sound and river spots are harbour spots: Lynnhaven Inlet, Lesner Bridge, Chic\'s Beach, First Landing, Crab Creek, Back Bay, downtown Norfolk', () => {
    for (const id of ['lynnhaven-inlet', 'lesner-bridge', 'chicks-beach', 'first-landing', 'crab-creek', 'back-bay']) expect(isOceanSpot(byId(id)), id).toBe(false)
    expect(isOceanSpot(NORFOLK)).toBe(false)
    /* 600 m off a surf spot is no longer that spot. */
    const sb = SURF_SPOTS.find((s) => s.id === 'sandbridge')!.at
    expect(isOceanSpot({ lat: sb.lat, lon: sb.lon - 0.0067 })).toBe(false)
  })
  it('the order every screen reads follows it with nothing said: an ocean spot\'s order is the ocean one, a harbour spot\'s the plain one', () => {
    for (const s of STARTER_SPOTS) {
      const ocean = isOceanSpot(s.at)
      expect(tideStationOrder(s.at, STATIONS, 3).map((c) => c.station.id), s.id).toEqual(tideStationOrder(s.at, STATIONS, 3, ocean).map((c) => c.station.id))
      if (process.env.TIDE_TABLE === '1') process.stderr.write(`${s.id.padEnd(16)} ${ocean ? 'ocean ' : 'harbor'} ${tideStationOrder(s.at, STATIONS, 1)[0].station.name} (plain order: ${tideStationOrder(s.at, STATIONS, 1, false)[0].station.name})\n`)
    }
  })
})

describe('Rudee Inlet and Back Bay (SIMPLE-8d-2h step 1)', () => {
  const at = (id: string) => STARTER_SPOTS.find((s) => s.id === id)!.at
  it('Rudee Inlet reads its own prediction station when listed, else Virginia Beach, said as borrowed', () => {
    expect(tideStationOrder(at('rudee-inlet'), STATIONS, 3)[0].station.id).toBe(RUDEE_OWN_STATION)
    expect(borrowedTideWords(at('rudee-inlet'), RUDEE_OWN_STATION)).toBeNull()
    const without = STATIONS.filter((s) => s.id !== RUDEE_OWN_STATION)
    expect(tideStationOrder(at('rudee-inlet'), without, 3)[0].station.id).toBe(VB_STATION)
    expect(borrowedTideWords(at('rudee-inlet'), VB_STATION)).toBe('using Virginia Beach tide')
    /* VB Pier on its own station is not borrowing. */
    expect(borrowedTideWords(at('vb-pier'), VB_STATION)).toBeNull()
  })
  it('Back Bay has no tide card, one line; no other spot does', () => {
    expect(noTideLine(at('back-bay'))).toBe('Back Bay: almost no tide, water level follows the wind.')
    expect(BACK_BAY_TIDE_LINE).not.toMatch(/\u2014/)
    for (const s of STARTER_SPOTS) if (s.id !== 'back-bay') expect(noTideLine(s.at), s.id).toBeNull()
  })
})
