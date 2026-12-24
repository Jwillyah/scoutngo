import { describe, expect, it } from 'vitest'
import { BACKFILL_ROWS, backfillPublic } from '../scripts/record/backfill.ts'
import { causeTag, gradeRain, gradeSky, gradeSurf, gradeTemp, gradeTide, gradeWind, observedTurn, sizeStep, surfSkill } from '../src/core/record/grade.ts'
import { aggregate, backfillRows, rowsCsv, rowsOf, scores, type ManualGrade, type TruthFile } from '../src/core/record/scores.ts'
import type { CallFile, Lead } from '../src/core/record/calls.ts'

/*
 * THE RECORD'S GRADES (LEDGER-0, 4): every grade function on fixtures, the
 * 21 and 22 Dec rows among them (scripts/record/backfill.ts, from
 * docs/design/truth-2026-12-21.md and the replays in measurements/).
 */
describe('sky', () => {
  it('a range call is a hit when the truth is inside it; one step outside is near, two a miss', () => {
    expect(gradeSky({ lo: 1, hi: 2 }, { lo: 2, hi: 2.5 }).grade).toBe('hit')
    expect(gradeSky({ lo: 3, hi: 3 }, { lo: 4, hi: 5 }).grade).toBe('near')
    expect(gradeSky({ lo: 1, hi: 1 }, { lo: 3, hi: 3 }).grade).toBe('miss')
  })
  it('within ±1 and the "worth going" call (3 or more against 3 or more)', () => {
    const g = gradeSky({ lo: 3, hi: 3 }, { lo: 1, hi: 2 })
    expect(g.withinOne).toBe(true)
    expect(g.exact).toBe(false)
    expect(g.goCall).toBe(true)
    expect(g.goTruth).toBe(false)
    expect(g.goRight).toBe(false)
    expect(g.signed).toBe(1)
    expect(gradeSky({ lo: 3, hi: 3 }, { lo: 4, hi: 5 }).goRight).toBe(true)
  })
})

describe('surf, wind, temperature, rain, tide', () => {
  it('surf: error in ft, one size step, skill against the raw model', () => {
    const g = gradeSurf({ centerFt: 2, rawFt: 5.2 }, { lo: 1, hi: 2 })
    expect(g.errorFt).toBe(0.5)
    expect(g.withinStep).toBe(true)
    expect(g.rawErrorFt).toBe(3.7)
    expect(gradeSurf({ centerFt: 6.5, rawFt: null }, { lo: 1, hi: 2 }).withinStep).toBe(false)
    expect(sizeStep(0.5)).toBe(0)
    expect(sizeStep(5)).toBe(3)
    expect(surfSkill([g])).toBe(0.86)
    expect(surfSkill([{ errorFt: 1, withinStep: true, rawErrorFt: null }])).toBeNull()
  })
  it('wind: error in kt and the direction class', () => {
    expect(gradeWind({ kt: 13.6, gustKt: 30, fromDeg: 150, cls: 'Cross-offshore' }, { kt: 10, gustKt: null, fromDeg: 160, cls: 'Cross-offshore' })).toEqual({ errorKt: 3.6, clsRight: true, hit: true })
    expect(gradeWind({ kt: 6, gustKt: null, fromDeg: 310, cls: 'Offshore' }, { kt: 8, gustKt: null, fromDeg: 60, cls: 'Onshore' }).hit).toBe(false)
    expect(gradeWind({ kt: null, gustKt: null, fromDeg: null, cls: null }, { kt: 8, gustKt: null, fromDeg: 60, cls: 'Onshore' }).hit).toBeNull()
  })
  it('temperature within 3 F; rain by Brier', () => {
    expect(gradeTemp(64.8, 62)).toEqual({ errorF: 2.8, within3: true })
    expect(gradeTemp(64.8, 60).within3).toBe(false)
    expect(gradeRain(80, true)).toEqual({ brier: 0.04, hit: true })
    expect(gradeRain(8, true)).toEqual({ brier: 0.8464, hit: false })
    expect(gradeRain(0, false).brier).toBe(0)
  })
  it('tide: time error in minutes and height error, against the observed turn', () => {
    const series = [0, 1, 2, 3, 4].map((i) => ({ at: Date.parse('2026-12-24T00:00Z') + i * 30 * 60_000, ft: [1.5, 1.9, 2.1, 2.0, 1.7][i] }))
    const seen = observedTurn(series, { at: '2026-12-24T01:12Z', ft: 1.98 }, 'high')
    expect(seen).toEqual({ at: '2026-12-24T01:00Z', ft: 2.1 })
    expect(gradeTide({ at: '2026-12-24T01:12Z', ft: 1.98 }, seen!)).toEqual({ timeErrorMin: 12, heightErrorFt: -0.12, hit: true })
    expect(observedTurn([], { at: '2026-12-24T01:12Z', ft: 1.98 }, 'high')).toBeNull()
  })
})

describe('cause tags, by rule', () => {
  const sky = { floor: false, capped: false, anyModelCloud: true, agree: 2, of: 5 }
  it('a hit has none', () => expect(causeTag({ category: 'sky', hit: true, signed: 0, sky })).toBeNull())
  it('the floor lifting a sky that gave less; the cap holding one that gave more; no model had it', () => {
    expect(causeTag({ category: 'sky', hit: false, signed: 1, sky: { ...sky, floor: true } })).toBe('sky floor')
    expect(causeTag({ category: 'sky', hit: false, signed: -2, sky: { ...sky, capped: true } })).toBe('overcast cap')
    expect(causeTag({ category: 'sky', hit: false, signed: -1, sky: { ...sky, anyModelCloud: false } })).toBe('data miss')
  })
  it('then missing data, models disagreed, timing, inland station, handoff cell; nothing fits: untagged', () => {
    expect(causeTag({ category: 'sky', hit: false, signed: 1, sky, missing: true })).toBe('missing data')
    expect(causeTag({ category: 'sky', hit: false, signed: 1, sky })).toBe('models disagreed')
    expect(causeTag({ category: 'tide', hit: false, signed: 50, timing: true })).toBe('timing')
    expect(causeTag({ category: 'wind', hit: false, signed: 5, inlandStation: true })).toBe('inland station')
    expect(causeTag({ category: 'surf', hit: false, signed: 2, handoffCell: true })).toBe('handoff cell')
    expect(causeTag({ category: 'surf', hit: false, signed: 2 })).toBeNull()
  })
})

describe('the backfill, 11-22 Dec (never frozen, scored apart)', () => {
  const rows = backfillRows(BACKFILL_ROWS)
  const row = (d: string) => rows.find((r) => r.date === d)!
  it('six Lynnhaven sunsets, every one backfilled', () => {
    expect(BACKFILL_ROWS.map((r) => r.date)).toEqual(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-21', '2026-12-22'])
    expect(BACKFILL_ROWS.every((r) => r.backfilled && r.spot === 'lynnhaven' && r.event === 'sunset')).toBe(true)
  })
  it('22 Dec sunset: called "A little" 2, it was a clean 1: not called right (within one step), the sky floor', () => {
    const r = row('2026-12-22')
    expect([r.call, r.truth, r.grade, r.extra?.exact, r.cause]).toEqual(['2', '1', 'near', false, 'sky floor'])
  })
  it('21 Dec sunset: called Flat 1, it gave 2-2.5 on thin high cloud no model had: a data miss', () => {
    const r = row('2026-12-21')
    expect([r.call, r.truth, r.grade, r.cause]).toEqual(['1', '2-2.5', 'near', 'data miss'])
  })
  it('12 Dec is the one miss outside one step', () => {
    expect(rows.filter((r) => r.grade === 'miss').map((r) => r.date)).toEqual(['2026-12-12'])
  })
  it('a row goes public 7 days after its date: 21 Dec on the 28th, 22 Dec on the 29th', () => {
    expect(backfillPublic('2026-12-23').map((r) => r.date)).toEqual(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'])
    expect(backfillPublic('2026-12-28').map((r) => r.date)).toContain('2026-12-21')
    expect(backfillPublic('2026-12-28').map((r) => r.date)).not.toContain('2026-12-22')
    expect(backfillPublic('2026-12-29')).toHaveLength(6)
  })
  it('never mixed into the frozen scores', () => {
    const s = scores(rows, '2026-12-29')
    expect(s.frozen.sky).toBeUndefined()
    expect(s.backfilled.sky?.n).toBe(6)
    expect(s.causes).toEqual({})
  })
})

describe('rows and scores from a call file', () => {
  const lead = (hoursAhead: number): Lead => ({
    frozenAt: '2026-12-23T17:51Z',
    hoursAhead,
    sha: null,
    runs: {},
    sky: { step: 3, lo: 3, hi: 3, words: 'Some color · 3/5', confidence: null, call: 'Maybe', agree: 3, of: 5, why: '', colorFrom: null, colorTo: null, facing: 250, sunAzimuth: 240.9, floor: false, capped: false, anyModelCloud: true },
    wind: { kt: 13.6, gustKt: 30.7, fromDeg: 150, cls: 'Cross-offshore' },
    tempF: 64.8,
    rainPct: 8,
    surf: { lowFt: 1, highFt: 3, centerFt: 2, rating: 'Poor', tag: 'Small', periodS: 8, fromDeg: 116, rawFt: 5.2 },
    tide: { station: { id: '8638888', name: 'Lynnhaven Inlet' }, high: { at: '2026-12-24T01:12Z', ft: 1.98 }, low: null },
  })
  const file: CallFile = { v: 1, spot: 'lynnhaven', event: 'sunset', date: '2026-12-23', at: '2026-12-23T21:52Z', leads: { '6': lead(4), '24': lead(22) } }
  const truth: TruthFile = { v: 1, spot: 'lynnhaven', event: 'sunset', date: '2026-12-23', at: '2026-12-23T21:52Z', wind: { station: 'KNTU', km: 9, inland: false, kt: 12, gustKt: null, fromDeg: 160, cls: 'Cross-offshore' }, tempF: 63, rained: false, tide: { station: '8638888', inland: false, high: { at: '2026-12-24T01:30Z', ft: 2.1 }, low: null }, surf: { buoy: '44099', faceFt: 1.5, label: 'buoy-derived' }, moon: 'pending', sky: 'manual' }
  const manual: ManualGrade[] = [{ date: '2026-12-23', spot: 'lynnhaven', event: 'sunset', what: 'sky', grade: 1, source: 'by eye' }]
  const rows = rowsOf(file, truth, manual)
  it('one row per category per lead', () => {
    expect(rows.filter((r) => r.lead === 6).map((r) => r.category)).toEqual(['sky', 'surf', 'wind', 'temp', 'rain', 'tide'])
    expect(rows.find((r) => r.category === 'sky' && r.lead === 6)).toMatchObject({ grade: 'miss', hit: false, cause: 'models disagreed' })
  })
  it('split by lead, with sample size and bias', () => {
    const s = scores(rows, '2026-12-23')
    expect(s.frozen.sky?.byLead['6'].n).toBe(1)
    expect(s.frozen.sky?.byLead['72'].n).toBe(0)
    expect(s.frozen.wind?.all).toMatchObject({ n: 2, hitPct: 100, bias: 1.6 })
    expect(s.frozen.rain?.all.brier).toBe(0.0064)
    expect(aggregate([]).hitPct).toBeNull()
  })
  it('the CSV has a row per graded row', () => {
    expect(rowsCsv(rows).trim().split('\n')).toHaveLength(rows.length + 1)
  })
})
