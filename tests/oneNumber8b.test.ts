import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { chartSpan, hourHolding, modelHours } from '../src/core/windCharts.ts'
import { afterRows, afterRowsWords, beachSideWord, calmDetail, heightGrid, hourRows } from '../src/core/windPage.ts'
import { windLines } from '../src/core/markerReadout.ts'
import { rainBarsDrawn, rainStripShown, weatherStrip } from '../src/core/homeWeather.ts'
import { skyNowLine, type WeatherSkyNow } from '../src/core/weatherSkyNow.ts'
import type { RainNow } from '../src/core/rainNow.ts'
import { SURF_SPOTS } from '../src/data/surfSpots.ts'
import { oceanFacing } from '../src/lib/waterNear.ts'
import { oneWindPage } from '../src/lib/windNow.ts'
import { parseWindModels } from '../src/lib/windModelsData.ts'
import { BRIEF_WIND_NAMES, hourlyAt, parseHourly, type Hourly } from '../src/lib/tideSheetData.ts'
import { clearTempHold, tempNowHere } from '../src/lib/tempNowHere.ts'
import { rainChanceAt } from '../src/lib/rainChanceHere.ts'

/*
 * SIMPLE-8b: ONE NUMBER, ONE WORD (0.2, 1.9 BUG, 1.12). Each block names the
 * morning it comes from; each would have failed on the code before it.
 */
const KT = 1.943844
const fix = (f: string): unknown => JSON.parse(readFileSync(`tests/data/wind-2026-12-09-vb/${f}`, 'utf8'))
const VENUE = { lat: 36.8985, lon: -75.9873 }
const WX: Hourly = parseHourly(fix('wind.json'), BRIEF_WIND_NAMES) as Hourly
const MODELS = parseWindModels(fix('windModels.json'), VENUE)
const NOW = new Date('2026-12-09T13:32:00Z')
const NY = 'America/New_York'
const kt = (mps: number | null | undefined) => (mps == null ? null : Math.round(mps * KT))

describe('0.2: the Wind page\'s wind now is the hour that holds now in the series it draws', () => {
  /* The wind audit's pier: the briefing refused, a station 34 min old far under the models (Oceana 02007KT under 25 kt). */
  const STATION = { at: new Date(NOW.getTime() - 34 * 60_000), mps: 7 / KT, fromDeg: 20, gustMps: null }
  const span = chartSpan(NOW)
  it('with the briefing silent, the big word is the models\' hour leaned to the station, not their raw median', () => {
    expect(MODELS).not.toBeNull()
    const m = MODELS as NonNullable<typeof MODELS>
    /* Push the models well over the station, as the audit's 10-15 m/s from the north. */
    const strong = { ...m, byLevel: { ...m.byLevel, ground: m.byLevel.ground.map((h) => (h === undefined ? h : { ...h, median: 12.9, from: 0, gust: 20 })) } }
    const { picked, shared } = oneWindPage(null, null, strong, span, STATION, NOW)
    expect(picked.from).toBe('models')
    const raw = hourHolding(modelHours(strong.hours, strong.byLevel.ground, span), span, NOW)
    expect(kt(raw?.mps)).toBe(25)
    const first = hourHolding(picked.hours, span, NOW)
    const grid = heightGrid(picked.hours, Array.from({ length: span.hours }, () => null), span, NOW, null)
    const ground = grid.rows.find((r) => r.ft === 0)?.cells[0]?.mps ?? null
    /* Before: shared was the raw median (25) over a leaned line. */
    expect(kt(shared?.mps)).toBe(kt(first?.mps))
    expect(kt(ground)).toBe(kt(shared?.mps))
    expect(kt(shared?.mps)).toBeLessThan(20)
    expect(hourRows(picked.hours, span, NOW, shared)[0]?.mps).toBe(shared?.mps)
  })
  it('with the briefing, it is windAt itself: the line\'s first hour, the grid\'s ground cell', () => {
    for (const obs of [null, STATION]) {
      const { picked, shared } = oneWindPage(WX, null, MODELS, span, obs, NOW)
      expect(picked.from).toBe('forecast')
      expect(kt(hourHolding(picked.hours, span, NOW)?.mps)).toBe(kt(shared?.mps))
    }
  })
})

describe('1.12 Wind: calm rows keep their number; the rest of the 24 h is said', () => {
  const say = (mps: number) => `${Math.round(mps * KT)} kt`
  const span = { from: new Date('2026-12-10T13:00:00Z'), hours: 24 }
  const now = new Date('2026-12-10T13:47:00Z')
  /* 10 Dec 8:47 AM: calm (3-4 kt W) to 6 PM, then building to 13 kt from the W after midnight. */
  const hours = Array.from({ length: 24 }, (_, i) => ({ mps: (i < 15 ? 3.5 : 3.5 + (i - 14) * 1.2) / KT, gustMps: null, fromDeg: 270 }))
  it('a calm row says "3 kt W" small beside "Calm"', () => {
    const rows = hourRows(hours, span, now, null)
    expect(rows.every((r) => r.calm)).toBe(true)
    expect(calmDetail(rows[0].mps, rows[0].fromDeg, say)).toBe('4 kt W')
    expect(calmDetail(1 / KT, 270, say)).toBe('1 kt')
    expect(calmDetail(9 / KT, 270, say)).toBeNull()
  })
  it('the list ends with "Builds to 13 kt from the W after …" when the wind builds past the last row', () => {
    const rows = hourRows(hours, span, now, null)
    const a = afterRows(rows, hours, span)
    expect(a?.kind).toBe('builds')
    expect(afterRowsWords(a, say, NY)).toMatch(/^Builds to 1[34] kt from the W after (1[012]|[1-9])[ap]$/)
    const flat = hours.map((h) => ({ ...h, mps: 3.5 / KT }))
    expect(afterRows(hourRows(flat, span, now, null), flat, span)).toBeNull()
  })
  it('the map\'s readout says calm by the same 5 kt, with the number: "Calm · 4 kt W", no side', () => {
    expect(windLines(4, 270, null, 'kt', 'offshore')).toEqual(['Calm · 4 kt W'])
    expect(windLines(2, 270, null, 'kt', 'offshore')).toEqual(['Calm'])
    expect(windLines(6, 0, null, 'kt', 'cross-offshore')).toEqual(['6 kt N', 'cross-offshore'])
  })
})

describe('1.9 BUG: the map\'s side word is the At the beach card\'s', () => {
  const vb = SURF_SPOTS.find((s) => s.id === 'vb-fishing-pier')?.facing as number
  const mps = 6 / KT
  it('Virginia Beach (the oceanfront faces about east): N is along the beach, E onshore, W offshore', () => {
    expect(vb).toBe(100)
    /* At the pier's measured 100°, N is 100° off the facing: the cross-shore family, offshore side. Never "onshore". */
    expect(beachSideWord(mps, 0, vb)).toBe('cross-offshore')
    expect(beachSideWord(mps, 0, 90)).toBe('cross-shore')
    expect(beachSideWord(mps, 90, vb)).toBe('onshore')
    expect(beachSideWord(mps, 270, vb)).toBe('offshore')
  })
  it('calm says no side; a bay has no beach side (the Wind page says On the water there)', () => {
    expect(beachSideWord(3 / KT, 90, vb)).toBeNull()
    expect(oceanFacing({ facing: 5, byCircle: 5, byNearest: 5, side: 'enclosed', beachAt: VENUE })).toBeNull()
    expect(oceanFacing({ facing: 100, byCircle: 100, byNearest: 100, side: 'open', beachAt: VENUE })).toBe(100)
    expect(oceanFacing('inland')).toBeNull()
  })
})

describe('1.12 Numbers that disagree', () => {
  afterEach(() => clearTempHold())
  /* Oceana (6 km) reports at :56, Fentress (4 km here) at :58; a report is now for 60 min. */
  const metar = (id: string, at: Date, c: number) => `METAR ${id} ${String(at.getUTCDate()).padStart(2, '0')}${at.toISOString().slice(11, 16).replace(':', '')}Z 00000KT 10SM OVC020 ${String(c).padStart(2, '0')}/01 A3019`
  const t = (hhmm: string) => new Date(`2026-12-10T${hhmm}:00Z`)
  const reports = (fentressAt: Date) => ({ reports: [
    { id: 'KNTU', name: 'Oceana', km: 6, at: t('12:56'), raw: metar('KNTU', t('12:56'), 8) },
    { id: 'KNFE', name: 'Fentress', km: 4, at: fentressAt, raw: metar('KNFE', fentressAt, 7) },
  ] })
  it('temperature: the home and the Weather page, minutes apart, name one station', () => {
    /* 7:59 AM: Fentress's 6:58 report has aged out, its 7:58 one not yet asked: Oceana. */
    const home = tempNowHere(null, reports(t('11:58')), t('12:59'), NY)
    expect(home.now.station?.name).toBe('Oceana')
    /* 8:01 AM: the store has Fentress's 7:58 report. Before: the page said Fentress. */
    const page = tempNowHere(null, reports(t('12:58')), t('13:01'), NY)
    expect(page.now.station?.name).toBe('Oceana')
    expect(page.now.tempC).toBe(home.now.tempC)
    expect([page.loC, page.hiC]).toEqual([home.loC, home.hiC])
  })
  it('temperature: with nothing held, the nearest fresh station, as before', () => {
    expect(tempNowHere(null, reports(t('12:58')), t('13:01'), NY).now.station?.name).toBe('Fentress')
  })
  it('rain: the Weather page reads the home strip\'s series, hour for hour', () => {
    const now = new Date('2026-12-09T13:20:00Z')
    const slots = weatherStrip({ now, timeZone: NY, lat: VENUE.lat, lon: VENUE.lon, hours: 12, hour: (at) => ({ icon: null, tC: null, rainPct: hourlyAt(WX, 'precipitation_probability', at) }) }).filter((s) => s.kind === 'hour')
    for (const s of slots) {
      const page = rainChanceAt(WX, s.at, now)
      if (s.rainPct !== null) expect(Math.round((page as number) * 100)).toBe(s.rainPct)
    }
    expect(rainChanceAt(null, slots[0].at, now)).toBeNull()
  })
  it('the sky word beside a station\'s temperature drops "· forecast"', () => {
    const n: WeatherSkyNow = { word: 'Overcast', icon: 'cloud', from: 'forecast', source: 'forecast', report: null }
    expect(skyNowLine(n, true)).toBe('Overcast')
    expect(skyNowLine(n)).toBe('Overcast · forecast')
  })
  it('the rain line: rain due in 75 min is words alone, no dashes before it; a wet quarter drawn reads as a bar', () => {
    const now = new Date('2026-12-10T13:00:00Z')
    const bars = Array.from({ length: 8 }, (_, k) => ({ from: new Date(now.getTime() + k * 15 * 60_000), to: new Date(now.getTime() + (k + 1) * 15 * 60_000), mm: k >= 5 ? 0.02 : 0, intensity: null }))
    const r: RainNow = { state: 'starting', intensity: null, startsAt: new Date(now.getTime() + 75 * 60_000), endsAt: null, endsBy: false, movingTowardDeg: null, bars, by: [] } as RainNow
    expect(rainStripShown(r, now)).toBe(false)
    expect(rainStripShown({ ...r, startsAt: new Date(now.getTime() + 20 * 60_000) }, now)).toBe(true)
    for (const b of rainBarsDrawn(bars.map((b) => ({ from: b.from.getTime(), mm: b.mm })))) expect(b.share * 16).toBeGreaterThanOrEqual(4)
  })
})

