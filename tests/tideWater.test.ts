import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { nearestStations, openCoastFirst } from '../src/core/tide.ts'
import { stationLabel, tideStationOrder, waterOf } from '../src/core/tideWater.ts'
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
