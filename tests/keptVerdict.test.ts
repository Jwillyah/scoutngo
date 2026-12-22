import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fireVerdict } from '../src/core/fireOutlook.ts'
import { airMass, airMassAsked } from '../src/core/skyColour.ts'
import { keptVerdict, verdictAsked } from '../src/lib/keptVerdict.ts'
import { nearestHour, parseFirePaths, pathsAt } from '../src/lib/skyFireData.ts'

/*
 * Batch SIMPLE-5, C1 (taps feel frozen): the Sky tile's tap waited 7.1 s at
 * 4x CPU while the Sky page worked the week's verdicts again, the same ones
 * the home had just worked (measurements/2026-12-05-tap-paint-before.md).
 * Kept per forecast now: the same answer, worked once.
 */
const dir = 'tests/data/sunset-2026-11-15-vb-inland'
const kept = JSON.parse(readFileSync(`${dir}/paths.json`, 'utf8'))
const event = new Date(kept.event)
const venue = kept.venue as { lat: number; lon: number }
const data = parseFirePaths(kept.payload)!
const hour = nearestHour(event)

describe('a verdict kept per forecast', () => {
  it('is the verdict fireVerdict gives for the same inputs', () => {
    const ctx = { event, kind: 'sunset' as const, venue, facing: 120 }
    const fresh = fireVerdict(pathsAt(data, hour), ctx)
    expect(fresh).not.toBeNull()
    /* SIMPLE-8d-2c 2.4: plus the window's mid and high cloud (src/core/colorWindow.ts), and nothing else. */
    const { windowUpper, ...rest } = keptVerdict(data, hour, ctx) as NonNullable<typeof fresh>
    expect(rest).toEqual(fresh)
    expect(windowUpper === null || typeof windowUpper === 'number').toBe(true)
  })

  it('is worked once for every screen that asks, and again for a new forecast', () => {
    const ctx = { event, kind: 'sunset' as const, venue, facing: null }
    const before = { ...verdictAsked }
    const a = keptVerdict(data, hour, ctx)
    const b = keptVerdict(data, hour, { ...ctx, event: new Date(event.getTime()), venue: { ...venue } })
    expect(b).toBe(a)
    expect(verdictAsked.worked - before.worked).toBe(1)
    expect(verdictAsked.kept - before.kept).toBe(1)
    /* A new answer from the forecast (a refresh) is a new object: worked again. */
    const again = parseFirePaths(kept.payload)!
    const c = keptVerdict(again, hour, ctx)
    expect(c).not.toBe(a)
    expect(c).toEqual(a)
  })

  it('keys on everything the verdict reads: a station report is a different verdict', () => {
    const ctx = { event, kind: 'sunset' as const, venue }
    const plain = keptVerdict(data, hour, ctx)
    const withStation = keptVerdict(data, hour, { ...ctx, station: { sky: { station: 'KNTU', clear: false, groups: [{ amount: 'OVC', baseFt: 1200 }] }, at: new Date(event.getTime() - 3_600_000) } })
    expect(withStation).not.toBe(plain)
    expect(withStation?.station).not.toBeNull()
    expect(keptVerdict(data, hour, { ...ctx, aod: 0.4 })).not.toBe(plain)
  })

  it('an hour with no paths is null', () => {
    expect(keptVerdict(data, '1999-01-01T00:00', { event, kind: 'sunset', venue })).toBeNull()
  })
})

describe('the air mass along a ray, kept by its exact inputs', () => {
  it('gives the same numbers on a repeat, from the store, and cannot be changed by a reader', () => {
    const first = airMass(1.234567, 6000)
    const hits = airMassAsked.hits
    const second = airMass(1.234567, 6000)
    expect(airMassAsked.hits).toBe(hits + 1)
    expect(second).toBe(first)
    expect(Object.isFrozen(first)).toBe(true)
  })

  it('a different elevation is walked, not rounded to a kept one', () => {
    const a = airMass(2, 3000)
    const b = airMass(2 + 1e-9, 3000)
    expect(b).not.toBe(a)
    expect(airMass(-5, 1000)).toBeNull()
  })
})
