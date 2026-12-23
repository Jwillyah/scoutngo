import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error a .mjs script without types
import { fakeAnswer } from '../scripts/openMeteoFake.mjs'
import { FIXTURE_NOW, fixtureClock } from '../scripts/gate/fixtures.mjs'
// @ts-expect-error a .mjs script without types
import { shiftReplayDay } from '../scripts/gate/replayDay.mjs'
import { getTimes } from 'suncalc'
// @ts-expect-error a .mjs script without types
import { DAYTIME } from '../scripts/daytimeClock.mjs'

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
    expect(readFileSync('scripts/audit-weather-map.mjs', 'utf8')).toMatch(/import \{ FIXTURE_NOW(, fixtureClock)? \} from '\.\/gate\/fixtures\.mjs'/)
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

/*
 * EVERY AUDIT'S PAGE CLOCK, ON THE FIXTURES' DAY (SIMPLE-8d-2e, 1). Best sky, the near banner, the planner
 * and two weather-map sections (G7's morning, H8's dry radar) set a page clock the forecast stand-in does
 * not share (8d-2c's README: 11 Nov, 21 Nov, 19 Nov, 6 Dec twice). The planner, the near banner and the
 * two weather-map sections now take fixtureClock(), FIXTURE_NOW's day. Every page clock an audit sets
 * (page.clock.install, pinDaytime) is read here; one on another day fails unless it is listed below,
 * by file, with the dates it had when this test was written, so a new audit or a new section cannot
 * set a clock of its own unseen.
 */
const NOT_YET_ON_THE_FIXTURES_DAY: Record<string, string[]> = {
  /* Not named in 8d-2c's list; found by this test, left for Jwilly. */
  'audit-3d-five.mjs': ['2026-11-01'],
  'audit-3d-context.mjs': ['2026-11-01'],
  'audit-3d-guard.mjs': ['2026-11-01'],
  'audit-abroad.mjs': ['2026-11-02'],
  'audit-android.mjs': ['2026-11-02'],
  'audit-briefing.mjs': ['2026-11-02'],
  'audit-buildings-3d.mjs': ['2026-11-01'],
  'audit-clean-map.mjs': ['2026-11-02'],
  'audit-day-sheet.mjs': ['2026-11-21'],
  'audit-ground-seams.mjs': ['2026-11-01'],
  'audit-home-fit.mjs': ['2026-11-02'],
  'audit-menu.mjs': ['2026-11-02'],
  'audit-offline.mjs': ['2026-11-02'],
  'audit-pages.mjs': ['2026-11-02', '2026-12-06'],
  'audit-projection.mjs': ['2026-11-02'],
  'audit-refresh.mjs': ['2026-12-04'],
  'audit-sky.mjs': ['2026-11-19'],
  'audit-surface.mjs': ['2026-11-02'],
  'audit-swipe-back.mjs': ['2026-11-02'],
  'audit-tap-paint.mjs': ['2026-11-02'],
  'audit-taps.mjs': ['2026-11-02'],
  'audit-test-flight.mjs': ['2026-11-01'],
}
const FIXTURE_DAY = FIXTURE_NOW.toISOString().slice(0, 10)
const ISO = /'(\d{4}-\d\d-\d\d)T[\d:.]+Z'/g
/** The days of every page clock a script sets: an ISO literal's date, 'fixtures' for one from FIXTURE_NOW or fixtureClock(), 'unresolved:<name>' for a name with no const. */
function clockDays(src: string): string[] {
  const days: string[] = []
  const resolve = (expr: string, depth = 0): void => {
    if (/fixtureClock\(|FIXTURE_NOW/.test(expr)) return void days.push('fixtures')
    const literal = [...expr.matchAll(ISO)].map((m) => m[1])
    if (literal.length > 0) return void days.push(...literal)
    const name = /([A-Za-z_$][\w$]*)(?:\[\d+\])?\s*\)?\s*$/.exec(expr.replace(/^new Date\(/, ''))?.[1]
    const def = name === undefined ? null : new RegExp(`const ${name} = (.+)$`, 'm').exec(src)
    if (name === undefined || def === null || depth > 2) return void days.push(`unresolved:${name ?? expr}`)
    resolve(def[1], depth + 1)
  }
  for (const m of src.matchAll(/clock\.install\(\{ time: ([^}]+?) \}\)/g)) resolve(m[1])
  for (const m of src.matchAll(/pinDaytime\(send(?:, ([^)]+))?\)/g)) {
    if (m[1] === undefined) days.push(String(DAYTIME).slice(0, 10))
    else resolve(m[1])
  }
  return days
}

describe("every audit's page clock is the fixtures' day", () => {
  const audits = readdirSync('scripts').filter((f) => /^audit-.*\.mjs$/.test(f))
  it('fixtureClock() is FIXTURE_NOW\'s day, at the coast too, and refuses a time that is the day before there', () => {
    expect(fixtureClock('19:00').toISOString()).toBe('2026-10-30T19:00:00.000Z')
    expect(fixtureClock('04:00').toISOString().slice(0, 10)).toBe(FIXTURE_DAY)
    expect(() => fixtureClock('03:59')).toThrow()
    expect(() => fixtureClock('7:00')).toThrow()
  })
  it('the planner, the near banner and both weather-map sections take their clock from the fixtures', () => {
    for (const f of ['audit-planner.mjs', 'audit-near-banner.mjs', 'audit-weather-map.mjs']) {
      const days = clockDays(readFileSync(`scripts/${f}`, 'utf8'))
      expect(days.length, f).toBeGreaterThan(0)
      expect(days.filter((d) => d !== 'fixtures' && d !== FIXTURE_DAY), f).toEqual([])
    }
  })
  it('the reader sees an off clock: the old planner, near banner and weather-map lines read as their own days', () => {
    expect(clockDays("await page.clock.install({ time: new Date('2026-11-19T19:00:00Z') })")).toEqual(['2026-11-19'])
    expect(clockDays("const MORNING = '2026-12-06T14:18:00Z'\nawait page.clock.install({ time: new Date(MORNING) })")).toEqual(['2026-12-06'])
    expect(clockDays("const NOW = new Date('2026-11-11T21:00:00Z')\nawait page.clock.install({ time: NOW })")).toEqual(['2026-11-11'])
    expect(clockDays('await pinDaytime(send)')).toEqual(['2026-11-02'])
    expect(clockDays("await page.clock.install({ time: fixtureClock('22:24') })")).toEqual(['fixtures'])
  })
  it('no audit sets a page clock off the fixtures\' day but those listed, and each listed one still does', () => {
    const off: Record<string, string[]> = {}
    for (const f of audits) {
      const days = [...new Set(clockDays(readFileSync(`scripts/${f}`, 'utf8')).filter((d) => d !== 'fixtures' && d !== FIXTURE_DAY))].sort()
      if (days.length > 0) off[f] = days
    }
    const listed = Object.fromEntries(Object.entries(NOT_YET_ON_THE_FIXTURES_DAY).map(([f, d]) => [f, [...d].sort()]))
    expect(off).toEqual(listed)
  })
})

/* SIMPLE-8d-2f 5a: the best-sky audit replays the kept 11 Nov grid on the fixtures' day. */
describe('the best-sky replay, moved to the fixtures\' day', () => {
  const PIER = { lat: 36.8435575, lon: -75.9713104 }
  const DAY = FIXTURE_NOW.toISOString().slice(0, 10)
  it('its page clock is the fixtures\' (it was 11 Nov 21:00Z on cd05f16)', () => {
    expect(clockDays(readFileSync('scripts/audit-bestsky.mjs', 'utf8'))).toEqual(['fixtures'])
  })
  it('every hour of a kept tile moves by whole days and nothing else changes', () => {
    const kept = readFileSync('tests/data/bestsky-2026-11-11/tile-0.05-36.75--76.json', 'utf8')
    const moved = shiftReplayDay(kept, '2026-11-11', DAY)
    const a = JSON.parse(kept) as { hourly: { time: string[]; cloud_cover_low: number[] } }[]
    const b = JSON.parse(moved) as typeof a
    expect(b[0].hourly.time[0]).toBe(`${DAY}T00:00`)
    expect(b[0].hourly.time.length).toBe(a[0].hourly.time.length)
    expect(b.map((x) => x.hourly.cloud_cover_low)).toEqual(a.map((x) => x.hourly.cloud_cover_low))
    expect(moved.replace(/"\d{4}-\d\d-\d\dT/g, '"T')).toBe(kept.replace(/"\d{4}-\d\d-\d\dT/g, '"T'))
    expect(() => shiftReplayDay(kept, '2026-11-11', 'never')).toThrow()
  })
  it('the sunset\'s nearest hour is 22Z on both days, so the patch stands at the same hour', () => {
    const hourOf = (day: string) => new Date(Math.round(getTimes(new Date(`${day}T17:00:00Z`), PIER.lat, PIER.lon).sunset!.getTime() / 3_600_000) * 3_600_000).toISOString().slice(11, 13)
    expect(hourOf('2026-11-11')).toBe('22')
    expect(hourOf(DAY)).toBe('22')
    expect(fixtureClock('21:00').getTime()).toBeLessThan(getTimes(new Date(`${DAY}T17:00:00Z`), PIER.lat, PIER.lon).sunset!.getTime() - 3_600_000)
  })
})
