import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answer } from '../scripts/gate/fixtures.mjs'
import { tideTileNext, tideTileTurns, type TileTurn } from '../src/core/homeCards.ts'
import { tideStationOrder } from '../src/core/tideWater.ts'
import type { TideExtreme } from '../src/core/tide.ts'
import { EXTRA_SPOTS } from '../src/data/searchSpots.ts'
import { STARTER_SPOTS } from '../src/data/bestSkySpots.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { clearStationCache, parseExtremes, parseStations, PREDICTIONS_URL, STATIONS_STORAGE_KEY } from '../src/lib/noaa.ts'
import { SAVED_FORECAST_KEY } from '../src/lib/savedForecast.ts'
import { savedTideNear, STATION_ATTEMPTS } from '../src/lib/useTide.ts'

/*
 * SIMPLE-8, 1.1 (Tue 8 Dec 3:42 PM, 1st Street Jetty: the home's Tide tile
 * said only "—"). The tile read one source, the briefing's month table, and
 * showed it as it was once the home's 8 s wait ran out, so a month still on
 * its way (the coast's answer, the station list, the day's predictions, then
 * the month, one after the other) or one that did not load was a lone dash,
 * while useTide's own predictions for the same station, or a month saved on
 * the phone, had the turns. NOAA itself was answering for every station
 * round the jetty (8639208 Rudee Inlet entrance first; hilo for 30 days).
 *
 * Every curated spot (the surf spots, the Best Sky starter list, the search's
 * extra spots) gets a station from NOAA's own list (tests/data/tide-stations-
 * curated.json, fetched 9 Dec, trimmed to 85 km of a spot) and a tile with a
 * next turn from the gate's fixture predictions (scripts/gate/fixtures.mjs).
 */
const STATIONS = parseStations(JSON.parse(readFileSync('tests/data/tide-stations-curated.json', 'utf8')))
const NOW = new Date('2026-12-08T20:42:00Z') /* 3:42 PM EST */
const SPOTS = [...SURF_SPOTS.map((s) => ({ name: s.name, at: s.at })), ...STARTER_SPOTS.map((s) => ({ name: s.name, at: s.at })), ...EXTRA_SPOTS.map((s) => ({ name: s.name, at: s.at }))]

async function fixtureTurns(station: string, begin: string, end: string): Promise<TideExtreme[]> {
  const a = await answer(`${PREDICTIONS_URL}?product=predictions&application=scoutngo&begin_date=${begin}&end_date=${end}&datum=MLLW&station=${station}&time_zone=gmt&units=english&format=json&interval=hilo`)
  return parseExtremes(JSON.parse(a.body.toString()))
}
const toTurns = (l: readonly TideExtreme[]): TileTurn[] => l.map((x) => ({ at: x.at.getTime(), feet: x.feet, kind: x.kind }))

describe('every curated spot: a station, and a Tide tile that is never a lone dash', () => {
  it('there are curated spots to check', () => {
    expect(SPOTS.length).toBeGreaterThanOrEqual(30)
  })
  for (const spot of SPOTS) {
    it(`${spot.name}: a station within reach, and the next turn from the day's predictions while the month has not come`, async () => {
      const order = tideStationOrder(spot.at, STATIONS, STATION_ATTEMPTS)
      expect(order.length).toBeGreaterThan(0)
      expect(order[0].proximity).not.toBe('none')
      const day = await fixtureTurns(order[0].station.id, '20261207', '20261211')
      /* The month table did not load: the briefing's turns are none. */
      const turns = tideTileTurns([[], toTurns(day), null], NOW.getTime())
      const head = tideTileNext(turns, NOW.getTime())
      expect(head).not.toBeNull()
      expect(head?.next.at).toBeGreaterThan(NOW.getTime())
      expect(head?.after?.at ?? 0).toBeGreaterThan(head?.next.at ?? Infinity)
    })
  }
  it('evidence: 1st Street Jetty reads Rudee Inlet entrance (8639208), on the ocean, 50 m off', () => {
    const [first] = tideStationOrder({ lat: 36.8318, lon: -75.9678 }, STATIONS, STATION_ATTEMPTS)
    expect(first.station.id).toBe('8639208')
    expect(first.distanceKm).toBeLessThan(0.1)
  })
})

describe('the tile\'s sources, in order', () => {
  const a: TileTurn[] = [{ at: NOW.getTime() + 3_600_000, feet: 0.2, kind: 'low' }, { at: NOW.getTime() + 7 * 3_600_000, feet: 3.1, kind: 'high' }]
  const b: TileTurn[] = [{ at: NOW.getTime() + 3_700_000, feet: 0.3, kind: 'low' }]
  it('the month table first when it has a turn to come', () => {
    expect(tideTileTurns([a, b], NOW.getTime())).toEqual(a)
  })
  it('a source with only past turns, or none, gives way', () => {
    const past: TileTurn[] = [{ at: NOW.getTime() - 3_600_000, feet: 3, kind: 'high' }]
    expect(tideTileTurns([past, null, b], NOW.getTime())).toEqual(b)
    expect(tideTileTurns([[], undefined, null], NOW.getTime())).toEqual([])
    expect(tideTileNext([], NOW.getTime())).toBeNull()
  })
  it('keeps 14 h back and 12 turns, in time order', () => {
    const many: TileTurn[] = Array.from({ length: 30 }, (_, i) => ({ at: NOW.getTime() + (i - 4) * 6.2 * 3_600_000, feet: i % 2, kind: i % 2 === 0 ? 'low' : 'high' }))
    const out = tideTileTurns([[...many].reverse()], NOW.getTime())
    expect(out).toHaveLength(12)
    expect(out[0].at).toBeGreaterThan(NOW.getTime() - 14 * 3_600_000)
    expect(out.every((t, i) => i === 0 || t.at > out[i - 1].at)).toBe(true)
  })
})

describe('a month saved on this phone answers at once (savedTideNear)', () => {
  let store: Record<string, string> = {}
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
    clearStationCache()
  })
  afterEach(() => {
    clearStationCache()
    vi.unstubAllGlobals()
  })
  it('with no station answered yet: the spot\'s order from the list this phone holds finds the saved month', async () => {
    const jetty = { lat: 36.8318, lon: -75.9678 }
    store[STATIONS_STORAGE_KEY] = JSON.stringify({ at: Date.now(), stations: STATIONS })
    const a = await answer(`${PREDICTIONS_URL}?product=predictions&begin_date=20261206&end_date=20270106&station=8639208&interval=hilo`)
    store[SAVED_FORECAST_KEY] = JSON.stringify([{ key: 'tide-month|8639208|20261206', fetchedAt: '2026-12-06T12:00:00.000Z', payload: JSON.parse(a.body.toString()) }])
    const got = savedTideNear(jetty, null, new Date(NOW.getTime() - 14 * 3_600_000))
    expect(got).not.toBeNull()
    expect(tideTileNext(toTurns(got ?? []), NOW.getTime())).not.toBeNull()
  })
  it('nothing saved, nothing held: null, never a made-up table', () => {
    expect(savedTideNear({ lat: 36.8318, lon: -75.9678 }, null, NOW)).toBeNull()
  })
})
