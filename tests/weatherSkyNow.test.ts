import { describe, expect, it } from 'vitest'
import { parseMetarSky, type MetarSky } from '../src/core/metar.ts'
import { NOW_SAT_MS, NOW_STATION_MS } from '../src/core/skyFace.ts'
import { cloudTile } from '../src/core/weatherTiles.ts'
import { skyCondition } from '../src/core/skyWord.ts'
import { cloudTileNow, FORECAST_SAID, skyNowLine, weatherSkyNow, type WeatherSkyNowIn } from '../src/core/weatherSkyNow.ts'
import type { SatRead } from '../src/core/goesNowcast.ts'

/*
 * SIMPLE-8 item 3: THE WEATHER PAGE'S ONE SKY WORD NOW. 8 Dec 7:59 AM near
 * Norfolk the header said "Few clouds" (it was showing 10 AM, an hour of the
 * home's strip) while the Cloud tile said "Clear" (KORF's 7:51 report, CLR).
 * The reports are this morning's real ones (aviationweather.gov, read at
 * 12:45 PM the same day).
 */
const KORF_0751 = 'METAR KORF 081251Z 03011KT 10SM CLR 08/01 A3026 RMK AO2 SLP247 T00780006'
const KNGU_0759 = 'METAR KNGU 081259Z 02010G18KT 10SM FEW040 08/01 A3029 RMK AO2 SLP256 T00780006'
const sky = (raw: string): MetarSky => parseMetarSky(raw) as MetarSky
const AT_0751 = new Date('2026-12-08T12:51:00Z')
const AT_0759 = new Date('2026-12-08T12:59:00Z')
/* The forecast's layers: nothing now; a few low clouds at 10:30 (the 10 AM hour the header showed). */
const NONE = { low: 0, mid: 0, high: 0 }
const FEW_LOW = { low: 15, mid: 0, high: 0 }
const sat = (overCold: number, at: Date): SatRead => ({ at, groundC: 10, canvas: true, blocked: false, farCold: 0, overCold, farDeep: 0 }) as unknown as SatRead

const base = (o: Partial<WeatherSkyNowIn> = {}): WeatherSkyNowIn => ({ station: { sky: sky(KORF_0751), at: AT_0751, visMi: 10 }, sat: null, code: 0, layers: NONE, day: true, now: AT_0759, ...o })

describe('the 7:59 contradiction, its cause', () => {
  it('the old header at 10 AM asked the forecast only (no station for an hour that is not now), the old tile asked KORF: two sources, two words', () => {
    /* WeatherPage.tsx (before): atHour.word = skyAt(10:30, null); the Cloud tile = cloudTile(KORF's report, ...). */
    const header10 = skyCondition({ code: 0, layers: FEW_LOW, day: true, station: null })?.word
    const tile = cloudTile(sky(KORF_0751), 0, () => 'unused').big
    expect(header10).toBe('Few clouds')
    expect(tile).toBe('Clear')
  })
})

describe('one sky word now, from the observation chain (weatherSkyNow)', () => {
  it('a report under 45 min is the word, and the header and the Cloud tile say the same word', () => {
    const n = weatherSkyNow(base())
    expect(n?.from).toBe('station')
    expect(n?.word).toBe('Clear')
    expect(n?.source).toBe('KORF · 8 min')
    expect(skyNowLine(n)).toBe('Clear')
    expect(cloudTileNow(n)).toEqual({ big: 'Clear', line: 'nothing below 12,000 ft · KORF station' })
  })
  it('a station with a deck: its word, its height on the tile', () => {
    const n = weatherSkyNow(base({ station: { sky: sky(KNGU_0759), at: AT_0759, visMi: 10 } }))
    expect(n?.word).toBe('Few clouds')
    expect(cloudTileNow(n)).toEqual({ big: 'Few clouds', line: 'low cloud · KNGU station' })
  })
  it('a report over 45 min old does not say now: the satellite frame under 45 min does', () => {
    const old = { sky: sky(KORF_0751), at: new Date(AT_0759.getTime() - NOW_STATION_MS - 60_000), visMi: 10 }
    const n = weatherSkyNow(base({ station: old, sat: { read: sat(0.9, AT_0759), event: AT_0759 } }))
    expect(n?.from).toBe('satellite')
    expect(n?.word).toBe('Cloud overhead')
    expect(cloudTileNow(n)).toEqual({ big: 'Cloud overhead', line: 'satellite' })
  })
  it('neither: the forecast, said as the forecast', () => {
    const old = { sky: sky(KORF_0751), at: new Date(AT_0759.getTime() - NOW_STATION_MS - 60_000), visMi: 10 }
    const staleSat = { read: sat(0.9, new Date(AT_0759.getTime() - NOW_SAT_MS - 60_000)), event: AT_0759 }
    const n = weatherSkyNow(base({ station: old, sat: staleSat, layers: FEW_LOW }))
    expect(n?.from).toBe('forecast')
    expect(n?.word).toBe('Few clouds')
    expect(skyNowLine(n)).toBe(`Few clouds · ${FORECAST_SAID}`)
    expect(cloudTileNow(n)).toEqual({ big: 'Few clouds', line: FORECAST_SAID })
  })
  it('nothing at all: null, a dash on the tile, never a made-up word', () => {
    const n = weatherSkyNow(base({ station: null, layers: null, code: null }))
    expect(n).toBeNull()
    expect(skyNowLine(n)).toBeNull()
    expect(cloudTileNow(n)).toEqual({ big: '—', line: 'not said' })
  })
})
