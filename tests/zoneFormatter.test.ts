import { describe, expect, it } from 'vitest'
import { venueToday } from '../src/core/eventDay.ts'
import { localDate as moonLocalDate } from '../src/core/moonTimes.ts'
import { localDate, localHour } from '../src/core/modelSkill.ts'
import { zoneDateFormatter, zoneHourFormatter } from '../src/core/timezone.ts'

/* Batch SIMPLE-5, C1: one formatter per zone, kept, giving what a new one gives, either side of the clocks changing. */
describe('the kept zone formatters', () => {
  it('are one per zone', () => {
    expect(zoneDateFormatter('America/New_York')).toBe(zoneDateFormatter('America/New_York'))
    expect(zoneDateFormatter('America/New_York')).not.toBe(zoneDateFormatter('Europe/London'))
    expect(zoneHourFormatter('America/New_York')).toBe(zoneHourFormatter('America/New_York'))
  })

  it('give the same dates and hours as a formatter made fresh, across DST', () => {
    const zones = ['America/New_York', 'America/Los_Angeles', 'Europe/London', 'Pacific/Auckland']
    for (const tz of zones) {
      const fresh = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
      const hour = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }) // clock-audit: data, the reference hour index the kept formatter must match
      for (let t = Date.UTC(2026, 2, 7); t < Date.UTC(2026, 2, 10); t += 1_800_000) {
        const at = new Date(t)
        expect(localDate(at, tz)).toBe(fresh.format(at))
        expect(moonLocalDate(at, tz)).toBe(fresh.format(at))
        expect(venueToday(at, tz)).toBe(fresh.format(at))
        expect(localHour(at, tz)).toBe(Number(hour.format(at)) % 24)
      }
    }
  })
})
