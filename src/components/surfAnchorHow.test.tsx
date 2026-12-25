import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { beachFactorAt } from '../core/beachFactor.ts'
import { spotStats } from '../core/spotSkill.ts'
import { SURF_SPOTS } from '../data/surfSpots.ts'
import type { BuoyReading } from '../lib/buoy.ts'
import { BRIEF_WIND_NAMES, MARINE_NAMES, parseHourly } from '../lib/tideSheetData.ts'
import type { SurfSea } from '../lib/useSurfSea.ts'
import { SurfHow } from './SurfPageV2.tsx'

/* SIMPLE-8d-2i, 4: "How we got this" says the anchor, with the buoy's name and its figure from the data (the 24 Dec fixture, tests/surfAnchor24Dec.test.ts). */
const FIX = import.meta.glob('/tests/data/surf-2026-12-24-vb/*.json', { import: 'default', eager: true }) as Record<string, unknown>
const marine = parseHourly(FIX['/tests/data/surf-2026-12-24-vb/marine.json'], MARINE_NAMES)!
const wind = parseHourly(FIX['/tests/data/surf-2026-12-24-vb/wind.json'], BRIEF_WIND_NAMES)!
const spot = SURF_SPOTS.find((s) => s.id === 'vb-croatan')!
type Ok = Extract<BuoyReading, { status: 'ok' }>
const r = (FIX['/tests/data/surf-2026-12-24-vb/buoys.json'] as { readings: { day: string; at: string; waveM: number; periodS: number; fromDeg: number; split: Ok['split'] }[] }).readings.find((x) => x.day === '2026-12-24')!
const B: Ok = { status: 'ok', buoy: { id: '44099', name: 'Cape Henry, VA (147)', at: { lat: 36.915, lon: -75.722 }, km: 20 } as Ok['buoy'], at: new Date(r.at), waveM: r.waveM, periodS: r.periodS, fromDeg: r.fromDeg, split: r.split }
const sea = (b: Ok | null): SurfSea => ({ status: 'ready', marine, wind, facing: spot.facing, facingState: 'ok', buoy: b, buoys: b === null ? [] : [b], factor: beachFactorAt(spot.at), buoyAsked: true }) as SurfSea
const NOW = new Date('2026-12-24T17:50:00Z')
const NONE = spotStats([], 0)

describe('How we got this: the anchor', () => {
  it('"Next 6 h nudged to the Cape Henry buoy (5.0 ft at the beach)"', () => {
    expect(renderToStaticMarkup(<SurfHow sea={sea(B)} stats={NONE} away={null} placeName="Croatan" now={NOW} />)).toContain('Next 6 h nudged to the Cape Henry buoy (5.0 ft at the beach).')
  })
  it('no buoy, or a different sea at it: no line', () => {
    expect(renderToStaticMarkup(<SurfHow sea={sea(null)} stats={NONE} away={null} placeName="Croatan" now={NOW} />)).not.toContain('nudged')
    expect(renderToStaticMarkup(<SurfHow sea={sea({ ...B, periodS: 16 })} stats={NONE} away={null} placeName="Croatan" now={NOW} />)).not.toContain('nudged')
  })
})
