import { readFileSync } from 'node:fs'
import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import type { HeldCall } from '../src/core/skyCallHold.ts'
import { goldenNext } from '../src/core/goldenNext.ts'
import { lightCell } from '../src/core/statStrip.ts'
import { heldReadNear, LIGHT_NEAR_MS, skyPlace, sunHiddenAt } from '../src/lib/useSkyCalls.ts'

/*
 * SIMPLE-8d-1b, 3.2: THE PLANNER SAYS "SUN BEHIND CLOUD" WHEN THE SKY CALL IS
 * OVERCAST. 8d-1 (d4a53bd) gave the home's Shoot line the words; the
 * planner's LIGHT cell (src/components/PlanMode.tsx) still called lightCell
 * with no sky call, so under a capped Flat it promised "Golden light · N min
 * left" while the home said "Golden hour · sun behind cloud". Both now ask
 * one selector, src/lib/useSkyCalls.ts sunHiddenAt: the held call every
 * screen shows (capped or not), and the spot's low and mid cloud.
 */
const VB = { lat: 36.85, lon: -75.98 }
const TZ = 'America/New_York'
const SUNSET = getTimes(new Date('2026-12-14T17:00:00Z'), VB.lat, VB.lon).sunset as Date
const GOLDEN = new Date(SUNSET.getTime() - 20 * 60_000)

const held = (place: string, event: Date, capped: string | null): [string, HeldCall] => [
  `${place}|sunset|${event.getTime()}`,
  { shown: { read: { capped } as HeldCall['shown']['read'], call: capped === null ? 'Maybe' : 'Skip' } as HeldCall['shown'], pending: null },
]
const store = (capped: string | null) => new Map([held(skyPlace(VB), SUNSET, capped)])
const cell = (hidden: boolean) => {
  const alt = (d: Date) => getPosition(d, VB.lat, VB.lon).altitude
  return lightCell(goldenNext(alt, GOLDEN), GOLDEN, alt(GOLDEN), TZ, undefined, hidden)
}

describe('one "sun behind cloud" for the home and the planner', () => {
  it('the capped call held for the evening: the golden light is behind cloud, whatever the cloud figures say', () => {
    const s = store('Overcast to the horizon')
    expect(heldReadNear(VB, GOLDEN, s)?.capped).toBe('Overcast to the horizon')
    expect(sunHiddenAt(VB, GOLDEN, 10, 10, s)).toBe(true)
    expect(cell(sunHiddenAt(VB, GOLDEN, 10, 10, s))).toBe('Golden hour · sun behind cloud')
  })
  it('a call not capped, cloud thin: the minutes stay', () => {
    const s = store(null)
    expect(sunHiddenAt(VB, GOLDEN, 10, 10, s)).toBe(false)
    expect(cell(false)).toMatch(/^Golden light · \d+ min left$/)
  })
  it('the deck over the spot at that hour hides the sun with no call held', () => {
    expect(sunHiddenAt(VB, GOLDEN, 75, 30, new Map())).toBe(true)
  })
  it('only the event near that moment, at that spot, speaks for its light', () => {
    const s = store('Overcast to the horizon')
    expect(heldReadNear(VB, new Date(SUNSET.getTime() - LIGHT_NEAR_MS - 60_000), s)).toBeNull()
    expect(heldReadNear({ lat: 35.9, lon: -75.6 }, GOLDEN, s)).toBeNull()
  })
  it('the planner LIGHT cell and the home Shoot line both pass it', () => {
    const plan = readFileSync('src/components/PlanMode.tsx', 'utf8')
    expect(plan).toContain('const sunHidden = venue !== null && scrubbedAt !== null && sunHiddenAt(venue, scrubbedAt, venueCloud?.low ?? null, venueCloud?.mid ?? null)')
    expect(plan).toContain("label: 'LIGHT', value: lightCell(goldenLeft, scrubbedAt, sunAlt, tz, undefined, sunHidden)")
    expect(plan).not.toMatch(/lightCell\(goldenLeft, scrubbedAt, sunAlt, tz\)/)
    expect(readFileSync('src/components/TileHome.tsx', 'utf8')).toContain('golden.goldenWords(venue, now, timeZone, sunHiddenAt(venue, now,')
  })
})
