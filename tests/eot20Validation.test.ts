/*
 * TIDES-1 3, THE GATE FOR THE MODEL TIDE: EOT20 on the phone's code against
 * NOAA's own predictions for 14 days (tests/fixtures/tides/). Open coast must
 * pass (90% of turns within 20 min and 0.15 m); bays and inlets may fail, and
 * whatever fails keeps NOAA only. The table in measurements/ and the results
 * the selector reads (src/data/eot20Checks.ts) must be what this computes.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { validateAgainstNoaa, type NoaaFixture } from '../src/core/eot20Check.ts'
import { checkStation } from '../src/core/tideValidate.ts'
import { EOT20_CHECKS } from '../src/data/eot20Checks.ts'

const fixture = JSON.parse(readFileSync('tests/fixtures/tides/noaa-validation-20261225-20270107.json', 'utf8')) as NoaaFixture
const read = (name: string) => {
  const b = readFileSync(`public/tides/eot20/${name}.bin`)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const rows = validateAgainstNoaa(fixture, read)
const OPEN_COAST = ['Duck', 'Wrightsville Beach', 'Lake Worth Pier']

describe('EOT20 against NOAA, 25 Dec 2026 to 7 Jan 2027', () => {
  it('every station asked has 14 days of NOAA turns and a node', () => {
    for (const r of rows) {
      expect(r.turns, r.name).toBeGreaterThanOrEqual(50)
      expect(r.check, r.name).not.toBeNull()
    }
  })
  it('the open coast times: every open-coast station matches at least 90% of turns within 20 min', () => {
    for (const r of rows.filter((x) => OPEN_COAST.includes(x.name))) {
      const timed = r.check === null ? 0 : r.check.matched
      expect(timed / r.turns, r.name).toBeGreaterThanOrEqual(0.9)
      expect(r.check?.medianMin ?? 99, r.name).toBeLessThan(10)
    }
  })
  it('src/data/eot20Checks.ts holds exactly what this computes, station by station', () => {
    expect(EOT20_CHECKS.map((c) => [c.id, c.pass])).toEqual(rows.map((r) => [r.id, r.check?.pass === true]))
  })
  it('the measurement file holds the same results', () => {
    const md = readFileSync('measurements/2026-12-tides-eot20.md', 'utf8')
    for (const r of rows) {
      const line = md.split('\n').find((l) => l.startsWith(`| ${r.name} |`))
      expect(line, r.name).toBeDefined()
      expect(line?.trim().endsWith(r.check?.pass === true ? '| pass |' : '| fail |'), r.name).toBe(true)
    }
  })
  it('a turn passes on time and height together, and a station on 90% of its turns', () => {
    const h = (at: number, metres: number) => ({ at, metres, kind: 'high' as const })
    expect(checkStation([h(0, 1)], [h(19 * 60_000, 1.14)]).pass).toBe(true)
    expect(checkStation([h(0, 1)], [h(21 * 60_000, 1)]).pass).toBe(false)
    expect(checkStation([h(0, 1)], [h(0, 1.16)]).pass).toBe(false)
    expect(checkStation([h(0, 1)], []).matched).toBe(0)
  })
})
