import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import PLAN_SRC from '../components/PlanMode.tsx?raw'
import TILE_SRC from '../components/TileHome.tsx?raw'
import APP_SRC from '../App.tsx?raw'
import PW_SRC from '../../scripts/gate/playwright.mjs?raw'
import CDP_SRC from '../../scripts/cdp.mjs?raw'
import { FeaturesSheet } from '../components/FeaturesSheet.tsx'
import { PLAN_CHIP_DOORS } from '../config/flags.ts'
import { nextSunrise } from '../core/sunrise.ts'
import { formatShortClock } from '../core/timezone.ts'
import { AUDIT_ONLY_ROWS, PLAN_AUDIT_ROWS_KEY, planAuditRows } from './planAuditRows.ts'
import { chipWindNow, planChipDoor, sunriseChipValue, tideStationLine } from './planChips.ts'
import type { Hourly } from './tideSheetData.ts'
import type { TideInfo } from './useTide.ts'
import { windAt } from './windNow.ts'

/*
 * SIMPLE-8d-1c, 2 (batch-simple8d-shoot-trim.md): the plan map's Weather row,
 * Hazards, Light map, Skyline, Sun arc and Moon path are hidden for launch and
 * shown only where the audits set PLAN_AUDIT_ROWS_KEY; the top strip's chips are
 * read-only (Sunrise · Wind · Sky · Tide) and open the Weather map or the Tide
 * page. The sky chip against the home tile is src/components/skyNowOne.test.tsx.
 */
const noop = () => {}
const store = new Map<string, string>()
const fakeStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }
afterEach(() => {
  store.clear()
  delete (globalThis as { localStorage?: unknown }).localStorage
})
const sheet = (withWeather: boolean) =>
  renderToStaticMarkup(
    <FeaturesSheet weather="off" onWeather={noop} rows={[]} moreRows={[]} links={[]} base="satellite" onBase={noop} baseNote={null} tools={[]} credit="Imagery Esri" withWeather={withWeather} />,
  )

describe('the audit-only rows: hidden for a phone, shown for the audits', () => {
  it('a phone that never set the key (or has no storage) gets false', () => {
    expect(planAuditRows()).toBe(false)
    ;(globalThis as { localStorage?: unknown }).localStorage = fakeStorage
    expect(planAuditRows()).toBe(false)
  })
  it('the audits\' key turns them on', () => {
    ;(globalThis as { localStorage?: unknown }).localStorage = fakeStorage
    store.set(PLAN_AUDIT_ROWS_KEY, 'on')
    expect(planAuditRows()).toBe(true)
  })
  it('storage that throws is a phone, not an audit', () => {
    ;(globalThis as { localStorage?: unknown }).localStorage = { getItem: () => { throw new Error('blocked') } }
    expect(planAuditRows()).toBe(false)
  })
  it('the Weather row (Off · Rain · Wind · Clouds · Tide) is drawn only with withWeather', () => {
    expect(sheet(false)).not.toContain('data-weather=')
    expect(sheet(false)).not.toContain('Weather on the map')
    const on = sheet(true)
    for (const w of ['off', 'radar', 'wind', 'clouds', 'tide']) expect(on).toContain(`data-weather="${w}"`)
  })
  it('PlanMode hands the key\'s answer to the panel, filters Hazards, Light map, Sun arc, Moon path, and gates Skyline and "What is mapped here"', () => {
    expect([...AUDIT_ONLY_ROWS].sort()).toEqual(['hazards', 'lightmap', 'moon', 'sun'])
    expect(PLAN_SRC).toContain('const [auditRowsOn] = useState(planAuditRows)')
    expect(PLAN_SRC).toContain('withWeather={auditRows}')
    expect(PLAN_SRC.match(/filter\(\(id\) => auditRows \|\| !AUDIT_ONLY_ROWS\.includes\(id\)\)/g)?.length).toBe(2)
    expect(PLAN_SRC).toContain("...(auditRows ? [{ label: 'Skyline'")
    expect(PLAN_SRC).toContain("...(auditRows ? [{ label: 'What is mapped here'")
  })
  it('both audit harnesses set the key (playwright contexts and CDP tabs), and nothing in the app writes it', () => {
    expect(PW_SRC).toContain("localStorage.setItem('scoutngo.planAuditRows.v1', 'on')")
    expect(CDP_SRC).toContain("localStorage.setItem('scoutngo.planAuditRows.v1', 'on')")
    expect(PLAN_AUDIT_ROWS_KEY).toBe('scoutngo.planAuditRows.v1')
    const all = import.meta.glob('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const writers = Object.entries(all).filter(([f, s]) => !/\.test\.tsx?$/.test(f) && /setItem\(PLAN_AUDIT_ROWS_KEY|planAuditRows\.v1', 'on'/.test(s)).map(([f]) => f)
    expect(writers).toEqual([])
  })
})

const TZ = 'America/New_York'
const NOW = new Date('2026-12-20T01:30:00Z') /* 8:30 PM in Virginia Beach, after dark */
const VB = { lat: 36.85, lon: -75.98 }

describe('the read-only chips', () => {
  it('Sunrise is the next sunrise, by formatShortClock, a dash with no zone', () => {
    const rise = nextSunrise(NOW, VB.lat, VB.lon, TZ)
    expect(rise).not.toBeNull()
    expect(sunriseChipValue(NOW, VB.lat, VB.lon, TZ)).toBe(`Sunrise ${formatShortClock(rise as Date, TZ)}`)
    expect(sunriseChipValue(NOW, VB.lat, VB.lon, TZ)).toMatch(/^Sunrise 7:\d\da$/)
    expect(sunriseChipValue(NOW, VB.lat, VB.lon, null)).toBeNull()
  })
  it('the wind chip is the home tile\'s windAt, the same number', () => {
    const H = 3_600_000
    const wx: Hourly = {
      times: Array.from({ length: 6 }, (_, k) => Math.floor(NOW.getTime() / H) * H + (k - 2) * H),
      values: { wind_speed_10m: Array(6).fill(5), wind_direction_10m: Array(6).fill(210), wind_gusts_10m: Array(6).fill(8) },
    } as unknown as Hourly
    expect(chipWindNow(wx, NOW, null)).toEqual(windAt(wx, NOW, null, NOW))
    expect(chipWindNow(wx, NOW, null)).not.toBeNull()
    expect(TILE_SRC).toContain('const wind = windAt(wx, now, obs)')
    expect(PLAN_SRC).toContain('chipWindNow(briefWx.wx, new Date(), stationObs)')
  })
  it('the tide chip names its station; no station, no line', () => {
    const ok = { status: 'ok', station: { id: '8638863', name: 'Chesapeake Bay Bridge Tunnel' }, distanceKm: 3, distant: false, predictions: { extremes: [] } } as unknown as TideInfo
    expect(tideStationLine(ok)).toMatch(/^Tide · \S/)
    expect(tideStationLine({ status: 'loading' })).toBeNull()
    expect(PLAN_SRC).toContain('tideStationLine(tide)')
  })
  it('a tap opens the Sun, moon, night page (Sunrise), the Weather map on its layer (Wind, Sky) or the Tide page; on the plan map only, PLAN_CHIP_DOORS on', () => {
    expect(planChipDoor('golden')).toEqual({ to: 'sunmoon' })
    expect(planChipDoor('wind')).toEqual({ to: 'weathermap', layer: 'wind' })
    expect(planChipDoor('cloud')).toEqual({ to: 'weathermap', layer: 'clouds' })
    expect(planChipDoor('tide')).toEqual({ to: 'tides' })
    expect(PLAN_SRC).toContain("if (PLAN_CHIP_DOORS && planner && (kind === 'golden' || kind === 'wind' || kind === 'cloud' || kind === 'tide'))")
    expect(PLAN_SRC).toContain("else if (door.to === 'sunmoon') {\n          setSkyTab('now')\n          setCard({ kind: 'sky' } as SheetCard)")
    expect(PLAN_SRC).toContain('openWeatherMap(door.layer)\n          fromPlanChip.current = true')
    expect(PLAN_CHIP_DOORS).toBe(true)
  })
  /*
   * BACK IS THE PLAN, ITS POSITIONS KEPT (SIMPLE-8d-1d, 2). The plan's positions are App's (the planner ask,
   * src/lib/planner.ts), not PlanMode's; the doors only change what PlanMode shows over the plan. So: no door, and
   * neither Back (the Weather map's leaveWeatherMap, the Sky page's onBack), touches the ask or its positions, and
   * the Sky page's Back only closes itself. The real round trip, a position placed then each chip and Back, is
   * scripts/audit-planner.mjs ("chip › … › Back: the plan, N positions").
   */
  it('a door and its Back leave the plan and its positions alone', () => {
    const body = (src: string, start: string, stop: string) => {
      const a = src.indexOf(start)
      expect(a).toBeGreaterThan(-1)
      return src.slice(a, src.indexOf(stop, a + start.length))
    }
    const open = body(PLAN_SRC, 'openWeatherNow.current = (layer, v, at) => {', '\n  }\n')
    /* The Weather map's Back from a chip stays on the plan: leaveWind returns before onHome (which spends the ask), and any other way in clears the mark. */
    const wind = body(PLAN_SRC, 'const leaveWind = () => {', '\n  }\n')
    expect(open).toContain('fromPlanChip.current = false')
    const chipReturn = wind.indexOf('if (fromPlanChip.current) {')
    expect(chipReturn).toBeGreaterThan(-1)
    expect(wind.indexOf('return', chipReturn)).toBeLessThan(wind.indexOf('onHome?.()'))
    const leave = body(PLAN_SRC, 'const leaveWeatherMap = () => {', '\n  }\n')
    const chip = body(PLAN_SRC, 'const openChip = useCallback(', '\n  )\n')
    for (const src of [open, leave, chip]) expect(src).not.toMatch(/onPlan|setPlan|positions|onAsk|setAsk|planner\s*=/)
    const skyBack = body(APP_SRC, '<SkyPage', '/>')
    expect(body(skyBack, 'onBack={() => {', '}}')).toBe('onBack={() => {\n            setSkyOpen(false)\n            setSkyTab(undefined)\n          ')
  })
})
