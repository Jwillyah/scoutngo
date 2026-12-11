import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RAIN_SHOW_PCT, rainChanceShown, rainHour } from '../src/core/homeWeather.ts'
import { rainHourHere } from '../src/lib/rainChanceHere.ts'
import type { Hourly } from '../src/lib/tideSheetData.ts'

/*
 * SIMPLE-8c, 0 (decided 11 Dec): "Rain %: ONE threshold everywhere, 20%
 * (home strip and Weather page show the same hours)". Before, the home strip
 * said a dry hour's chance from 20% (RAIN_SHOW_PCT) and the Weather page's
 * hours from 10% (WeatherGlass passed its own floor to rainHourHere), its
 * 7-day rows and the storm outlook from 10% (`< 0.1` written in each): a dry
 * 15% hour was "15%" on the page and nothing on the home.
 */
const HOUR = 3_600_000
const NOW = new Date('2026-12-10T14:20:00Z')
const H0 = Math.floor(NOW.getTime() / HOUR) * HOUR
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

describe('one rain threshold, 20%, home and Weather page', () => {
  it('is 20%', () => {
    expect(RAIN_SHOW_PCT).toBe(20)
  })

  it('rainChanceShown: under 20% says nothing, 20% and up the whole percent, not said is nothing', () => {
    expect(rainChanceShown(0.15)).toBeNull()
    expect(rainChanceShown(0.199)).toBeNull()
    expect(rainChanceShown(0.2)).toBe(20)
    expect(rainChanceShown(0.334)).toBe(33)
    expect(rainChanceShown(null)).toBeNull()
    expect(rainChanceShown(Number.NaN)).toBeNull()
  })

  it('a dry 15% hour: the Weather page\'s hour says nothing, as the home strip\'s does (the page said "15%" before)', () => {
    const wx: Hourly = { times: [H0, H0 + HOUR, H0 + 2 * HOUR, H0 + 3 * HOUR], values: { precipitation_probability: [15, 15, 15, 15], precipitation: [0, 0, 0, 0] } }
    const home = rainHour({ icon: 'cloud', pct: 15, mm: 0, nowcastWet: false })
    const page = rainHourHere(wx, H0 + HOUR, NOW, 'cloud', null)
    expect(home.pct).toBeNull()
    expect(page.pct).toBe(home.pct)
    /* No screen floor of its own: the page cannot pass one. */
    expect(rainHourHere.length).toBe(5)
  })

  it('no screen writes a threshold of its own: every rain % shown on the Weather page and the storm outlook goes through rainChanceShown or rainHourHere', () => {
    const files = ['src/components/WeatherGlass.tsx', 'src/components/WeatherPage.tsx', 'src/components/WeatherPages.tsx', 'src/components/WeatherHome.tsx', 'src/components/StormOutlook.tsx', 'src/components/TileHome.tsx']
    for (const f of files) {
      const s = src(f)
      expect(s, f).not.toMatch(/(rainChance|chance|\bc)\s*<\s*0\.\d/)
      expect(s, f).not.toMatch(/rainHourHere\([^)]*,\s*\d+\s*\)/)
    }
    for (const f of ['src/components/WeatherGlass.tsx', 'src/components/WeatherPage.tsx', 'src/components/WeatherPages.tsx', 'src/components/WeatherHome.tsx', 'src/components/StormOutlook.tsx']) expect(src(f), f).toMatch(/rainChanceShown\(/)
  })
})
