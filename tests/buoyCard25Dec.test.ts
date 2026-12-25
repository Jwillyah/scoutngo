/*
 * POLISH-3 0: the buoy card reads the sea heading for the beach (25 Dec 11:15,
 * Sandbridge; tests/data/buoy-2026-12-25-44099.json). The card led with
 * 44099's whole sea, 5.9 ft at 5 s from the NW, most of it a wind sea blowing
 * out to sea, and judged the 3–4 ft headline "smaller than forecast".
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buoyCard, chopLine } from '../src/core/buoyCard.ts'
import { buoyFaceFt } from '../src/core/spotSkill.ts'
import { anchorHolds } from '../src/core/surfAnchor.ts'
import { buoySeaKinds, buoySeaParts, seaEnergyAtBeach, seaReach, windSeaDominates } from '../src/core/surfTransform.ts'
import { BEACH_CAP } from '../src/core/surf.ts'
import { buoyVsForecastNow } from '../src/lib/surfGlass.ts'

const FT = 3.28084
const SANDBRIDGE_FACING = 73
const KITTY_HAWK_FACING = 66
type Row = { utc: string; WVHT: number; SwH: number; SwP: number; WWH: number; WWP: number; SwD: string; WWD: string; APD: number; MWD: number }
const rows = (JSON.parse(readFileSync('tests/data/buoy-2026-12-25-44099.json', 'utf8')) as { rows: Row[] }).rows
const kh = (JSON.parse(readFileSync('tests/data/surf-2026-12-replay/44086-2026-12-14.json', 'utf8')) as { rows: Row[] }).rows
const reading = (r: Row) => ({ waveM: r.WVHT, periodS: 5, fromDeg: r.MWD, split: { swellM: r.SwH, swellS: r.SwP, swellFrom: r.SwD, windWaveM: r.WWH, windWaveS: r.WWP, windWaveFrom: r.WWD } })
const at = (utc: string) => rows.find((r) => r.utc === utc) as Row

describe('the buoy card on 25 Dec, Sandbridge', () => {
  const r = reading(at('2026-12-25T15:26'))
  const card = buoyCard(r, SANDBRIDGE_FACING)
  it('leads with the swell heading in, 2.6 ft at 12 s from the ESE, not the 5.9 ft whole sea', () => {
    expect(card.lead.ft).toBeCloseTo(0.8 * FT, 2)
    expect(Math.round(card.lead.periodS ?? 0)).toBe(12)
    expect(card.lead.fromDeg).toBe(112.5)
  })
  it('says the NW wind sea as its own line', () => {
    expect(card.chop).not.toBeNull()
    expect(chopLine(card.chop!)).toBe('+ 5.6 ft wind chop, blowing out to sea')
  })
  it('does not set this buoy against the forecast: most of its sea heads away from the beach', () => {
    expect(seaReach(buoySeaParts(r), SANDBRIDGE_FACING)).toBeLessThan(0.25)
    expect(card.speaks).toBe(false)
    const v = buoyVsForecastNow({ week: [], series: [], sea: { buoy: { status: 'ok', ...r, at: new Date('2026-12-25T15:26:00Z'), buoy: { id: '44099', name: 'Cape Henry' } } as never, facing: SANDBRIDGE_FACING, factor: undefined } }, new Date('2026-12-25T16:15:00Z'))
    expect(v?.word).toBeNull()
    expect(v?.card.speaks).toBe(false)
  })
  it('the anchor does not take this buoy, so the 3–4 ft headline stands', () => {
    const parts = buoySeaParts(r)
    const reach = seaReach(parts, SANDBRIDGE_FACING)
    const face = buoyFaceFt(r, SANDBRIDGE_FACING) as number
    /* Its reach (0.17) is under ANCHOR_REACH: that alone keeps it out, the rule the anchor already had. */
    expect(reach).toBeLessThan(0.25)
    expect(anchorHolds({ ageMs: 49 * 60_000, buoyPeriodS: 11.8, forecastPeriodS: 12, swellLed: windSeaDominates(seaEnergyAtBeach(buoySeaKinds(r), SANDBRIDGE_FACING, BEACH_CAP)) === false, reach, faceFt: face, othersFt: [] })).toBe(false)
  })
  it('the beach number never counted the chop: it is the swell part, within a tenth', () => {
    const swellOnly = buoyFaceFt({ waveM: 0.8, periodS: 11.8, fromDeg: 112.5 }, SANDBRIDGE_FACING) as number
    expect(Math.abs((buoyFaceFt(r, SANDBRIDGE_FACING) as number) - swellOnly)).toBeLessThan(0.1)
  })
})

describe('the replays are unchanged', () => {
  it('24 Dec 12:26 (7.5 ft, 12 s): both parts head for the beach, so the card still speaks and leads with the bigger', () => {
    const card = buoyCard(reading(at('2026-12-24T17:26')), SANDBRIDGE_FACING)
    expect(card.speaks).toBe(true)
    expect(card.chop).toBeNull()
    expect(card.lead.ft).toBeCloseTo(2.0 * FT, 2)
  })
  it('14 Dec Kitty Hawk (44086): no chop going out, the card speaks as before', () => {
    const r = kh[0]
    const card = buoyCard(reading(r), KITTY_HAWK_FACING)
    expect(card.chop).toBeNull()
    expect(card.speaks).toBe(true)
  })
  it('no split or no facing: the whole sea, as before', () => {
    expect(buoyCard({ waveM: 1, periodS: 8, fromDeg: 90 }, 73).lead.ft).toBeCloseTo(FT, 3)
    expect(buoyCard(reading(at('2026-12-25T15:26')), null).speaks).toBe(true)
  })
})
