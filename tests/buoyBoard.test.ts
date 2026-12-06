import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST, NDBC_TIMEOUT_MS, parseRealtime, parseRealtimeWater } from '../api/buoy.ts'
import { boardFrom, BUOY_ANSWER_MS, buoyAge, nearestSites, type BuoyAnswer } from '../src/core/buoyBoard.ts'
import { NDBC_BUOYS } from '../src/data/ndbc.ts'
import { readFileSync } from 'node:fs'
import { askBuoyOnce, BUOY_TIMEOUT_MS, BUOY_WITHIN_KM, BUOYS_SHOWN, nearestBuoys, readBuoyBody, SAME_WATER_DEG, type OkBuoyReading } from '../src/lib/buoy.ts'
import { boardOf, BUOY_CANDIDATES, type Asked } from '../src/lib/useBuoyPage.ts'

/*
 * SIMPLE-5 addendum 5, F2 (6 Dec, 8:58 AM, Sandbridge): "No buoy reading"
 * and "Asking the nearest buoys…" on screen at once, and nothing ever loaded.
 * The panel now has one state (src/core/buoyBoard.ts), asks at once, and
 * says "Buoys didn't answer" after 8 s.
 */

/* NDBC realtime2, as published 6 Dec 2026 (fetched 17:02Z), the head of each file. MM is missing. */
const NDBC_44099 = `#YY  MM DD hh mm WDIR WSPD GST  WVHT   DPD   APD MWD   PRES  ATMP  WTMP  DEWP  VIS PTDY  TIDE
#yr  mo dy hr mn degT m/s  m/s     m   sec   sec degT   hPa  degC  degC  degC  nmi  hPa    ft
2026 12 06 16 26  MM   MM   MM   0.7     5   4.1  69     MM    MM  14.1    MM   MM   MM    MM
2026 12 06 15 56  MM   MM   MM   0.7     5   4.0  69     MM    MM  14.1    MM   MM   MM    MM
2026 12 06 15 26  MM   MM   MM   0.7     5   4.0  90     MM    MM  14.0    MM   MM   MM    MM
`
/* 44014: the newest line has only the water; the next has waves but no period (DPD MM). */
const NDBC_44014 = `#YY  MM DD hh mm WDIR WSPD GST  WVHT   DPD   APD MWD   PRES  ATMP  WTMP  DEWP  VIS PTDY  TIDE
#yr  mo dy hr mn degT m/s  m/s     m   sec   sec degT   hPa  degC  degC  degC  nmi  hPa    ft
2026 12 06 16 30  MM   MM   MM    MM    MM    MM  MM     MM    MM  17.5    MM   MM   MM    MM
2026 12 06 16 20  MM   MM   MM   1.0    MM   4.3  45     MM    MM  17.4    MM   MM   MM    MM
2026 12 06 16 10  MM   MM   MM   1.0     5   4.3  45     MM    MM    MM    MM   MM   MM    MM
`
const IDENTITY = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const SANDBRIDGE = { lat: 36.722, lon: -75.927 }
const VB = { lat: 36.85, lon: -75.98 }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('NDBC realtime2 text, as published (api/buoy.ts)', () => {
  it('44099: the newest line, every value', () => {
    expect(parseRealtime(NDBC_44099)).toEqual({ at: '2026-12-06T16:26:00Z', waveM: 0.7, periodS: 5, fromDeg: 69 })
    expect(parseRealtimeWater(NDBC_44099)).toEqual({ at: '2026-12-06T16:26:00Z', c: 14.1 })
  })

  it('44014: a line with no waves is passed over; a missing period stays missing (null), never 0', () => {
    expect(parseRealtime(NDBC_44014)).toEqual({ at: '2026-12-06T16:20:00Z', waveM: 1, periodS: null, fromDeg: 45 })
    /* The water has its own, newer time. */
    expect(parseRealtimeWater(NDBC_44014)).toEqual({ at: '2026-12-06T16:30:00Z', c: 17.5 })
  })

  it('the function asks NDBC with the project identification and a time limit under the phone’s', async () => {
    const seen: { url: string; ua: string | null; signal: boolean }[] = []
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      seen.push({ url, ua: new Headers(init?.headers).get('user-agent'), signal: init?.signal instanceof AbortSignal })
      return new Response(url.endsWith('.txt') ? NDBC_44014 : 'nothing', { status: url.endsWith('.txt') ? 200 : 404 })
    })
    const r = await POST(new Request('http://x/api/buoy', { method: 'POST', body: JSON.stringify({ station: '44014' }) }))
    const body = (await r.json()) as Record<string, unknown>
    expect(body).toMatchObject({ status: 'ok', station: '44014', waveM: 1, periodS: null, fromDeg: 45, water: { at: '2026-12-06T16:30:00Z', c: 17.5 } })
    expect(seen.map((s) => s.url)).toEqual(['https://www.ndbc.noaa.gov/data/realtime2/44014.txt', 'https://www.ndbc.noaa.gov/data/realtime2/44014.spec'])
    expect(seen.every((s) => s.ua === IDENTITY && s.signal)).toBe(true)
    expect(NDBC_TIMEOUT_MS).toBeLessThan(BUOY_TIMEOUT_MS)
  })

  it('CHLV2 (Chesapeake Light, gone since 2016): NDBC 404 is "unavailable", not a reading', async () => {
    vi.stubGlobal('fetch', async () => new Response('Not Found', { status: 404 }))
    const r = await POST(new Request('http://x/api/buoy', { method: 'POST', body: JSON.stringify({ station: 'CHLV2' }) }))
    expect(await r.json()).toEqual({ status: 'unavailable', message: 'NDBC answered HTTP 404.' })
  })
})

describe('which buoys (distances from src/core/geo.ts)', () => {
  it('Sandbridge, facing 73°: Cape Henry first; Thimble Shoal (the bay mouth) is not on its water', () => {
    const near = nearestBuoys(SANDBRIDGE, 3, 73)
    expect(near[0].id).toBe('44099')
    expect(near.map((b) => b.id)).not.toContain('44087')
    expect(near[0].km).toBeGreaterThan(25)
    expect(near[0].km).toBeLessThan(31)
  })

  it('the panel asks the nearest few whatever the water, so the facing never holds the ask', () => {
    const asked = nearestSites(NDBC_BUOYS, VB, BUOY_CANDIDATES, null, 150, 90).map((b) => b.id)
    expect(asked[0]).toBe('44099')
    expect(asked).toContain('44087')
    expect(asked.length).toBe(BUOY_CANDIDATES)
  })
})

const ok = (id: string): OkBuoyReading => {
  const buoy = nearestBuoys(VB, 8, null).find((b) => b.id === id)
  if (buoy === undefined) throw new Error(id)
  return { status: 'ok', buoy, at: new Date('2026-12-06T16:26:00Z'), waveM: 0.7, periodS: 5, fromDeg: 69, split: null, water: null }
}

describe('the panel has one state (src/core/buoyBoard.ts boardFrom)', () => {
  it('loading → data: waits for every buoy, then shows the ones that read', () => {
    const answers: (BuoyAnswer<OkBuoyReading> | undefined)[] = [undefined, undefined]
    expect(boardFrom(answers, false)).toEqual({ kind: 'loading' })
    answers[0] = { ok: ok('44099') }
    expect(boardFrom(answers, false).kind).toBe('loading')
    answers[1] = 'unreachable'
    const b = boardFrom(answers, false)
    expect(b.kind).toBe('data')
    expect(b.kind === 'data' ? b.readings.map((r) => r.buoy.id) : []).toEqual(['44099'])
  })

  it('loading → timeout after 8 s with no waves; a buoy that answered by then is shown', () => {
    expect(BUOY_ANSWER_MS).toBe(8_000)
    expect(boardFrom([undefined, undefined], true)).toEqual({ kind: 'timeout' })
    expect(boardFrom([undefined, { ok: ok('44099') }], true).kind).toBe('data')
    /* Nobody could be reached: the same "didn't answer", not a reason that was never given. */
    expect(boardFrom(['unreachable', 'unreachable'], false)).toEqual({ kind: 'timeout' })
  })

  it('none: every buoy answered, none with waves on this water, and why', () => {
    expect(boardFrom([{ none: 'Buoy 44099 reports no waves lately.' }, 'unreachable'], false)).toEqual({ kind: 'none', reason: 'Buoy 44099 reports no waves lately.' })
    expect(boardFrom([{ ok: ok('44087') }], false, () => []).kind).toBe('none')
  })

  it('never two states: every mix of answers and the clock gives exactly one kind', () => {
    const kinds = new Set<string>()
    const options: (BuoyAnswer<OkBuoyReading> | undefined)[] = [undefined, 'unreachable', { none: 'no waves' }, { ok: ok('44099') }]
    for (const a of options)
      for (const b of options)
        for (const t of [false, true]) {
          const board = boardFrom([a, b], t)
          expect(['loading', 'data', 'none', 'timeout']).toContain(board.kind)
          kinds.add(board.kind)
        }
    expect([...kinds].sort()).toEqual(['data', 'loading', 'none', 'timeout'])
  })

  it('the hook’s board: another spot’s or an earlier round’s answers are "loading", none within reach is "none", the facing picks the water', () => {
    const asked = { key: 'a', round: 0, answers: [{ ok: ok('44099') }, { ok: ok('44087') }], timedOut: false }
    expect(boardOf(asked, 'b', 0, 2, VB, null)).toEqual({ kind: 'loading' })
    expect(boardOf(asked, 'a', 1, 2, VB, null)).toEqual({ kind: 'loading' })
    expect(boardOf(null, 'a', 0, 2, VB, null)).toEqual({ kind: 'loading' })
    expect(boardOf(null, 'a', 0, 0, VB, null)).toEqual({ kind: 'none', reason: 'No NDBC buoy within 150 km of this spot.' })
    const all = boardOf(asked, 'a', 0, 2, VB, null)
    expect(all.kind === 'data' ? all.readings.map((r) => r.buoy.id) : []).toEqual(['44099', '44087'])
    const ocean = boardOf(asked, 'a', 0, 2, VB, 100)
    expect(ocean.kind === 'data' ? ocean.readings.map((r) => r.buoy.id) : []).toEqual(['44099'])
  })

  it('loading → timeout → Retry → loading → data (the hook’s rounds, as useBuoyPage drives them)', () => {
    let asked: Asked | null = null
    expect(boardOf(asked, 'a', 0, 1, VB, null).kind).toBe('loading')
    /* BUOY_ANSWER_MS: the clock comes back before any buoy. */
    asked = { key: 'a', round: 0, answers: [undefined], timedOut: true }
    expect(boardOf(asked, 'a', 0, 1, VB, null).kind).toBe('timeout')
    /* Retry: round 1; round 0's record is not this round's, so the panel is asking again, and only that. */
    expect(boardOf(asked, 'a', 1, 1, VB, null).kind).toBe('loading')
    asked = { key: 'a', round: 1, answers: [{ ok: ok('44099') }], timedOut: false }
    expect(boardOf(asked, 'a', 1, 1, VB, null).kind).toBe('data')
  })
})

describe('one buoy, asked once (src/lib/buoy.ts askBuoyOnce)', () => {
  const pick = nearestBuoys(VB, 1, null)[0]

  it('a reading with its water and their times; a missing period stays null', async () => {
    const fake = (async () => Response.json({ status: 'ok', station: '44014', at: '2026-12-06T16:20:00Z', waveM: 1, periodS: null, fromDeg: 45, wind: null, water: { at: '2026-12-06T16:30:00Z', c: 17.5 }, spec: null })) as typeof fetch
    const a = await askBuoyOnce(pick, fake)
    expect(a !== 'unreachable' && 'ok' in a ? { p: a.ok.periodS, w: a.ok.water } : null).toEqual({ p: null, w: { at: new Date('2026-12-06T16:30:00Z'), c: 17.5 } })
  })

  it('no answer, a server error, or an NDBC 404 relayed', async () => {
    expect(await askBuoyOnce(pick, (async () => Promise.reject(new TypeError('Load failed'))) as typeof fetch)).toBe('unreachable')
    expect(await askBuoyOnce(pick, (async () => new Response('oops', { status: 500 })) as typeof fetch)).toBe('unreachable')
    expect(await askBuoyOnce(pick, (async () => Response.json({ status: 'unavailable', message: 'NDBC answered HTTP 404.' })) as typeof fetch)).toEqual({ none: `Buoy ${pick.id} reports no waves lately.` })
  })

  it('asks once: a failure is not retried behind the panel', async () => {
    let calls = 0
    await askBuoyOnce(pick, (async () => {
      calls += 1
      throw new TypeError('Load failed')
    }) as typeof fetch)
    expect(calls).toBe(1)
  })

  it('water missing from the body is null, never 0', () => {
    const r = readBuoyBody(pick, { status: 'ok', at: '2026-12-06T16:26:00Z', waveM: 0.7, water: null })
    expect(r.status === 'ok' ? r.water : 'x').toBeNull()
  })
})

describe('the age of a reading', () => {
  it('minutes, hours, days; a phone clock behind says just now', () => {
    const at = new Date('2026-12-06T16:26:00Z')
    expect(buoyAge(at, new Date('2026-12-06T17:01:00Z'))).toBe('35 min ago')
    expect(buoyAge(at, new Date('2026-12-06T19:26:00Z'))).toBe('3 h ago')
    expect(buoyAge(at, new Date('2026-12-06T16:20:00Z'))).toBe('just now')
  })
})

describe('the live smoke script asks what the panel asks', () => {
  it('scripts/live-buoys.mjs carries the app’s numbers', () => {
    const text = readFileSync('scripts/live-buoys.mjs', 'utf8')
    expect(BUOY_TIMEOUT_MS).toBe(8_000)
    expect(text).toContain(`WITHIN_KM = ${BUOY_WITHIN_KM}, SAME_WATER_DEG = ${SAME_WATER_DEG}, CANDIDATES = ${BUOY_CANDIDATES}, SHOWN = ${BUOYS_SHOWN}, PHONE_TIMEOUT_MS = 8_000`)
  })
})
