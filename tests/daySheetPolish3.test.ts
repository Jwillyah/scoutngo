/*
 * POLISH-3 5: the day sheet says what the light does for the shot, the
 * hours with the same light merged ("9a–3p · hard top light"), never "Side"
 * on every daytime hour; and on a full-moon day the moon's rise and set with
 * direction and % lit.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { daySheet, fullMoonRows, lightSpans, shiftDate } from '../src/core/daySheet.ts'

const VB = { lat: 36.85, lon: -75.98 }
const TZ = 'America/New_York'

describe('the light for the shot', () => {
  const sheet = daySheet({ date: '2026-12-25', lat: VB.lat, lon: VB.lon, timeZone: TZ, now: new Date('2026-12-25T15:00:00Z'), wx: null, fogAt: () => false } as never)
  it('no daytime hour says a bare "Side"', () => {
    for (const r of sheet.rows) expect(r.word).not.toMatch(/^Side$|^Side ·/)
  })
  it('identical daytime hours merge into one span, in order, covering every daytime hour once', () => {
    const spans = lightSpans(sheet.rows, TZ)
    const day = sheet.rows.filter((r) => r.altitude >= 0)
    expect(spans.length).toBeGreaterThan(0)
    expect(spans.length).toBeLessThan(day.length)
    for (let i = 1; i < spans.length; i += 1) expect(spans[i].words).not.toBe(spans[i - 1].words)
    const hours = spans.reduce((m, x) => m + (x.to.getTime() - x.from.getTime()) / 3_600_000, 0)
    expect(hours).toBe(day.length)
    for (const x of spans) expect(x.label).toMatch(/^\d{1,2}[ap](–\d{1,2}[ap])?$/)
  })
})

describe('the full moon on the day sheet', () => {
  it('a full-moon day (Dec 2026) lists its rise and set with direction and % lit; a new-moon day lists none', () => {
    let full: ReturnType<typeof fullMoonRows> = []
    for (let d = '2026-12-20'; d <= '2026-12-28' && full.length === 0; d = shiftDate(d, 1)) full = fullMoonRows(d, VB.lat, VB.lon, TZ)
    expect(full.length).toBeGreaterThan(0)
    for (const m of full) {
      expect(m.litPct).toBeGreaterThanOrEqual(95)
      expect(m.dir).toMatch(/^[NESW]{1,3}$/)
    }
    const rise = full.find((m) => m.kind === 'rise')
    if (rise !== undefined) expect(rise.dir).toMatch(/E/)
    expect(fullMoonRows('2026-12-09', VB.lat, VB.lon, TZ)).toEqual([])
  })
})

/* POLISH-3 5, the new look: the Surf page's glass (src/components/daySheetPage.test.tsx renders it); the sheet's stylesheet keeps no card look of its own. */
describe('the day sheet wears the Surf page glass', () => {
  it('its stylesheet keeps no card look of its own, and it loads the glass it wears', () => {
    const css = readFileSync('src/styles/daysheet.css', 'utf8')
    expect(css).not.toMatch(/\.dsheet__card\b/)
    expect(css).not.toMatch(/\.dsheet__cardhead\b/)
    expect(css).not.toMatch(/backdrop-filter/)
    const page = readFileSync('src/components/DaySheetPage.tsx', 'utf8')
    expect(page).toContain("import '../styles/weather-glass.css'")
    expect(page).toContain("import '../styles/surf-glass.css'")
    expect(page).toContain('backdrop={<SkyGlass scene={scene} />}')
  })
})
