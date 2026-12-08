import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { onGrid, upstreamFor } from '../api/forecast.ts'
import { homeCell, homeRequests } from '../api/home.ts'
import { spotStats } from '../src/core/spotSkill.ts'
import { nearestBuoys } from '../src/lib/buoy.ts'
import { fetchBriefWind, fetchMarine } from '../src/lib/tideSheetData.ts'
import { seaNow, surfNowFrom } from '../src/lib/useSurfNow.ts'
import { fetchWaveModels } from '../src/lib/waveModels.ts'
import { setForecastEdge } from '../src/lib/weatherStore.ts'
import { addLogRows, folderFor, isMorning, KEPT_SPOT_IDS, keptSpots, localClock, LOG_HEAD, morningPlan, SITE, trimNdbc } from '../scripts/surf-morning-plan.ts'
import { loadSurfMorning, ndbcAt } from './surfMorning.ts'

/*
 * KEEPING THE MORNING (SIMPLE-8). scripts/keep-surf-morning.mjs asks this
 * app's forecast cache for what the phones in a square got this hour; that
 * only works if its requests are the phone's, byte for byte (the CDN keys on
 * the whole query). Here the app's own fetchers send through a stubbed fetch
 * and the plan must match what they sent. Then the loader: a kept folder
 * (the 8 Dec 6:28 PM run, not a morning, every answer a MISS) reads back as
 * the surf call's inputs.
 */

const AT = new Date('2026-12-09T13:10:00Z') // 8:10 AM EST
afterEach(() => {
  setForecastEdge(null)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/** What the app's weather store sends through the cache for `ask`, at AT. */
async function sentBy(ask: () => Promise<unknown>): Promise<string[]> {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(AT)
  setForecastEdge('/api/forecast')
  const sent: string[] = []
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    sent.push(String(input))
    return new Response('{"error":true,"reason":"stub"}', { status: 400, headers: { 'content-type': 'application/json' } })
  })
  await ask().catch(() => null)
  return sent
}

describe('the keeper asks what the phone asks', () => {
  const plan = morningPlan(AT)

  it('the log spots, from the app\'s own list', () => {
    expect(plan.map((p) => p.spot.id)).toEqual([...KEPT_SPOT_IDS])
    expect(keptSpots().every((s) => s !== undefined && s.state === 'VA')).toBe(true)
  })

  for (const p of plan) {
    it(`${p.spot.name}: the sea, the wind and the wave models, as the weather store sends them`, async () => {
      expect(await sentBy(() => fetchMarine(p.spot.at))).toEqual([p.forecast.marine.url.slice(SITE.length)])
      expect(await sentBy(() => fetchBriefWind(p.spot.at))).toEqual([p.forecast.wind.url.slice(SITE.length)])
      expect(await sentBy(() => fetchWaveModels(p.spot.at))).toEqual([p.forecast.models.url.slice(SITE.length)])
    })

    it(`${p.spot.name}: each is cacheable at the cache (on the 0.05° grid, this hour), and the home's own request is the same upstream`, () => {
      for (const part of Object.values(p.forecast)) {
        const c = upstreamFor(part.url, AT)
        expect(c).toMatchObject({ ok: true, cacheable: true })
      }
      expect(homeCell(p.home, AT)).toMatchObject({ ok: true, cacheable: true })
      const cell = homeCell(p.home, AT) as { lat: number; lon: number }
      const home = homeRequests(cell.lat, cell.lon)
      const up = (u: string) => (upstreamFor(u, AT) as { upstream: string }).upstream
      const viaHome = (u: string) => up(`${SITE}/api/forecast?om=${new URL(u).host}${new URL(u).pathname}&${new URL(u).search.slice(1)}&hr=2026-12-09T13`)
      expect(viaHome(home.marine)).toBe(up(p.forecast.marine.url))
      expect(viaHome(home.wind)).toBe(up(p.forecast.wind.url))
    })

    it(`${p.spot.name}: the buoys are the ones the surf call reads (nearestBuoys on the spot's water), NDBC's two files each`, () => {
      expect(p.buoys.map((b) => b.id)).toEqual(nearestBuoys(p.spot.at, 3, p.spot.facing).map((b) => b.id))
      for (const b of p.buoys) expect([b.txt, b.spec]).toEqual([`https://www.ndbc.noaa.gov/data/realtime2/${b.id}.txt`, `https://www.ndbc.noaa.gov/data/realtime2/${b.id}.spec`])
    })
  }

  it("/api/home is asked as index.html's first script asks it: the 0.05° grid of the spot, the UTC hour", () => {
    const html = readFileSync('index.html', 'utf8')
    expect(html).toContain('var grid = function (v) { return (Math.round(v / 0.05) * 0.05).toFixed(2) }')
    expect(html).toContain("fetch('/api/home?lat=' + grid(at.lat) + '&lon=' + grid(at.lon) + '&hr=' + new Date().toISOString().slice(0, 13))")
    const grid = (v: number) => (Math.round(v / 0.05) * 0.05).toFixed(2)
    for (const p of plan) expect(p.home).toBe(`${SITE}/api/home?lat=${grid(p.spot.at.lat)}&lon=${grid(p.spot.at.lon)}&hr=2026-12-09T13`)
  })

  it('nothing about the user: every coordinate sent is the square, on the grid', () => {
    for (const p of plan) {
      for (const u of [...Object.values(p.forecast).map((f) => f.url), p.home]) {
        const q = new URL(u).searchParams
        for (const v of [q.get('latitude'), q.get('longitude'), q.get('lat'), q.get('lon')]) if (v !== null) expect(onGrid(v)).toBe(true)
      }
    }
  })
})

describe('the folder, the clock and the log', () => {
  it('local time names the folder; the morning is 5 to 11', () => {
    expect(localClock(new Date('2026-12-08T12:56:00Z'))).toEqual({ date: '2026-12-08', hhmm: '0756', day: 'Tue 8 Dec', time: '7:56 AM', hour: 7 })
    expect(folderFor(new Date('2026-12-08T23:28:00Z'), 'sandbridge')).toBe('tests/data/surf-mornings/2026-12-08-1828-sandbridge')
    expect([isMorning(7), isMorning(10), isMorning(11), isMorning(18), isMorning(4)]).toEqual([true, true, false, false, false])
  })

  it("NDBC's file is cut to its header and the last 24 h", () => {
    const text = ['#YY  MM DD hh mm WVHT', '#yr  mo dy hr mn    m', '2026 12 09 12 56 1.4', '2026 12 08 13 26 1.6', '2026 12 08 12 56 1.5', '2026 11 30 00 00 0.9', ''].join('\n')
    expect(trimNdbc(text, AT).split('\n')).toEqual(['#YY  MM DD hh mm WVHT', '#yr  mo dy hr mn    m', '2026 12 09 12 56 1.4', '2026 12 08 13 26 1.6', ''])
    expect(ndbcAt(text, new Date('2026-12-08T13:00:00Z')).split('\n').filter((l) => !l.startsWith('#') && l !== '')).toEqual(['2026 12 08 12 56 1.5', '2026 11 30 00 00 0.9'])
  })

  const md = ['## log', '', LOG_HEAD, '|---|---|---|---|---|---|---|', '| Tue 8 Dec | 7:56 AM | VB | 2–3 ft | 1–2 ft | | x |', '| Wed 9 Dec | | | | | | |', '| Thu 10 Dec | | | | | | |', '', 'after'].join('\n')
  const row = (day: string, spot: string) => ({ day, time: '8:10 AM', spot, notes: `kept tests/data/surf-mornings/x-${spot}/` })

  it("a day's empty row is replaced by the run's rows, ours / Surfline / buoy left empty", () => {
    const out = addLogRows(md, [row('Wed 9 Dec', 'North End'), row('Wed 9 Dec', 'Sandbridge')])!.split('\n')
    expect(out.slice(5, 8)).toEqual(['| Wed 9 Dec | 8:10 AM | North End | | | | kept tests/data/surf-mornings/x-North End/ |', '| Wed 9 Dec | 8:10 AM | Sandbridge | | | | kept tests/data/surf-mornings/x-Sandbridge/ |', '| Thu 10 Dec | | | | | | |'])
  })

  it("a day with rows already gets the run's after its last; a day not in the table, at the table's end; no table, null", () => {
    const tue = addLogRows(md, [row('Tue 8 Dec', 'North End')])!.split('\n')
    expect(tue[5]).toBe('| Tue 8 Dec | 8:10 AM | North End | | | | kept tests/data/surf-mornings/x-North End/ |')
    expect(tue[4]).toContain('| 7:56 AM |')
    const mon = addLogRows(md, [row('Mon 14 Dec', 'Sandbridge')])!.split('\n')
    expect(mon[7]).toContain('| Mon 14 Dec |')
    expect(mon[8]).toBe('')
    expect(addLogRows('no table here', [row('Wed 9 Dec', 'x')])).toBeNull()
  })

  it("the repo's own log has the table the keeper writes to", () => {
    expect(readFileSync('docs/batches/run-queue-3.md', 'utf8').split('\n').filter((l) => l.trim() === LOG_HEAD)).toHaveLength(1)
  })
})

describe('a kept folder reads back as the surf call\'s inputs', () => {
  const DIR = 'tests/data/surf-mornings/2026-12-08-1828-vb-north-end'
  const m = loadSurfMorning(DIR)
  const spot = keptSpots().find((s) => s.id === 'vb-north-end')!

  it('the meta says what it was: 6:28 PM, not a morning, the hour 23Z, every forecast a MISS (asked fresh, not a copy a phone saw)', () => {
    expect(m.meta!.hr).toBe('2026-12-08T23')
    expect(m.meta!.morning).toBe(false)
    expect(m.asked!.toISOString()).toBe('2026-12-08T23:28:48.584Z')
    expect(Object.values(m.meta!.forecast).map((f) => f.cache)).toEqual(['MISS', 'MISS', 'MISS'])
    expect(m.phonesCopy).toBe(false)
  })

  it("the kept requests are the plan's for that hour, so a later run asks the same thing", () => {
    const plan = morningPlan(m.asked!).find((p) => p.spot.id === 'vb-north-end')!
    for (const part of ['marine', 'wind', 'models'] as const) expect(m.meta!.forecast[part].url).toBe(plan.forecast[part].url)
    expect(m.meta!.home!.url).toBe(plan.home)
  })

  it('the sea, the wind, the wave models and the three buoys parse', () => {
    expect(m.marine.values.wave_height.some((v) => v !== null)).toBe(true)
    expect(m.wind.values.wind_speed_10m.some((v) => v !== null)).toBe(true)
    expect(m.models!.length).toBeGreaterThan(0)
    expect(m.buoyIds).toEqual(['44099', '44100', '44056'])
    const b = m.buoyAt('44099')
    expect(b.at.getTime()).toBeLessThanOrEqual(m.asked!.getTime())
    expect(m.asked!.getTime() - b.at.getTime()).toBeLessThan(3 * 3_600_000)
  })

  it('the surf call runs on it as on the phone: a size in words, the buoys nearest first', () => {
    const sea = m.seaAt(spot)
    expect(sea.buoys!.map((b) => b.status === 'ok' && b.buoy.id)).toEqual(['44099', '44100', '44056'])
    const read = surfNowFrom(sea, spotStats([], 0), m.asked!, 'America/New_York')
    expect(read.week[0].call?.words).toMatch(/^\d–\d+ ft$|^Flat$/)
    expect(seaNow(sea, m.asked!).parts.length).toBeGreaterThan(0)
    expect(m.seaAt(spot, { buoys: false }).buoys).toEqual([])
    expect(m.seaAt(spot, { models: true }).models!.length).toBe(m.models!.length)
  })

  it('every kept folder has a meta, the sea and the wind', () => {
    for (const d of readdirSync('tests/data/surf-mornings')) {
      const k = loadSurfMorning(`tests/data/surf-mornings/${d}`)
      expect(k.meta).not.toBeNull()
      expect(k.meta!.spot.id).toBe(d.replace(/^\d{4}-\d{2}-\d{2}-\d{4}-/, ''))
    }
  })
})
