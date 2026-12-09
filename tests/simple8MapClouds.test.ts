import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cloudHourLine, cloudLines, THIN_HIGH_LINE } from '../src/core/markerReadout.ts'
import { GOD_RAYS_NOW_SUN_MIN, onNow, specialNowLine, type Special } from '../src/core/specialLight.ts'
import { getSunPosition } from '../src/core/sun.ts'

/*
 * SIMPLE-8, Section 1.5 and 1.6a (phone check, Tue 8 Dec). The clouds' words
 * on the Weather map, and the planner's god-rays line in blue hour. The cloud
 * field's edge and the high cloud's veil: tests/mapCloudField.test.ts.
 */
describe('1.5: the clouds say one thing, label and bar alike', () => {
  it('high cloud only: the bar\'s header says the label\'s words, never "100% cloud cover"', () => {
    const layers = [0, 5, 100] as const
    expect(cloudLines(100, layers)[0]).toBe(THIN_HIGH_LINE)
    expect(cloudHourLine(100, layers)).toBe(THIN_HIGH_LINE)
    expect(cloudHourLine(100, layers)).toBe(cloudLines(100, layers)[0])
  })
  it('a low deck is still its percent; a silent forecast is said, never a zero', () => {
    expect(cloudHourLine(100, [90, 0, 100])).toBe('100% cloud cover')
    expect(cloudHourLine(40, null)).toBe('40% cloud cover')
    expect(cloudHourLine(null, [null, null, null])).toBe('cloud cover: no data')
    expect(cloudHourLine(undefined, null)).toBe('cloud cover: no data')
  })
  it('the clouds readout wraps its words onto a second line, never cut with an ellipsis', () => {
    const css = readFileSync('src/styles/timeline.css', 'utf8')
    const rule = css.slice(css.indexOf(".lmark__card[data-marker-readout='clouds'] .lmark__line {"))
    const body = rule.slice(0, rule.indexOf('}'))
    expect(body).toMatch(/white-space: normal/)
    expect(body).toMatch(/text-overflow: clip/)
    /* It comes after the base line rule (nowrap, ellipsis), so it wins. */
    expect(css.indexOf(".lmark__card[data-marker-readout='clouds'] .lmark__line {")).toBeGreaterThan(css.indexOf('.lmark__line {'))
  })
})

describe('1.6a: god rays are not "now" once the sun is 2° down, and the line is plain words', () => {
  /* New Smyrna Beach, 8 Dec 2026: the 5 PM hour's window (rule true at 5 PM, sun up) held to 6 PM, past sunset. */
  const NSB = { lat: 29.0258, lon: -80.927 }
  const rays: Special = { kind: 'rays', from: new Date('2026-12-08T22:00:00Z'), to: new Date('2026-12-08T23:00:00Z'), agree: 4, of: 5, word: 'likely', why: '' }
  const at548 = new Date('2026-12-08T22:48:00Z')
  const at510 = new Date('2026-12-08T22:10:00Z')
  it('5:48 PM EST, blue hour: the sun is computed below -2°, so no god rays now', () => {
    const alt = getSunPosition(at548, NSB.lat, NSB.lon).altitude
    expect(alt).toBeLessThan(GOD_RAYS_NOW_SUN_MIN)
    expect(onNow(rays, at548, alt)).toBe(false)
  })
  it('5:10 PM, the sun still up: god rays now', () => {
    const alt = getSunPosition(at510, NSB.lat, NSB.lon).altitude
    expect(alt).toBeGreaterThan(0)
    expect(onNow(rays, at510, alt)).toBe(true)
  })
  it('the cut-off is the sun at -2°; other kinds keep their window (fog is seen in twilight)', () => {
    expect(onNow(rays, at548, -1.9)).toBe(true)
    expect(onNow(rays, at548, -2)).toBe(false)
    expect(onNow(rays, at548, Number.NaN)).toBe(false)
    expect(onNow({ ...rays, kind: 'fog' }, at548, -5)).toBe(true)
    expect(onNow(rays, new Date('2026-12-08T23:00:00Z'), 10)).toBe(false)
  })
  it('the line says "God rays likely now", no count of models', () => {
    expect(specialNowLine(rays)).toBe('God rays likely now')
    const plan = readFileSync('src/components/PlanMode.tsx', 'utf8')
    expect(plan).not.toMatch(/now · \$\{specialNow\.agree\} of \$\{specialNow\.of\} models/)
    expect(plan).toMatch(/`\$\{specialNowLine\(specialNow\)\}/)
    const hook = readFileSync('src/lib/useSpecialNow.ts', 'utf8')
    expect(hook).toMatch(/onNow\(s, at, sunAlt\)/)
  })
})
