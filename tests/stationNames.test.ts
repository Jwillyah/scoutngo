import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ASOS_STATIONS } from '../src/data/asosStations.ts'
import { airportName, forgetAirportNames, learnAirportNames, LEADS_WITH_STATION_ID, skyStation } from '../src/core/stationNames.ts'
import { parseMetarSky } from '../src/core/metar.ts'
import { formatClock } from '../src/core/timezone.ts'
import { cloudTile } from '../src/core/weatherTiles.ts'
import { cloudWords } from '../src/core/modelSkill.ts'
import { cloudTileNow, weatherSkyNow } from '../src/core/weatherSkyNow.ts'
import { gustSources, nearestPeakGust, peakGustWords } from '../src/core/stormFacts.ts'
import { changeWords } from '../src/core/callChange.ts'
import { buoyPillText, type OkBuoy } from '../src/lib/buoyPageWords.ts'
import { DEFAULT_UNITS } from '../src/lib/units.ts'

/*
 * THE STATION BY ITS NAME (SIMPLE-8, 3.4 leftovers, 10 Dec). 3.4 named the
 * airports on the map and the Wind page but left the Sky and Weather lines
 * leading with the id, because a station report (MetarSky) carries only its
 * id: the Weather Cloud tile "mid, at KNTU", "KORF sees …", "Peak gust … ·
 * KORF", the Buoys map's "44099 · 2.3 ft · 8 s". One book of names (the ASOS
 * list, said by src/core/markerReadout.ts stationName), the id only when the
 * book has no name.
 */
beforeAll(() => learnAirportNames(ASOS_STATIONS))
afterAll(() => forgetAirportNames())

describe('the book of airport names', () => {
  it('says an airport by its place, the id only when it has no name', () => {
    expect(airportName('KNTU')).toBe('Oceana airport')
    expect(airportName('KORF')).toBe('Norfolk airport')
    expect(airportName('KXYZ')).toBe('KXYZ')
    expect(skyStation(parseMetarSky('KNTU 091953Z 29008KT 10SM FEW250 18/06 A3012')!)).toBe('Oceana airport')
  })
  it('an empty book says the id (no name is made up)', () => {
    forgetAirportNames()
    expect(airportName('KNTU')).toBe('KNTU')
    learnAirportNames(ASOS_STATIONS)
  })
})

describe('the lines that said the id (10 Dec), by name', () => {
  it('the Weather Cloud tile: "mid, at Oceana airport", "Norfolk airport clear below"', () => {
    const lines = [
      cloudTile(parseMetarSky('KNTU 091953Z 29008KT 10SM SCT035 BKN120 18/06 A3012'), 30, cloudWords),
      cloudTile(parseMetarSky('KORF 091953Z 29008KT 10SM CLR 18/06 A3012'), 30, cloudWords),
      cloudTile(parseMetarSky('KNTU 091953Z 29008KT 10SM CLR 18/06 A3012'), 5, cloudWords),
    ].map((t) => t.line)
    expect(lines).toEqual(['mid, at Oceana airport', 'Norfolk airport clear below', 'below 12,000 ft, at Oceana airport'])
    for (const l of lines) expect(l).not.toMatch(/\bK[A-Z]{3}\b/)
  })
  it('the Weather page\'s sky now: the source and the line by name', () => {
    const now = new Date('2026-12-09T20:10:00Z')
    const sky = parseMetarSky('KNTU 091953Z 29008KT 10SM SCT035 BKN120 18/06 A3012')!
    const n = weatherSkyNow({ code: 3, layers: { low: 30, mid: 70, high: 0 }, day: true, station: { sky, at: new Date('2026-12-09T19:53:00Z'), visMi: 10 }, sat: null, now })
    expect(n?.source).toBe('Oceana airport · 17 min')
    expect(cloudTileNow(n).line).toBe('mid cloud · Oceana station')
  })
  it('the storm card\'s peak gust: "Peak gust 41 kt · Oceana airport 3:36 PM"', () => {
    const T = new Date('2026-11-23T20:45:00Z')
    const obs = { label: 'Cape Henry', km: 4, at: new Date(T.getTime() - 6 * 60_000), rawGustMps: null, reports: [{ id: 'KNTU', km: 9, at: new Date(T.getTime() - 9 * 60_000), raw: 'KNTU 232051Z 25030G41KT 10SM OVC020 RMK AO2 PK WND 25046/2040' }] }
    const g = nearestPeakGust(gustSources(obs), T)!
    const clock = (d: Date) => formatClock(d, 'America/New_York')
    expect(peakGustWords(g, (mps) => `${Math.round(mps / 0.514444)} kt`, clock)).toBe('Peak gust 41 kt · Oceana airport 3:36 PM')
  })
  it('a call change: "from Oceana airport", not "from KNTU"', () => {
    const at = new Date('2026-12-09T21:52:00Z').getTime()
    expect(changeWords({ from: 'Maybe', to: 'Go', at, by: 'KNTU' }, () => '4:52 PM')).toBe('Upgraded to Go at 4:52 PM from Oceana airport')
  })
  it('the Buoys map\'s pill: "Cape Henry buoy · 2.3 ft · 8 s"; a buoy with no name keeps its number', () => {
    const b = (name: string) => ({ status: 'ok', buoy: { id: '44099', name, at: { lat: 36.915, lon: -75.72 }, km: 30 }, at: new Date(), waveM: 0.7, periodS: 8, fromDeg: 106, split: null }) as unknown as OkBuoy
    const ft = DEFAULT_UNITS
    expect(buoyPillText(b('Cape Henry, VA (147)'), ft)).toBe('Cape Henry buoy · 2.3 ft · 8 s')
    expect(buoyPillText(b(''), ft)).toBe('Buoy 44099 · 2.3 ft · 8 s')
    expect(LEADS_WITH_STATION_ID.test(buoyPillText(b('Cape Henry, VA (147)'), ft))).toBe(false)
  })
})
