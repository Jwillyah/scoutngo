import { describe, expect, it } from 'vitest'
import { fogAt, fogPhrase, LOW_VIS_RAIN, LOW_VIS_WIND, stationFog, type FogSpot } from '../src/core/fogRisk.ts'
import { STORM_FISH_WORDS, STORM_SURF_WORDS, stormTiles, warningCard } from '../src/core/stormWords.ts'
import { formatClock } from '../src/core/timezone.ts'

/*
 * STORM MODE, THE WORDS (Batch SIMPLE-4, Section 4.1). The storm case at the
 * calibration beach (Atlantic Park Surf, facing 100°): a station 3.6 mi off in
 * heavy rain with mist, then a gale.
 */
const TZ = 'America/New_York'
const clock = (d: Date) => formatClock(d, TZ)
const T = new Date('2026-11-23T21:00:00Z')
const hour = (o: Partial<FogSpot['hours'][number]> = {}) => ({ at: T, tempC: 18, dewC: 16, windMps: 2, windFromDeg: 100, visibilityM: 16000, lowCloudPct: 10, midCloudPct: 10, precipMm: 0, ...o })
const spot = (o: Partial<FogSpot> = {}): FogSpot => ({ lat: 36.851, lon: -75.98, facingDeg: 100, waterC: 15, hours: [hour()], stations: [], ...o })
const KNTU = { id: 'KNTU', km: 5.8, onWater: false }

describe('fog only in still, dry-ish air', () => {
  /* Before (0e4a1cb), these two read "Fog on the beach" (the sea fog rule held in a downpour) and "Fog now" (a fog report in a 25 kt gale). */
  it('heavy rain: "1SM +RA BR" with the sea fog rule holding is not fog', () => {
    const st = stationFog('KNTU 232056Z 09008KT 1SM +RA BR OVC008 17/16 A2990', KNTU, T)!
    expect(st.wx).toBe('+RA BR')
    const f = fogAt(spot({ stations: [st] }), T)
    expect(f.level).toBe('low')
    expect(f.kind).toBeNull()
    expect(f.lowVis).toBe(LOW_VIS_RAIN)
    expect(fogPhrase(f, [], TZ)).toBe('Low visibility · heavy rain')
  })
  it('the model\'s moderate rain counts too: 2.5 mm in the hour', () => {
    const f = fogAt(spot({ hours: [hour({ precipMm: 3, visibilityM: 1500 })] }), T)
    expect(f.level).toBe('low')
    expect(f.lowVis).toBe(LOW_VIS_RAIN)
  })
  it('over 12 kt, a fog report is not fog: "Low visibility"', () => {
    const st = stationFog('KNTU 232056Z 09025G35KT 1/2SM FG OVC002 16/16 A2990', KNTU, T)!
    const f = fogAt(spot({ stations: [st] }), T)
    expect(f.kind).toBeNull()
    expect(f.lowVis).toBe(LOW_VIS_WIND)
    expect(fogPhrase(f, [], TZ)).not.toMatch(/Fog/)
  })
  it('light rain and a light wind keep the fog rules: a fog report there is still fog', () => {
    const st = stationFog('KNTU 232056Z 09006KT 1/2SM -RA FG OVC002 16/16 A2990', KNTU, T)!
    const f = fogAt(spot({ stations: [st] }), T)
    expect(f.level).toBe('high')
    expect(f.lowVis ?? null).toBeNull()
  })
  it('in a storm with a good visibility, nothing is said of visibility', () => {
    const f = fogAt(spot({ hours: [hour({ windMps: 12, visibilityM: 16000 })] }), T)
    expect(f.lowVis).toBeNull()
    expect(fogPhrase(f, [], TZ)).toBeNull()
  })
})

describe('the warning card and the storm tiles', () => {
  const now = new Date('2026-11-29T21:00:00Z')
  const gale = { event: 'Gale Warning', ends: new Date('2026-11-30T03:00:00Z'), url: 'https://alerts.weather.gov/x' }
  const advisory = { event: 'Small Craft Advisory', ends: null, url: null }
  it('first, in plain words: what, until when, NWS, and the text a tap away', () => {
    const c = warningCard([advisory, gale], now, clock)!
    expect(c.words).toBe('Gale Warning · until 10:00 PM · NWS')
    expect(c.url).toBe(gale.url)
  })
  it('the most severe warning leads', () => {
    const tor = { event: 'Tornado Warning', ends: new Date('2026-11-29T21:30:00Z'), url: null }
    expect(warningCard([gale, tor], now, clock)!.what).toBe('Tornado Warning')
  })
  it('no end given: said so, never a guessed time', () => {
    expect(warningCard([{ ...gale, ends: null }], now, clock)!.until).toBe('no end time given')
  })
  it('an advisory, or a warning that has ended, is no storm: null, and nothing is said to be clear', () => {
    expect(warningCard([advisory], now, clock)).toBeNull()
    expect(warningCard([{ ...gale, ends: new Date('2026-11-29T20:00:00Z') }], now, clock)).toBeNull()
    expect(stormTiles([advisory], now, null, clock)).toBeNull()
  })
  it('storm-safe tiles; the sky only with a computed clearing', () => {
    expect(stormTiles([gale], now, null, clock)).toEqual({ surf: STORM_SURF_WORDS, fish: STORM_FISH_WORDS, sky: null })
    expect(stormTiles([gale], now, new Date('2026-11-29T22:30:00Z'), clock)!.sky).toBe('Clearing ~5:30 PM')
    expect(stormTiles([gale], now, now, clock)!.sky).toBeNull()
  })
})
