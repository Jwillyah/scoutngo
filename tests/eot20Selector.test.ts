/*
 * TIDES-1 4: the order is NOAA within 50 km, then EOT20's model tide, then
 * "No tide station nearby", one selector for every screen. The phone
 * checklist, as tests: Bluff Beach (Panama) gets a model tide with its curve
 * and NOAA is never asked; Sandbridge stays NOAA; and after a first visit
 * the model tide is still there with no network at all.
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MODEL_TIDE_LABEL, MODEL_TIDE_SHORT, modelTideWanted, nearestStationKm } from '../src/core/modelTide.ts'
import { parseStations } from '../src/lib/noaa.ts'
import { EOT20_KEY, eot20Allowed, eot20Covered } from '../src/lib/eot20Tide.ts'
import { clearTides, tideAnswer, tideNoneWords, tideTable } from '../src/lib/useTide.ts'
import { tideStationLine } from '../src/lib/planChips.ts'

const BLUFF = { lat: 9.395, lon: -82.215 }
const SANDBRIDGE = { lat: 36.7313, lon: -75.9446 }
const src = (f: string) => readFileSync(f, 'utf8')

let store: Record<string, string> = {}
let asked: string[] = []
let offline = false
beforeEach(() => {
  store = {}
  asked = []
  offline = false
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
  vi.stubGlobal('fetch', async (url: string) => {
    const u = String(url)
    asked.push(u)
    if (offline) throw new TypeError('Failed to fetch')
    const tile = u.match(/^\/tides\/eot20\/([a-z0-9]+)\.bin$/)
    if (tile !== null) return new Response(readFileSync(`public/tides/eot20/${tile[1]}.bin`), { status: 200 })
    return new Response('', { status: 404 })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  clearTides()
})

describe('the model tide, EOT20 on the phone', () => {
  it('Bluff Beach: a model tide with its curve, the label on every screen, and NOAA never asked', async () => {
    expect(eot20Covered(BLUFF)).toBe(true)
    const t = await tideAnswer(BLUFF, new Date('2026-12-25T15:00:00Z'))
    expect(t.status).toBe('model')
    const table = tideTable(t)
    expect(table?.model).toBe(true)
    expect(table?.extremes.length).toBeGreaterThan(10)
    expect(table?.curve.length).toBeGreaterThan(96)
    expect(asked.some((u) => u.includes('tidesandcurrents'))).toBe(false)
    /* The tile asked is the box, never the spot (the first test in the file asks it; the phone keeps it after). */
    const tiles = asked.filter((u) => u.startsWith('/tides/'))
    expect(tiles.length).toBeGreaterThan(0)
    for (const u of tiles) expect(u).toMatch(/^\/tides\/eot20\/[ns]\d{2}[ew]\d{3}\.bin$/)
    expect(asked.every((u) => !/[?&](lat|latitude)=/.test(u))).toBe(true)
    expect(tideStationLine(t)).toBe(`Tide · ${MODEL_TIDE_SHORT}`)
    expect(tideNoneWords(t, { waiting: 'Waiting for NOAA.' })).toBe(MODEL_TIDE_LABEL)
    expect(MODEL_TIDE_LABEL).toBe('Model tide · EOT20 · ±15 min')
  })
  it('airplane mode after a first visit: the node is kept on the phone and the tide still comes', async () => {
    await tideAnswer(BLUFF, new Date('2026-12-25T15:00:00Z'))
    expect(Object.keys(store).some((k) => k.startsWith(EOT20_KEY))).toBe(true)
    clearTides()
    offline = true
    asked = []
    const t = await tideAnswer(BLUFF, new Date('2026-12-27T15:00:00Z'))
    expect(t.status).toBe('model')
    expect(tideTable(t)?.extremes.length).toBeGreaterThan(10)
    expect(asked.some((u) => u.startsWith('/tides/'))).toBe(false)
  })
  it('Sandbridge stays NOAA: a station within 50 km, so the model is never wanted', () => {
    const stations = parseStations(JSON.parse(src('tests/data/tide-stations-curated.json')))
    const km = nearestStationKm(SANDBRIDGE, stations)
    expect(km).not.toBeNull()
    expect(km ?? 99).toBeLessThan(50)
    expect(modelTideWanted(km)).toBe(false)
  })
  it('the order in useTide: NOAA within 50 km, then EOT20, then no station nearby', () => {
    const s = src('src/lib/useTide.ts')
    const eot = s.indexOf('if (modelTideWanted(nearKm)) {')
    expect(eot).toBeGreaterThan(s.indexOf('const nearKm = closest?.distanceKm ?? null'))
    expect(eot).toBeLessThan(s.indexOf("setInfo({ status: 'no-station', nearestKm: closest.distanceKm"))
  })
  it('where a checked station failed (a bay or inlet), its area keeps NOAA only', () => {
    expect(eot20Allowed({ lat: 36.95, lon: -76.33 })).toBe(false)
    expect(eot20Allowed({ lat: 35.8, lon: -75.55 })).toBe(false)
    expect(eot20Allowed(BLUFF)).toBe(true)
  })
  it('every screen draws the tide from the one selector', () => {
    for (const f of ['SurfGlass', 'SurfTapIn', 'FishPage', 'TidePageV2']) expect(src(`src/components/${f}.tsx`), f).toContain('tideTable(tide)')
    expect(src('src/components/TileHome.tsx')).toContain('line: [{ text: modelTide ? MODEL_TIDE_SHORT :')
  })
})
