import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lightSteps } from '../src/core/briefing.ts'
import { codeValues, runTool } from '../src/core/callSheetTools.ts'
import { civilDawn, civilDusk, LAST_LIGHT_WORD } from '../src/core/lastLight.ts'
import { nightRead, sunBoundaries } from '../src/core/sunMoonNight.ts'
import { formatClock, zonedTimeToUtc } from '../src/core/timezone.ts'

/*
 * SIMPLE-8d-1e 4: one dusk. Jwilly, 20 Dec: "dusk = civil dusk (sun -6°,
 * geometric, suncalc getTimes' dusk), labeled last light, everywhere". On
 * 14 Dec at Virginia Beach the Sky and Sun pages said 5:20 PM (the apparent
 * -6°), the drone page and call sheet 5:17 PM, the briefing's "Dark" 5:50 PM
 * (nautical). Each screen's source now gives 5:17 PM, from one selector.
 */
const VB = { lat: 36.8435575, lon: -75.9713104 }
const TZ = 'America/New_York'
const DAY = zonedTimeToUtc('2026-12-14', '12:00', TZ)!
const clock = (d: Date | null | undefined) => (d == null ? null : formatClock(d, TZ))

describe('last light on 14 Dec at Virginia Beach', () => {
  it('the selector: 5:17 PM last light, first light its morning mirror', () => {
    expect(clock(civilDusk(DAY, VB.lat, VB.lon))).toBe('5:17 PM')
    expect(clock(civilDawn(DAY, VB.lat, VB.lon))).toBe('6:39 AM')
  })

  it('the Sky and Sun pages (sunBoundaries dark), the Night card, the briefing and the call sheet all say 5:17 PM', () => {
    const from = zonedTimeToUtc('2026-12-14', '00:00', TZ)!
    const dark = sunBoundaries(from, new Date(from.getTime() + 86_400_000), VB.lat, VB.lon).find((b) => b.kind === 'dark')
    expect(clock(dark?.at)).toBe('5:17 PM')
    const night = nightRead(zonedTimeToUtc('2026-12-14', '15:00', TZ)!, VB.lat, VB.lon, TZ)
    const row = night.next.find((e) => e.kind === 'dark')
    expect(row?.label).toBe(LAST_LIGHT_WORD)
    expect(clock(row?.at)).toBe('5:17 PM')
    const sunset = zonedTimeToUtc('2026-12-14', '16:48', TZ)!
    const steps = lightSteps('sunset', sunset, VB.lat, VB.lon, null)
    expect(steps.map((s) => s.name)).toEqual(['Clear', 'Golden', 'Color', 'Peak', 'Last light'])
    expect(clock(steps.find((s) => s.name === 'Last light')?.at)).toBe('5:17 PM')
    const ctx = { venue: VB, timeZone: TZ, units: 'ft', window: { start: zonedTimeToUtc('2026-12-14', '16:00', TZ)!, end: zonedTimeToUtc('2026-12-14', '17:30', TZ)! } } as unknown as Parameters<typeof codeValues>[0]
    expect(codeValues(ctx)['last light']).toBe('5:17 PM')
    expect((runTool('sun_times', {}, ctx) as Record<string, unknown>).last_light).toBe('5:17 PM')
  })

  it('no screen reads its own dusk: getTimes dusk, dawn and nautical times are read only in src/core/lastLight.ts', () => {
    const files: string[] = []
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)) files.push(p)
      }
    }
    walk('src')
    const offenders = files.filter((p) => !p.endsWith('lastLight.ts') && /\b(t|times|sun)\.(dusk|dawn|nauticalDusk|nauticalDawn)\b/.test(readFileSync(p, 'utf8')))
    expect(offenders).toEqual([])
    for (const p of ['src/components/SkyPage.tsx', 'src/core/sunMoonNight.ts', 'src/core/briefing.ts', 'src/core/callSheetTools.ts', 'src/components/DronePage.tsx', 'src/core/nightWindow.ts']) expect(readFileSync(p, 'utf8'), p).toMatch(/lastLight\.ts/)
  })
})
