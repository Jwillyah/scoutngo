/*
 * SIMPLE-8d-2i, sections 5, 6 and 8: the 24 Dec gale day's rain story, the
 * day strip's marks, and the Weather page's sunset icon.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { rainLine } from '../src/core/homeRainLine.ts'
import { weekStrip, type StripDayIn } from '../src/core/surfWeekStrip.ts'
import { rainGridSpan } from '../src/core/rainGridSpan.ts'
import { cloudGridPoints, GRID_HALF_SPAN_METERS } from '../src/core/cloudGrid.ts'

const TZ = 'America/New_York'
const HOUR = 3_600_000

describe('5: one rain story', () => {
  /* 24 Dec 8:18 AM: the nowcast ends the rain ~8:45; the hourly row said 38% at 9a, then 69% from 10a to 1p. */
  const now = new Date('2026-12-24T13:18:00Z')
  const ends = new Date('2026-12-24T13:45:00Z').getTime()
  const raining = { state: 'raining', startsAt: null, endsAt: ends, endsBy: true, bars: [] }
  const hourStart = (h: number) => Date.UTC(2026, 11, 24, h + 5)
  const pct = { 8: 0.4, 9: 0.38, 10: 0.69, 11: 0.69, 12: 0.69, 13: 0.69, 14: 0.5 } as Record<number, number>
  const hours = [8, 9, 10, 11, 12, 13, 14].map((h) => ({ at: hourStart(h) + HOUR, mm: 0.2, chance: pct[h] }))

  it('the rain easing and coming back: both said, the forecast\'s own hour', () => {
    expect(rainLine(raining, hours, now, TZ)?.text).toBe('Rain easing ~8:45 AM, more likely after 10 AM')
  })
  it('no likely hour within 4 h of the end: the old line', () => {
    const dry = hours.map((h) => ({ ...h, chance: 0.2 }))
    expect(rainLine(raining, dry, now, TZ)?.text).toBe('Raining · stops by ~8:45 AM')
    /* A chance not known is not a chance: never "more likely" from a missing hour. */
    expect(rainLine(raining, hours.map((h) => ({ ...h, chance: null })), now, TZ)?.text).toBe('Raining · stops by ~8:45 AM')
  })
  it('a likely hour more than 4 h after the end is not this rain story', () => {
    const late = hours.map((h) => ({ ...h, chance: h.at - HOUR >= ends + 4 * HOUR + 1 ? 0.8 : 0.2 }))
    expect(rainLine(raining, late, now, TZ)?.text).toBe('Raining · stops by ~8:45 AM')
  })
})

describe('6: one today mark and one best mark, the same on Home and the Surf page', () => {
  const call = (words: string, quality: string) => ({ words, quality, confidence: 'firm' as const })
  const dates = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30']
  const week: StripDayIn[] = dates.map((date, i) => ({ date, call: i === 1 ? call('3–4 ft', 'Fair') : call('1–2 ft', 'Poor'), centerFt: i === 1 ? 3.5 : 1.5 }))
  /* The NWS's advisory on Thu, Fri and Sat (24 Dec): words, not marks. */
  const nws = new Map([dates[0], dates[1], dates[2]].map((d) => [d, ['Small Craft Advisory']]))

  it('one today, at most one best, whatever the NWS days', () => {
    const s = weekStrip(week, nws)
    expect(s.days.filter((d) => d.today).map((d) => d.date)).toEqual([dates[0]])
    expect(s.days.filter((d) => d.best).map((d) => d.date)).toEqual([dates[1]])
    expect(s.days.filter((d) => d.advisories.length > 0).length).toBe(3)
  })

  /* POLISH-3 2 replaced the strip's marks: today is the underlined "Today" (no box), the best the fill and its chip (src/components/surfWeekStrip.test.tsx). */
  it('the marks never look alike: today underlined, no box; the best filled, never boxed; an NWS day draws no arc', () => {
    const strip = readFileSync('src/styles/surf-week-strip.css', 'utf8')
    expect(strip).toMatch(/\.hweek__day\[data-today='true'\] \.hweek__name \{[^}]*text-decoration: underline/)
    expect(strip).not.toMatch(/\.hweek__day\[data-today='true'\] \{\s*border-color/)
    expect(strip).not.toMatch(/\.hweek__day\[data-best='true'\] \{\s*border-color/)
    expect(readFileSync('src/styles/surf-quality.css', 'utf8')).toMatch(/\.hweek__day\[data-best='true'\]\[data-sq\] \{\s*background: color-mix/)
    expect(strip).not.toMatch(/data-nws/)
    const glass = readFileSync('src/components/SurfGlass.tsx', 'utf8')
    /* The Surf page's week: today the outline (sglass__wtoday), the best day the same underline at the column's foot. */
    expect(glass).toMatch(/i === 0 \? <rect className="sglass__wtoday"/)
    expect(glass).toMatch(/<rect className="sglass__wbest" x=\{cx - col \/ 4\} y=\{WH - 3\} width=\{col \/ 2\} height=\{2\}/)
  })
})

describe('7: the forecast rain\'s grid covers the view plus 25%, so its edge is never a box inside the coast', () => {
  const VB = { lat: 36.85, lon: -75.98 }
  const inside = (view: { south: number; west: number; north: number; east: number }) => {
    const g = cloudGridPoints(rainGridSpan(view, VB).centre, undefined, rainGridSpan(view, VB).halfSpanMeters)
    const lats = g.map((p) => p.at.lat)
    const lons = g.map((p) => p.at.lon)
    /* The data reaches half a cell past the outer points; the fade is that half cell. The outer points themselves must reach the view plus its margin. */
    /* The outer points (where the fade starts) reach the view plus a quarter of its half size each way, on the longer side at least, and past the view on both. */
    const hLat = (view.north - view.south) / 2
    const hLon = (view.east - view.west) / 2
    return Math.max(...lats) >= view.north + hLat * 0.25 * 0.99 && Math.min(...lats) <= view.south - hLat * 0.25 * 0.99 && Math.max(...lons) >= view.east + hLon * 0.25 * 0.99 && Math.min(...lons) <= view.west - hLon * 0.25 * 0.99
  }
  it('12:50: the regional view round Norfolk and VB, about 4 degrees wide', () => {
    const view = { south: 35.6, west: -78.0, north: 38.1, east: -74.0 }
    const span = rainGridSpan(view, VB)
    /* The old grid: 75 km either side of the spot, a box well inside this view. */
    expect(span.halfSpanMeters).toBeGreaterThan(GRID_HALF_SPAN_METERS)
    expect(inside(view)).toBe(true)
  })
  it('any view, panned or zoomed: covered; no view known, the spot\'s own grid', () => {
    for (const view of [
      { south: 36.7, west: -76.2, north: 37.0, east: -75.8 },
      { south: 34.0, west: -80.0, north: 39.0, east: -72.0 },
      { south: 36.0, west: -77.3, north: 37.5, east: -75.1 },
    ])
      expect(inside(view), JSON.stringify(view)).toBe(true)
    expect(rainGridSpan(null, VB)).toEqual({ centre: VB, halfSpanMeters: GRID_HALF_SPAN_METERS })
  })
  it('a small pan asks nothing new: the centre snaps', () => {
    const a = rainGridSpan({ south: 35.6, west: -78.0, north: 38.1, east: -74.0 }, VB)
    const b = rainGridSpan({ south: 35.61, west: -77.99, north: 38.11, east: -73.99 }, VB)
    expect(b).toEqual(a)
  })
})

describe('8: the Weather page\'s sunset slot is Home\'s horizon sun', () => {
  it('both strips draw SunSlotIcon; the Weather page no longer draws a full sun there', () => {
    const wg = readFileSync('src/components/WeatherGlass.tsx', 'utf8')
    const home = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(wg).toMatch(/<SunSlotIcon rising=\{c\.word === 'rise'\}/)
    expect(wg).not.toMatch(/wglass__hour--sun[\s\S]{0,200}<SkyIconFilled icon="sun"/)
    expect(home).toMatch(/<SunSlotIcon rising=\{s\.sun === 'sunrise'\} \/>/)
  })
})
