import { afterEach, describe, expect, it, vi } from 'vitest'
import { feelsNow, metarTemps, tempNow, tempSourceLine, todayHiLo, todayRow, TEMP_OBS_MAX_MS, type TempStation } from '../src/core/tempNow.ts'
import { tempNowHere } from '../src/lib/tempNowHere.ts'
import { HISTORY_HOURS, nearWind } from '../src/lib/nearWind.ts'
import { hoursOf, MAX_HOURS, POST } from '../api/metar.ts'
import type { Hourly } from '../src/lib/tideSheetData.ts'

/*
 * SIMPLE-8, 4.1: THE TEMPERATURE NOW, 10° OFF. 9 Dec at 7:46 AM in Virginia
 * Beach every screen said 45° (H 53 L 45), the forecast's 7 AM hour; Apple
 * said 35° (57/33). KNTU (Oceana) had reported 1.1 °C at 6:56 AM and its
 * METAR was on the phone, read for wind, sky and fog but never for the air.
 * The reports below are KNTU's of that night, as aviationweather.gov sent
 * them (newest first).
 */
const KNTU_9DEC = [
  'METAR KNTU 091156Z 00000KT 10SM BKN250 01/01 A3019 RMK AO2 SLP224 T00110006 10039 20011 53008 $',
  'METAR KNTU 091056Z 00000KT 10SM BKN250 02/01 A3017 RMK AO2 SLP217 T00220011 $',
  'METAR KNTU 090956Z 00000KT 10SM BKN250 02/01 A3017 RMK AO2 SLP218 T00220011 $',
  'METAR KNTU 090856Z 00000KT 10SM SCT250 02/01 A3016 RMK AO2 SLP216 T00220011 58010 $',
  'METAR KNTU 090756Z 00000KT 10SM SCT250 03/02 A3018 RMK AO2 SLP221 T00330017 $',
  'METAR KNTU 090656Z 00000KT 10SM SCT250 03/02 A3019 RMK AO2 SLP224 T00280017 $',
  'METAR KNTU 090556Z 22003KT 10SM SCT250 03/02 A3019 RMK AO2 SLP226 T00330022 10056 20022 56017 $',
  'METAR KNTU 090456Z 00000KT 10SM SCT250 03/01 A3021 RMK AO2 SLP231 T00280011 401060022 $',
]
const ZONE = 'America/New_York'
/* 7:46 AM EST. */
const NOW = new Date('2026-12-09T12:46:00Z')
const H = 3_600_000
const F = (c: number) => Math.round((c * 9) / 5 + 32)
/* The forecast's day: 45 °F (7.2 °C) through the night and the morning, up to 53 °F (11.7 °C) at 3 PM. Midnight EST is 05Z. */
const fcC = (t: number) => {
  const hourLocal = (new Date(t).getUTCHours() + 19) % 24
  return hourLocal <= 8 ? 7.2 : hourLocal <= 15 ? 7.2 + ((hourLocal - 8) / 7) * 4.5 : 11.7 - (hourLocal - 15) * 0.4
}
const DAY0 = Date.parse('2026-12-09T05:00:00Z')
const WX: Hourly = { times: Array.from({ length: 30 }, (_, k) => DAY0 - 3 * H + k * H), values: { temperature_2m: Array.from({ length: 30 }, (_, k) => fcC(DAY0 - 3 * H + k * H)) } }

const oceana = (latestRaw: string | null, past: readonly string[] = []): TempStation => ({
  id: 'KNTU',
  name: 'Oceana',
  km: 6.3,
  latest: latestRaw === null ? null : (metarTemps([latestRaw], NOW)[0] ?? null),
  past: metarTemps(past, NOW),
})
const at = (min: number) => `METAR KNTU ${String(new Date(NOW.getTime() - min * 60_000).getUTCDate()).padStart(2, '0')}${new Date(NOW.getTime() - min * 60_000).toISOString().slice(11, 16).replace(':', '')}Z 00000KT 10SM CLR 01/01 A3019 RMK AO2 T00110006`
const clock = (d: Date) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: ZONE }).format(d)

describe('now: the station under an hour old, else the forecast, said as such', () => {
  it('reads the METAR\'s tenths (T00110006 is 1.1 °C) and its time', () => {
    expect(metarTemps([KNTU_9DEC[0]], NOW)).toEqual([{ at: new Date('2026-12-09T11:56:00Z'), tempC: 1.1, dewC: 0.6 }])
  })
  it('a report 30 minutes old wins over the forecast, and says where it came from', () => {
    const n = tempNow([oceana(at(30))], 7.2, NOW)
    expect(n.from).toBe('station')
    expect(F(n.tempC as number)).toBe(34)
    expect(tempSourceLine(n, clock)).toBe('Oceana station · 7:16 AM')
    expect(tempSourceLine(n, clock, true)).toBe('Oceana · 7:16 AM')
  })
  it('a report 70 minutes old is not now: the forecast, labelled forecast', () => {
    expect(TEMP_OBS_MAX_MS).toBe(60 * 60_000)
    const n = tempNow([oceana(at(70))], 7.2, NOW)
    expect(n).toMatchObject({ from: 'forecast', tempC: 7.2, station: null })
    expect(tempSourceLine(n, clock)).toBe('forecast')
  })
  it('no report: the forecast; nothing at all: nothing (a dash, never a zero)', () => {
    expect(tempNow([], 7.2, NOW)).toMatchObject({ from: 'forecast', tempC: 7.2 })
    expect(tempNow([oceana(null)], null, NOW)).toEqual({ tempC: null, from: null, station: null, dewC: null })
    expect(tempSourceLine(tempNow([], null, NOW), clock)).toBeNull()
  })
  it('of two fresh airports, the nearest', () => {
    const korf: TempStation = { id: 'KORF', name: 'Norfolk', km: 20, latest: { at: new Date(NOW.getTime() - 10 * 60_000), tempC: 6.1 }, past: [] }
    expect(tempNow([korf, oceana(at(50))], 7.2, NOW).station?.name).toBe('Oceana')
  })
})

describe("today's high and low have the night's reports in them", () => {
  it('9 Dec, 7:46 AM: now 34° (KNTU 6:56 AM), not the forecast\'s 45°; the low 34°, below every forecast hour', () => {
    const r = tempNowHere(WX, { reports: [{ id: 'KNTU', name: 'Oceana', km: 6.3, at: new Date('2026-12-09T11:56:00Z'), raw: KNTU_9DEC[0], past: KNTU_9DEC.slice(1) }] }, NOW, ZONE)
    expect(F(r.now.tempC as number)).toBe(34)
    expect(r.source).toBe('Oceana station · 6:56 AM')
    expect(F(r.loC as number)).toBe(34)
    expect(r.loC as number).toBeLessThan(Math.min(...(WX.values.temperature_2m as number[])))
    expect(F(r.hiC as number)).toBe(53)
    expect(r.observed).toBe(true)
  })
  it('before the fix the same inputs said 45° (the forecast\'s hour), which is what the phone showed', () => {
    const r = tempNowHere(WX, null, NOW, ZONE)
    expect(F(r.now.tempC as number)).toBe(45)
    expect(r.source).toBe('forecast')
    expect(F(r.loC as number)).toBe(45)
  })
  it('a report of yesterday evening (04:56Z is 11:56 PM on the 8th) is not today\'s', () => {
    const st = oceana(KNTU_9DEC[0], ['METAR KNTU 090456Z 00000KT 10SM CLR M05/M06 A3021 RMK AO2 T10501061'])
    const d = todayHiLo(st, [], tempNow([st], null, NOW), NOW, ZONE)
    expect(d.loC).toBe(1.1)
  })
  it('a history that did not come back leaves the forecast\'s past hours in, never a gap', () => {
    const st = oceana(KNTU_9DEC[0])
    const hours = WX.times.map((t, i) => ({ at: new Date(t), tempC: (WX.values.temperature_2m as number[])[i] }))
    const d = todayHiLo(st, hours, tempNow([st], 7.2, NOW), NOW, ZONE)
    expect(d.loC).toBe(1.1)
    expect(d.hiC).toBe(11.7)
  })
  it("the week's Today row widens to the day's own, and feels-like moves with the station's miss", () => {
    expect(todayRow(7.2, 11.7, { loC: 1.1, hiC: 11.7, observed: true })).toEqual({ lo: 1.1, hi: 11.7 })
    expect(todayRow(7.2, 11.7, { loC: 1.1, hiC: 11.7, observed: false })).toEqual({ lo: 7.2, hi: 11.7 })
    const n = tempNow([oceana(KNTU_9DEC[0])], 7.2, NOW)
    expect(feelsNow(5, 7.2, n)).toBeCloseTo(5 + (1.1 - 7.2), 6)
    expect(feelsNow(5, 7.2, tempNow([], 7.2, NOW))).toBe(5)
    expect(feelsNow(null, 7.2, n)).toBeNull()
  })
})

describe('the day\'s reports reach the phone (only the station id is sent)', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('/api/metar takes an hours count 1..30, else none', () => {
    expect(hoursOf({ station: 'KNTU', hours: 24 })).toBe(24)
    expect(hoursOf({ station: 'KNTU' })).toBeNull()
    expect(hoursOf({ station: 'KNTU', hours: MAX_HOURS + 1 })).toBeNull()
    expect(hoursOf({ station: 'KNTU', hours: 2.5 })).toBeNull()
  })
  it('/api/metar with hours: the latest, and that station\'s reports of those hours', async () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', async (u: string) => (asked.push(String(u)), new Response([...KNTU_9DEC, 'METAR KORF 091151Z 24005KT 10SM CLR 06/04 A3018'].join('\n'))))
    const r = (await (await POST(new Request('http://x/api/metar', { method: 'POST', body: JSON.stringify({ station: 'KNTU', hours: 24 }) }))).json()) as { metar: string; metars: string[] }
    expect(asked[0]).toContain('ids=KNTU&format=raw&hours=24')
    expect(r.metar).toBe(KNTU_9DEC[0])
    expect(r.metars).toEqual(KNTU_9DEC)
    const old = (await (await POST(new Request('http://x/api/metar', { method: 'POST', body: JSON.stringify({ station: 'KNTU' }) }))).json()) as { metar: string; metars?: string[] }
    expect(asked[1]).toContain('hours=2')
    expect(old.metars).toBeUndefined()
  })
  it('the station store asks for HISTORY_HOURS and keeps the earlier reports beside the latest', async () => {
    const bodies: string[] = []
    const fake = async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url)
      if (u === '/api/metar') {
        bodies.push(String(init?.body))
        return new Response(JSON.stringify({ metar: KNTU_9DEC[0], metars: KNTU_9DEC }))
      }
      return new Response('{}', { status: 404 })
    }
    const got = await nearWind({ lat: 36.8436, lon: -75.9713 }, NOW, fake as typeof fetch)
    const kntu = got.readings.find((r) => r?.station.id === 'KNTU') ?? null
    expect(JSON.parse(bodies.find((b) => b.includes('KNTU')) ?? '{}')).toEqual({ station: 'KNTU', hours: HISTORY_HOURS })
    expect(kntu?.past).toEqual(KNTU_9DEC.slice(1))
    expect(kntu?.station.name).toBe('Oceana')
  })
})
