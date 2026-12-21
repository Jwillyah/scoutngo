import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { planFramePoints } from '../src/core/planFrame.ts'

/*
 * SIMPLE-8d-1e 4 (Jwilly, 20 Dec): Back from the Weather map, opened from a
 * plan-map chip, returns to the plan framing ALL positions, the same framing
 * Done lands on. Before: leaveWind's plan-chip branch moved no camera, so the
 * plan came back on the Weather map's regional camera (openWeatherNow's
 * jumpTo(venue, regionalZoom)), the positions a dot on the spot.
 */
const AIM = { lat: 36.8435575, lon: -75.9713104 }
const P = (lat: number, lon: number) => ({ at: { lat, lon } })

describe('planFramePoints', () => {
  it('frames every position and the aim', () => {
    const pts = planFramePoints([P(36.85, -75.97), P(36.84, -75.98), P(36.83, -75.975), P(36.845, -75.96), P(36.842, -75.965)], AIM)
    expect(pts).toHaveLength(6)
    expect(pts[5]).toEqual(AIM)
    expect(pts.slice(0, 5).map((p) => p.lat)).toEqual([36.85, 36.84, 36.83, 36.845, 36.842])
  })
  it('drops a coordinate that is not a number, and frames the aim alone with no positions', () => {
    expect(planFramePoints([P(Number.NaN, -75.97), P(36.84, -75.98)], AIM)).toEqual([{ lat: 36.84, lon: -75.98 }, AIM])
    expect(planFramePoints([], AIM)).toEqual([AIM])
    expect(planFramePoints([], null)).toEqual([])
  })
})

describe('Done and Back frame the same points', () => {
  const plan = readFileSync('src/components/PlanMode.tsx', 'utf8')
  const app = readFileSync('src/App.tsx', 'utf8')
  it("Back from a plan chip's Weather map fits all the plan's positions", () => {
    const branch = plan.slice(plan.indexOf('const leaveWind = () => {'), plan.indexOf('const to = mapBack(mapFrom)'))
    expect(branch).toContain('if (fromPlanChip.current) {')
    expect(branch).toMatch(/planFramePoints\(plan\.map\(\(p\) => p\.position\), venue\)/)
    expect(branch).toMatch(/fitAll\(framed\)/)
  })
  it('Done lands on the same points', () => {
    expect(app).toMatch(/planFramePoints\(outcome\.positions, aim\)/)
    expect(app).toMatch(/fitAll\(framed\)/)
  })
})
