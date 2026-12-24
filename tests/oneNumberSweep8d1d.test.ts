import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fogPhrase, HEAVY_RAIN_REASON, type FogHour } from '../src/core/fogRisk.ts'
import { rainCellWords, rainHour, weatherStrip } from '../src/core/homeWeather.ts'
import { rainLineOnTile } from '../src/core/homeRainLine.ts'
import { todayShown } from '../src/core/tempNow.ts'
import { formatClock } from '../src/core/timezone.ts'
import { nwsGustWords, summarySentences } from '../src/core/weatherGlass.ts'
import { bigTimeShown, sourceTag } from '../src/core/weatherMapV3.ts'

/*
 * SIMPLE-8d-1d 4, THE ONE-NUMBER SWEEP (batch-simple8d1.md section 4, found
 * 14 Dec): each value one selector, and every page that says it reads that
 * selector. Each case below is a number two pages said differently that day.
 */
const TZ = 'America/New_York'
const VB = { lat: 36.85, lon: -75.98 }
const src = (f: string): string => readFileSync(f, 'utf8')

describe("today's high: the header, the 7-day row and the 7 days page say one pair", () => {
  it('14 Dec: the day\'s own 67° (reports and hours) wins over the blend\'s 68° on the row as in the header', () => {
    const day = { hiC: (67 - 32) * (5 / 9), loC: (48 - 32) * (5 / 9) }
    const blend = { lo: (49 - 32) * (5 / 9), hi: (68 - 32) * (5 / 9) }
    const row = todayShown(blend.lo, blend.hi, day)
    expect(Math.round((row.hi as number) * 1.8 + 32)).toBe(67)
    expect(Math.round((row.lo as number) * 1.8 + 32)).toBe(48)
    /* Nothing of the day's own known: the blend's, never a blank. */
    expect(todayShown(blend.lo, blend.hi, { hiC: null, loC: null })).toEqual(blend)
  })
  it('the Weather page draws its header, its row and its 7 days page from todayShown', () => {
    const s = src('src/components/WeatherGlass.tsx')
    expect(s).toMatch(/d\.date === today \? todayShown\(d\.lo, d\.hi, tn\)/)
    expect(s).toMatch(/H:\{deg\(todayHL\.hi\)\} L:\{deg\(todayHL\.lo\)\}/)
    expect(s.match(/<DaysPage state=\{daysState \?\? state\}/g)).toHaveLength(2)
    expect(s).not.toMatch(/todayRow\(/)
  })
})

describe('rain: Now says rain when it is seen raining, and "Rain in 51 min" is said once', () => {
  it('Now under "Light rain now" says Rain, not the model\'s 35%', () => {
    const r = rainHour({ icon: 'cloud', pct: 35, mm: null, nowcastWet: true, now: true })
    expect(r).toEqual({ icon: 'rain', pct: null, wet: true, rainingNow: true })
    expect(rainCellWords(r)).toBe('Rain')
    /* A later hour keeps its chance. */
    expect(rainCellWords(rainHour({ icon: 'cloud', pct: 35, mm: 0.5, nowcastWet: false }))).toBe('35%')
    /* A station's rain (the sky word's wet icon) is seen too. */
    expect(rainHour({ icon: 'rain', pct: 35, mm: null, nowcastWet: false, now: true }).pct).toBeNull()
  })
  it('the home strip\'s Now slot carries it', () => {
    const now = new Date('2026-12-14T14:24:00Z')
    const h0 = Math.floor(now.getTime() / 3_600_000) * 3_600_000
    const slots = weatherStrip({ now, timeZone: TZ, lat: VB.lat, lon: VB.lon, hours: 3, hour: () => ({ icon: 'cloud', tC: 15, rainPct: 35, mm: 0 }), nowcast: [{ from: h0 + 15 * 60_000, mm: 0.4 }] })
    const hours = slots.filter((s) => s.kind === 'hour')
    expect(hours[0]).toMatchObject({ rainPct: null, rainNow: true })
    expect(hours[1].rainNow).toBeUndefined()
    expect(src('src/components/TileHome.tsx')).toMatch(/rainCellWords\(/)
    expect(src('src/components/WeatherGlass.tsx')).toMatch(/\{rainCellWords\(r\)\}/)
  })
  it('the tile leaves "Rain starts ~10:15 AM" to the rain card while the card is up', () => {
    const starts = { kind: 'starting' as const, text: 'Rain starts ~10:15 AM' }
    expect(rainLineOnTile(starts, true)).toBeNull()
    expect(rainLineOnTile(starts, false)).toEqual(starts)
    expect(rainLineOnTile({ kind: 'raining', text: 'Raining' }, true)).toEqual({ kind: 'raining', text: 'Raining' })
    expect(src('src/components/TileHome.tsx')).toMatch(/rainCard=\{moment\?\.kind === 'rain'\}/)
  })
})

describe('gusts: under an NWS alert, the NWS first, and our number says whose it is', () => {
  const sum = (nwsGust: string | null) =>
    summarySentences({ now: new Date('2026-12-14T14:24:00Z'), hours: [{ at: new Date('2026-12-14T20:00:00Z'), rain: 0, gustMps: 46 / 1.943844 }], rainLine: null, todayHiC: null, tomorrowHiC: null, clock: (d) => formatClock(d, TZ).replace(':00 ', ' '), speed: (m) => `${Math.round(m * 1.943844)} kt`, deg: (c) => `${c}`, nwsGust })
  it('reads the gust the NWS wrote', () => {
    expect(nwsGustWords([{ headline: 'Wind Advisory', description: 'Southwest winds 25 to 35 mph with gusts up to 45 mph expected.' }])).toBe('gusts up to 45 mph')
    expect(nwsGustWords([{ headline: 'Flood Watch', description: 'Heavy rain.' }])).toBeNull()
    expect(nwsGustWords(null)).toBeNull()
  })
  it('"NWS: gusts up to 45 mph. Forecast model: 46 kt around 3 PM."; with no alert, as before', () => {
    expect(sum('gusts up to 45 mph')).toContain('NWS: gusts up to 45 mph. Forecast model: 46 kt around 3 PM.')
    expect(sum(null)).toContain('Gusts to 46 kt around 3 PM.')
    /* SIMPLE-8d-2i, 1: the beach's alerts from the one list (src/core/beachAlerts.ts). */
    expect(src('src/components/WeatherGlass.tsx')).toMatch(/nwsGust: nwsGustWords\(listed\.beach\)/)
  })
})

describe('fog: never past, "tomorrow" when it is, never in a downpour', () => {
  const h = (iso: string, level: FogHour['level'], reasons: string[] = []): FogHour => ({ at: new Date(iso), level, kind: level === 'low' ? null : 'radiation', reasons, visMi: null, coastal: false })
  /* 14 Dec 9:24 AM: tomorrow's 5–6 AM. */
  const tomorrow = [h('2026-12-15T10:00:00Z', 'high')]
  it('says the day of a window on another day', () => {
    expect(fogPhrase(h('2026-12-14T14:24:00Z', 'low'), tomorrow, TZ)).toBe('Fog possible tomorrow 5–6 AM')
    expect(fogPhrase(h('2026-12-14T14:24:00Z', 'low'), [h('2026-12-14T22:00:00Z', 'high')], TZ)).toBe('Fog possible 5–6 PM')
  })
  it('a window that has ended is never said', () => {
    expect(fogPhrase(h('2026-12-14T14:24:00Z', 'low'), [h('2026-12-14T10:00:00Z', 'high')], TZ)).toBeNull()
  })
  it('in heavy rain now no fog ahead is said', () => {
    expect(fogPhrase(h('2026-12-15T01:00:00Z', 'low', [HEAVY_RAIN_REASON]), [h('2026-12-15T03:00:00Z', 'high')], TZ)).toBeNull()
  })
})

describe('satellite: the big time is the frame\'s, not "Now"', () => {
  it('a 1:10p frame at 1:34p says 1:10p over "SATELLITE · 1:10p"', () => {
    const now = Date.parse('2026-12-14T18:34:00Z')
    const tag = sourceTag({ layer: 'clouds', range: '24h', satellite: true, satelliteAt: new Date('2026-12-14T18:10:00Z'), timeZone: TZ })
    expect(tag.text).toBe('SATELLITE · 1:10p')
    expect(bigTimeShown(now, now, TZ, tag)).toBe('1:10p')
    expect(bigTimeShown(now, now, TZ, { text: 'RADAR · LIVE', kind: 'live' })).toBe('Now 1:34p')
    expect(src('src/components/WeatherMapV3.tsx')).toMatch(/bigTimeShown\(shown, now, timeZone, tag\)/)
  })
})
