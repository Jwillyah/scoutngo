import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COAST_CAMS } from '../src/data/coastCams.ts'
import { beachFor, nearestBeach } from '../src/lib/surfBeach.ts'
import { openCoastOrder, openCoastStation, tideStationOrder } from '../src/core/tideWater.ts'
import { parseStations } from '../src/lib/noaa.ts'

/*
 * POLISH-3b, 4: BUCHANAN CREEK ON THE SURF PAGE (25 Dec 11:40, a fresh install
 * near Norfolk: the Home Tide tile said "Buchanan Creek · low 6:14p, high
 * 11:20p" and the Surf page for Virginia Beach the same creek's times).
 *
 * THE CAUSE, PROVEN HERE: the Surf page asked the tide at the PIN
 * (src/components/SurfPageV2.tsx `useTide(venue, now)`), not at the surf
 * beach it was showing, and a pin by Lynnhaven is not an ocean spot, so its
 * order is the creek's (tideStationOrder below). A Surf Home's Tide tile did
 * the same (src/components/TileHome.tsx). Nothing was missing from storage:
 * Sandbridge read its own station that morning only because there the pin
 * is the beach. And a station that answered only because the first failed
 * was kept for the session (useTide's `chosen`) and put first on every
 * later ask.
 *
 * Stations: NOAA's list round Hampton Roads (tests/data/tide-stations-hampton-roads.json).
 * Every NOAA request is answered here; nothing reaches a live host.
 */
const LIST = parseStations(JSON.parse(readFileSync('tests/data/tide-stations-hampton-roads.json', 'utf8')))
/* "Near Norfolk": the pin the 21-25 Dec tiles were read at, by the Buchanan Creek entrance (tests/homeTideStation.test.ts). */
const NORFOLK_PIN = { lat: 36.8617, lon: -76.115 }
const DAY = new Date('2026-12-25T16:40:00Z')
const VB_OPEN_COAST = '8639168'
const BUCHANAN = '8638854'

const asked: string[] = []
let down = new Set<string>()
vi.mock('../src/lib/noaa.ts', async (orig) => {
  const real = await orig<typeof import('../src/lib/noaa.ts')>()
  return {
    ...real,
    fetchStations: async () => ({ status: 'ok', stations: LIST, cached: true }),
    fetchPredictions: async (id: string, at: Date) => {
      asked.push(id)
      if (down.has(id)) return { status: 'unavailable', reason: 'Could not reach NOAA.', unreachable: true }
      const t = at.getTime()
      return { status: 'ok', predictions: { extremes: [{ at: new Date(t + 3_600_000), feet: 3.4, kind: 'high' }, { at: new Date(t + 7.5 * 3_600_000), feet: 0.2, kind: 'low' }], curve: [], curveSource: 'derived' } }
    },
  }
})
/* No map tiles in a test: the coast's facing is not known (the tide's own wait, COAST_WAIT_MS, then on). */
vi.mock('../src/lib/coast.ts', async (orig) => ({ ...(await orig<object>()), coastFacing: async () => 'unavailable' }))

const { clearTides, OPEN_COAST_RETRYING, tideAnswer, tideNoneWords } = await import('../src/lib/useTide.ts')

beforeEach(() => {
  asked.length = 0
  down = new Set()
  clearTides()
})
afterEach(() => {
  vi.useRealTimers()
  clearTides()
})

describe('the cause: the pin is not the surf beach', () => {
  it('the pin by Lynnhaven reads the Buchanan Creek entrance, the 25 Dec tile and page', () => {
    expect(tideStationOrder(NORFOLK_PIN, LIST, 3)[0].station.id).toBe(BUCHANAN)
    expect(openCoastStation(LIST.find((s) => s.id === BUCHANAN)!)).toBe(false)
  })
  it('the Surf page and a Surf Home ask at the surf beach, its open-coast station only', () => {
    const page = readFileSync('src/components/SurfPageV2.tsx', 'utf8')
    expect(page).not.toMatch(/useTide\(venue, now\)/)
    expect(page).toMatch(/const tide = useTide\(spot, now, true\)/)
    const home = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(home).toMatch(/const surfTide = surfHomeOf\(show, persona\) && surf\.spot !== null/)
    expect(home).toMatch(/const tideHere = useTide\(tideSpot, now, surfTide\)/)
  })
})

describe('empty storage, near Norfolk: the Surf page tide is the Virginia Beach open-coast station', () => {
  const beach = beachFor(NORFOLK_PIN, null, null, COAST_CAMS)!
  it('the pin’s surf beach is Virginia Beach (the nearest cam’s), with no pick kept', () => {
    expect(beach).not.toBeNull()
    expect(beach.name).toBe(nearestBeach(NORFOLK_PIN, COAST_CAMS)!.name)
    expect(beach.name).toMatch(/^Virginia Beach/)
    expect(openCoastOrder(beach.at, LIST, 1)[0].station.id).toBe(VB_OPEN_COAST)
  })
  it('the Surf page’s ask answers with 8639168 Virginia Beach, never a creek, bay or harbour station', async () => {
    const t = await tideAnswer(beach.at, DAY, true)
    expect(t.status).toBe('ok')
    if (t.status !== 'ok') return
    expect(t.station.id).toBe(VB_OPEN_COAST)
    expect(asked).toEqual([VB_OPEN_COAST])
  })
  it('the open-coast station failing: "Tide unavailable, retrying", no creek in its place, asked again by itself', async () => {
    vi.useFakeTimers()
    down = new Set([VB_OPEN_COAST])
    const first = tideAnswer(beach.at, DAY, true)
    await vi.advanceTimersByTimeAsync(5000)
    const t = await first
    expect(t.status).toBe('unavailable')
    expect(tideNoneWords(t, { waiting: 'Asking for the tide…' })).toBe(OPEN_COAST_RETRYING)
    expect(tideNoneWords(t, { waiting: 'Asking for the tide…', reason: false })).toBe(OPEN_COAST_RETRYING)
    /* The retry (src/lib/retrying.ts, 5 s then 20 s) asks the same station again, and only it. */
    down = new Set()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(asked.every((id) => id === VB_OPEN_COAST)).toBe(true)
    expect(asked.length).toBeGreaterThanOrEqual(2)
    const back = await tideAnswer(beach.at, DAY, true)
    expect(back.status === 'ok' && back.station.id).toBe(VB_OPEN_COAST)
  })
})

describe('the general Home: the nearest station, named, and a fallback never kept', () => {
  it('a weather Home at the pin reads its nearest station (named on the tile), the Buchanan Creek entrance', async () => {
    const t = await tideAnswer(NORFOLK_PIN, DAY)
    expect(t.status === 'ok' && t.station.id).toBe(BUCHANAN)
  })
  it('the first station failing once: the next is shown, and the first is asked again and takes over', async () => {
    vi.useFakeTimers()
    down = new Set([BUCHANAN])
    const first = tideAnswer(NORFOLK_PIN, DAY)
    await vi.advanceTimersByTimeAsync(100)
    const t = await first
    expect(t.status === 'ok' && t.station.id).not.toBe(BUCHANAN)
    down = new Set()
    await vi.advanceTimersByTimeAsync(6000)
    const again = await tideAnswer(NORFOLK_PIN, DAY)
    expect(again.status === 'ok' && again.station.id).toBe(BUCHANAN)
  })
})

describe('the tap-in column never shrinks below its cards (audit-overflow, 27 Dec)', () => {
  it('.tipage__swipe grows but does not shrink, so the freshness line sits under the last row, not over it', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('src/styles/tapin.css', 'utf8')
    expect(css).toMatch(/\.tipage__swipe \{[^}]*flex: 1 0 auto;/)
  })
})
