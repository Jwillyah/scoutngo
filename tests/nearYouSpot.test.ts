import { describe, expect, it } from 'vitest'
import { distanceMeters } from '../src/core/geo.ts'
import { isLiveClaim, judgeFix, locatedName, MAX_FIX_M } from '../src/core/locatedSpot.ts'
import { bundledPlaceName } from '../src/core/nearestPlace.ts'
import { reviveLastSetup } from '../src/lib/lastSetup.ts'
import { nearHere, nearOnMap, pickNear, SAME_PLACE_M, type NearPlace } from '../src/lib/nearMe.ts'
import { fetchStationSkies, STATION_SKY_KM } from '../src/lib/skyFireData.ts'
import { bundledPlaces } from '../src/lib/useBundledPlaceName.ts'
import type { Special } from '../src/core/specialLight.ts'

/*
 * "NEAR YOU" 80 MI AWAY, AND A BANNER FOR ANOTHER SPOT (Batch SIMPLE-4,
 * Sections 3.5 and 5.9). The phone in Pembroke, Virginia Beach; on 24 Nov the
 * spot "Near you" resolved to Prince George / KW96, and on the map a "God rays
 * · Sandbridge Beach" card stood over the spot "Near you". No live service:
 * every answer here is written out.
 */
const PEMBROKE = { lat: 36.845, lon: -76.135 }
const KW96 = { lat: 37.503, lon: -77.125 }
const SANDBRIDGE = { lat: 36.72, lon: -75.93 }

describe('3.5: the located spot is named for what is known', () => {
  it('KW96 is about 71 mi from Pembroke: a station the app could only name for a spot out there', () => {
    const mi = distanceMeters(PEMBROKE, KW96) / 1609.344
    expect(mi).toBeGreaterThan(65)
    expect(mi).toBeLessThan(75)
  })

  it('"Near you" is never the name: the bundled place, else the coordinate', async () => {
    const { spots, towns } = await bundledPlaces()
    const named = bundledPlaceName(PEMBROKE, spots, towns)
    expect(named).not.toBeNull()
    const name = locatedName(PEMBROKE, named)
    expect(isLiveClaim(name)).toBe(false)
    expect(name).toBe(named)
    /* In open water, 200 km out: nothing bundled within 25 km, so the coordinate. */
    expect(locatedName({ lat: 36.5, lon: -73.9 }, bundledPlaceName({ lat: 36.5, lon: -73.9 }, spots, towns))).toBe('36.50, -73.90')
  })

  it('a fix the phone says is miles out is not a spot, and the line says how far', () => {
    expect(judgeFix(65)).toEqual({ ok: true })
    expect(judgeFix(MAX_FIX_M)).toEqual({ ok: true })
    const far = judgeFix(120_000)
    expect(far.ok).toBe(false)
    expect(far.ok ? '' : far.words).toBe('The phone gave its position only to within 75 mi: search for the place instead')
    expect(judgeFix(Number.NaN).ok).toBe(false)
  })

  it('a kept setup named "Near you" opens with its coordinate and no name; a place name is kept', () => {
    const kept = (name: string) => reviveLastSetup({ at: KW96, name: { key: '37.503000|-77.125000', name }, platform: 'both', reachMeters: 500 })
    expect(kept('Near you')?.name).toBeNull()
    expect(kept('Near you')?.at).toEqual(KW96)
    expect(kept('near Quinton')?.name?.name).toBe('near Quinton')
  })

  it(`weather.gov's list is taken only within ${STATION_SKY_KM} km of the spot`, async () => {
    const asked: string[] = []
    const fake = (async (input: string | URL | Request) => {
      const u = String(input)
      asked.push(u)
      /* SIMPLE-8d-1e: the points lookup goes through this app's NOAA function. */
    if (u.includes('/points/') || u === '/api/noaa') return Response.json({ properties: { observationStations: 'https://api.weather.gov/gridpoints/AKQ/96,52/stations' } })
      if (u.endsWith('/stations'))
        return Response.json({
          features: [
            { properties: { stationIdentifier: 'KW96' }, geometry: { coordinates: [KW96.lon, KW96.lat] } },
            /* No point in the answer: the bundled list's (Norfolk, 8 km). */
            { properties: { stationIdentifier: 'KORF' } },
            /* Unknown anywhere: not named. */
            { properties: { stationIdentifier: 'KZZZ' } },
          ],
        })
      const id = /stations\/(\w+)\/observations/.exec(u)?.[1] ?? '????'
      return Response.json({ properties: { rawMessage: `${id} 241251Z 02008KT 10SM SCT035 12/06 A3021`, timestamp: '2026-11-24T12:51:00+00:00' } })
    }) as typeof fetch
    const skies = await fetchStationSkies(PEMBROKE, fake, 2, new Date('2026-11-24T13:00:00Z'))
    expect(skies.map((s) => s.sky.station)).toEqual(['KORF'])
    expect(asked.some((u) => u.includes('KW96'))).toBe(false)
  })
})

describe('5.9: the banner over the map follows the spot', () => {
  const LOOK = Date.parse('2026-11-24T19:00:00Z')
  const clock = (d: Date) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }).format(d)
  const sandbridge: NearPlace = { name: 'Sandbridge Beach', at: SANDBRIDGE, m: distanceMeters(PEMBROKE, SANDBRIDGE) }
  const here: NearPlace = { name: 'where you are', at: PEMBROKE, m: 0 }
  const rays = (place: NearPlace): { s: Special; place: NearPlace } => ({
    s: { kind: 'rays', from: new Date(LOOK + 3_600_000), to: new Date(LOOK + 3 * 3_600_000), agree: 4, of: 5, word: 'likely', why: '' } as Special,
    place,
  })

  it('Sandbridge is within the old 25 mi of Pembroke: the card the phone showed', () => {
    expect(distanceMeters(PEMBROKE, SANDBRIDGE) / 1609.344).toBeLessThan(25)
    const items = pickNear([rays(sandbridge)], LOOK, clock, 'coast')
    expect(items).toHaveLength(1)
    expect(items[0].line).toMatch(/· Sandbridge Beach$/)
  })

  it('the spot is Pembroke: no card about Sandbridge', () => {
    expect(nearHere(pickNear([rays(sandbridge)], LOOK, clock, 'coast'), LOOK, PEMBROKE)).toBeNull()
  })

  it('the spot is Sandbridge: its card', () => {
    expect(nearHere(pickNear([rays(sandbridge)], LOOK, clock, 'coast'), LOOK, SANDBRIDGE)).toHaveLength(1)
  })

  it(`an item about where you are shows at a spot within ${SAME_PLACE_M} m; with no spot, nothing`, () => {
    const items = pickNear([rays(here), rays(sandbridge)], LOOK, clock, 'coast')
    expect(nearHere(items, LOOK, { lat: PEMBROKE.lat + 0.005, lon: PEMBROKE.lon })?.map((i) => i.place.name)).toEqual(['where you are'])
    expect(nearHere(items, LOOK, null)).toBeNull()
  })
})

describe('5.9: the card is over the map only', () => {
  it('not over the home or the Sky page, though the map is mounted under them', () => {
    expect(nearOnMap({ plan: true, pageOver: false })).toBe(true)
    expect(nearOnMap({ plan: true, pageOver: true })).toBe(false)
    expect(nearOnMap({ plan: false, pageOver: false })).toBe(false)
  })
})
