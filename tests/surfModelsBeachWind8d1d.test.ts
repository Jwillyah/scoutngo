import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { swellWatch, WATCH_CALL_MAX_FT, WATCH_FT } from '../src/core/swellWatch.ts'
import { modelDayReadings } from '../src/lib/surfPageData.ts'
import { windTileWords } from '../src/lib/surfGlass.ts'
import { windSide } from '../src/core/coastFacing.ts'
import { sideWords } from '../src/core/homeDay.ts'
import { WIND_TAG } from '../src/core/briefing.ts'
import type { Hourly } from '../src/lib/tideSheetData.ts'

/*
 * SIMPLE-8d-1d 1: 8d-1 surf items 2 and 10 (batch-simple8d1.md section 1).
 */
const src = (f: string): string => readFileSync(f, 'utf8')
const TZ = 'America/New_York'
const DAY = '2026-12-15'
/* One local day of hours, every hour the same sea. */
const sea = (v: Record<string, number | null>): Hourly => {
  const t0 = Date.parse(`${DAY}T05:00:00Z`)
  const times = Array.from({ length: 24 }, (_, k) => t0 + k * 3_600_000)
  return { times, values: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, times.map(() => x)])) }
}

describe('item 2: each model through the beach step on its own, then combined; the spread is "models disagree"', () => {
  /* A 12 s swell head-on that one model sees, and a 6 s sea the other sees: no median of the offshore numbers loses the first. */
  const long = sea({ wave_height: 1.6, wave_period: 12, wave_direction: 80, swell_wave_height: 1.6, swell_wave_period: 12, swell_wave_direction: 80, wind_wave_height: 0, wind_wave_period: 4, wind_wave_direction: 80 })
  const short = sea({ wave_height: 1.0, wave_period: 6, wave_direction: 80 })
  const r = modelDayReadings([{ model: 'GFS-Wave', marine: long }, { model: 'ECMWF WAM', marine: short }], DAY, TZ, 80, 1)
  it('each model keeps its own face at the beach', () => {
    const top = (m: string) => Math.max(...r.filter((x) => x.model === m).map((x) => x.faceFt))
    expect(top('GFS-Wave')).toBeGreaterThan(WATCH_FT)
    expect(top('ECMWF WAM')).toBeLessThan(top('GFS-Wave') / 2)
  })
  it('two models apart: "models disagree", topped by the one that sees the swell', () => {
    const w = swellWatch([{ date: DAY, callHighFt: WATCH_CALL_MAX_FT, readings: r }], () => 'Tue')
    expect(w?.words).toBe('Big swell possible Tue · models disagree')
    expect(w?.models).toBe(2)
  })
  it('no median of offshore numbers anywhere the sea is read', () => {
    for (const f of ['src/lib/surfPageData.ts', 'src/lib/useSurfNow.ts', 'src/lib/useSurfSea.ts', 'src/core/swellWatch.ts', 'src/core/surfTransform.ts', 'src/lib/waveModels.ts']) expect(src(f), f).not.toMatch(/median/i)
  })
})

describe('item 10: the beach wind is the beach\'s station, named, with one side word', () => {
  it('"cross-onshore" over "now · Cape Henry", never "onshore now" under it', () => {
    expect(windTileWords(12, '12 kt NE', 'cross-onshore', null, 80, 45, 'Cape Henry')).toEqual({ lead: null, side: 'cross-onshore', small: 'now · Cape Henry' })
    expect(windTileWords(12, '12 kt E', 'onshore', null, 80, 90)).toEqual({ lead: null, side: 'onshore', small: 'now' })
    expect(windTileWords(9, '9 kt W', 'offshore', null, 80, 270, 'Cape Henry')).toEqual({ lead: null, side: 'offshore', small: 'Cape Henry · no onshore turn' })
    for (const side of ['offshore', 'cross-offshore', 'cross-shore', 'cross-onshore', 'onshore']) {
      const w = windTileWords(12, '12 kt', side, null, 80, 0, 'Cape Henry')
      expect(w.small, side).not.toMatch(/offshore|onshore now|cross/)
    }
  })
  it('the surf reads the station near the beach it is read at, not the pin\'s', () => {
    const s = src('src/lib/useSurfNow.ts')
    expect(s).toMatch(/const nearAny = useStationObs\(spot\)/)
    /* SIMPLE-8d-2i, 3: the beach's station only when the surf may lean to it (src/core/beachWind.ts surfMayLean); the pin's station only when the beach has none. */
    /* POLISH-3b, 1: and never an airport picked without the beach's facing (src/lib/useStationObs.ts facingKnown). */
    expect(s).toMatch(/const nearUsable = nearAny !== null && !\(nearAny\.kind === 'airport' && nearAny\.facingKnown === false\) \? nearAny : null/)
    expect(s).toMatch(/const near = nearUsable === null \|\| surfMayLean\(/)
    expect(s).toMatch(/spot === venue && nearAny === null \? station : near/)
    expect(s).toMatch(/windStation: obsFresh\(near, now\) \? \(near\.kind === 'airport' \? `\$\{near\.label\}, inland` : near\.label\) : null/)
    expect(src('src/components/SurfPageV2.tsx')).toMatch(/windStation=\{surf\.windStation \?\? null\}/)
  })
})

describe('item 10, the one wordset: "cross-shore" on every surf screen, never the bare "cross" (SIMPLE-8d-1e 1)', () => {
  const FIVE = ['offshore', 'cross-offshore', 'cross-shore', 'cross-onshore', 'onshore']
  it('every wind from every side of a beach is one of the five words, and the tag says them the same', () => {
    for (let from = 0; from < 360; from += 1) expect(FIVE).toContain(windSide(from, 80))
    for (const side of FIVE) expect(sideWords(WIND_TAG[side as keyof typeof WIND_TAG]), side).toBe(side)
  })
  it('no surf file writes a bare "cross" or a cut "cross-on"/"cross-off" word', () => {
    const files = [
      ...readdirSync('src/components').filter((f) => /^Surf.*\.tsx$/.test(f)).map((f) => `src/components/${f}`),
      ...readdirSync('src/lib').filter((f) => /^(surf|useSurf).*\.ts$/.test(f)).map((f) => `src/lib/${f}`),
      ...readdirSync('src/core').filter((f) => /^(surf|swell).*\.ts$/.test(f) && !f.endsWith('.test.ts')).map((f) => `src/core/${f}`),
    ]
    expect(files.length).toBeGreaterThan(20)
    for (const f of files) expect(src(f), f).not.toMatch(/['"`](cross|cross-on|cross-off)['"`]/i)
  })
})
