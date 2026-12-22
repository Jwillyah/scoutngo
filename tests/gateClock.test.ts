import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error a .mjs script without types
import { fakeAnswer } from '../scripts/openMeteoFake.mjs'
import { FIXTURE_NOW } from '../scripts/gate/fixtures.mjs'

/*
 * THE GATE'S ONE CLOCK (SIMPLE-8d-2c, 3; the real cause of 8d-2's "No wind here"). The gate's Open-Meteo
 * stand-in answers a forecast_days question from FIXTURE_NOW, the fixtures' now (30 Oct 11:30Z); the
 * weather-map audit's page was at 2 Nov 20:00Z. Asked eight days from the page's today, the stand-in's
 * last hour was 6 Nov 23:00, three days short of the 9 Nov 23:00 Open-Meteo itself would answer to. The
 * audit's page clock now IS FIXTURE_NOW, one exported constant both read.
 */
const HOUR = 3_600_000
const DAY = 24 * HOUR
const url = (days: number) => `https://api.open-meteo.com/v1/forecast?latitude=36.85&longitude=-75.98&hourly=wind_speed_10m,wind_direction_10m&forecast_days=${days}&timezone=GMT`
/** The last hour the stand-in answers, and the last Open-Meteo answers for a page at `clock` (its today's midnight, UTC, plus the days). */
const lastHours = (clock: Date, days: number) => {
  const a = fakeAnswer(url(days), FIXTURE_NOW) as { hourly: { time: string[] } }
  const answered = Date.parse(`${a.hourly.time.at(-1)}:00Z`)
  const wanted = Date.parse(clock.toISOString().slice(0, 10)) + days * DAY - HOUR
  return { answered, wanted }
}
const pageClocks = (file: string) => {
  const src = readFileSync(file, 'utf8')
  const m = /^const CLOCK = (.+)$/m.exec(src)
  return m === null ? null : m[1].trim()
}

describe("the gate's one clock", () => {
  it('the weather-map audit reads its page clock from FIXTURE_NOW, not a date of its own', () => {
    expect(pageClocks('scripts/audit-weather-map.mjs')).toBe('FIXTURE_NOW.toISOString()')
    expect(readFileSync('scripts/audit-weather-map.mjs', 'utf8')).toMatch(/import \{ FIXTURE_NOW \} from '\.\/gate\/fixtures\.mjs'/)
  })

  it('at that clock every forecast_days answer reaches the last hour Open-Meteo would give (1 to 16 days)', () => {
    for (let days = 1; days <= 16; days += 1) {
      const { answered, wanted } = lastHours(FIXTURE_NOW, days)
      expect(new Date(answered).toISOString(), `${days} days`).toBe(new Date(wanted).toISOString())
    }
  })

  it('the old page clock, 2 Nov 20:00, came up three days short (the cause, in the same sums)', () => {
    const { answered, wanted } = lastHours(new Date('2026-11-02T20:00:00Z'), 8)
    expect(new Date(answered).toISOString()).toBe('2026-11-06T23:00:00.000Z')
    expect(new Date(wanted).toISOString()).toBe('2026-11-09T23:00:00.000Z')
    expect((wanted - answered) / DAY).toBe(3)
  })
})
