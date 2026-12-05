import { describe, expect, it } from 'vitest'
import { checkWords, type LayerRead } from '../src/core/fireOutlook.ts'
import { moonSeenAtRise, moonSeenWords } from '../src/core/moonVisible.ts'
import { PATH_KM, type Layers, type ModelPath } from '../src/core/skyFire.ts'
import { clearWeatherStore } from '../src/lib/weatherStore.ts'
import { moonSeenFor } from '../src/lib/moonVisible.ts'
import { answer, FIXTURE_NOW } from '../scripts/gate/fixtures.mjs'

/*
 * "MOON VISIBLE AT RISE?" (Batch SIMPLE-4, Section 4.5): the sunset's gap
 * toward the sun (throughCloud), walked from the ground toward the moon at
 * MOON_LOOK_DEG through the forecast's low and mid cloud along its bearing.
 * Before: the moon cards said nothing about cloud.
 */
const path = (l: Partial<Layers>, model: ModelPath['model'] = 'gfs_seamless'): ModelPath => ({ model, samples: PATH_KM.map(() => ({ low: 0, mid: 0, high: 0, ...l })) })

describe('moon visible at rise', () => {
  it('a clear line toward the moon: likely', () => {
    expect(moonSeenAtRise([path({}), path({}, 'ecmwf_ifs025')])).toBe('likely')
    expect(moonSeenWords('likely')).toBe('Moon visible at rise: likely')
  })
  it('a low deck along the bearing: unlikely; thin high cloud alone never hides it', () => {
    expect(moonSeenAtRise([path({ low: 95 })])).toBe('unlikely')
    expect(moonSeenAtRise([path({ high: 100 })])).toBe('likely')
  })
  it('broken low cloud: possible (the sunset gap\'s partial)', () => {
    expect(moonSeenAtRise([path({ low: 50 })])).toBe('possible')
  })
  it('no models, or no cover where the line crosses a layer: the forecast did not say', () => {
    expect(moonSeenAtRise([])).toBeNull()
    expect(moonSeenAtRise([path({ low: null, mid: null })])).toBeNull()
    expect(moonSeenWords(null)).toBe('Moon visible at rise: the forecast did not say')
    /* Batch SIMPLE-5, C2: more than 7 days out, say why there is no read. */
    const now = new Date('2026-12-05T12:00:00Z')
    expect(moonSeenWords(null, new Date(now.getTime() + 8 * 86_400_000), now)).toBe('Too far out for a cloud forecast')
    expect(moonSeenWords(null, new Date(now.getTime() + 6 * 86_400_000), now)).toBe('Moon visible at rise: the forecast did not say')
    expect(moonSeenWords('likely', new Date(now.getTime() + 8 * 86_400_000), now)).toBe('Moon visible at rise: likely')
  })
  it('asks the Sky fire question on the moon\'s bearing, and reads the gate fixture\'s answer', async () => {
    await clearWeatherStore()
    const asked: string[] = []
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const href = String(input instanceof Request ? input.url : input)
      asked.push(href)
      const a = await answer(href)
      return new Response(new TextDecoder().decode(a.body), { status: a.status, headers: { 'content-type': 'application/json' } })
    }) as typeof fetch
    const rise = new Date(FIXTURE_NOW.getTime() + 6 * 3_600_000)
    const seen = await moonSeenFor({ lat: 36.85, lon: -75.98 }, rise, 75, fetchImpl)
    expect(asked).toHaveLength(1)
    const u = new URL(asked[0])
    expect(u.searchParams.get('hourly')).toBe('cloud_cover_low,cloud_cover_mid,cloud_cover_high')
    /* Every point rounded to 2 decimals, the first the spot itself, the line running east-north-east. */
    const lats = (u.searchParams.get('latitude') ?? '').split(',')
    const lons = (u.searchParams.get('longitude') ?? '').split(',').map(Number)
    expect(lats.every((x) => /^-?\d+\.\d{2}$/.test(x))).toBe(true)
    expect(lons[PATH_KM.length - 1]).toBeGreaterThan(lons[0] + 3)
    expect(['likely', 'possible', 'unlikely']).toContain(seen)
  })
})

describe('Sky color page: distances in the user\'s unit (Section 4.3)', () => {
  const l = { layer: 'high', heightM: 8000, cover: 40, canvas: true, reachKm: 50, strip: null, times: null, open: 0.5, gap: 'partial', gapBy: { layer: 'low', cover: 60, fromKm: 50, toKm: 100 }, pastPath: true, openBy: null, under: [], hiddenBy: null, fires: true, why: null } as unknown as LayerRead
  const name = (x: string) => `${x} cloud`
  it('miles for a phone set to feet: "lit edge 31 mi toward the sun"', () => {
    const w = checkWords(l, name, true)
    expect(w.canvas).toBe('high cloud 40% over you, lit edge 31 mi toward the sun')
    expect(w.gap).toContain('31–62 mi')
    expect(w.gap).toContain('(past 249 mi not asked)')
    expect(w.gap).not.toMatch(/\bkm\b/)
  })
  it('kilometres otherwise, as before', () => {
    const w = checkWords(l, name)
    expect(w.canvas).toBe('high cloud 40% over you, lit edge 50 km toward the sun')
    expect(w.gap).toContain('50–100 km')
    expect(w.gap).toContain('(past 400 km not asked)')
  })
})
