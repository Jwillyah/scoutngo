import { describe, expect, it } from 'vitest'
import { RAIN_HOUR_MM, rainHour, weatherStrip } from '../src/core/homeWeather.ts'
import type { SkyIcon } from '../src/core/homeDay.ts'
import { rainChanceAt, rainHourHere, rainMmIn } from '../src/lib/rainChanceHere.ts'
import type { Hourly } from '../src/lib/tideSheetData.ts'

/*
 * SIMPLE-8b, decided 10 Dec: "rain: EACH hour shows its own rain icon + %
 * when that hour has rain (not only the first hour)". Before, the home strip
 * gave an hour the rain icon only when the nowcast (the radar's next two
 * hours) put rain in it; an hour later on that the forecast rained in kept its
 * cloud, a "60%" under it. The Weather page's strip never read the nowcast at
 * all. Now both strips read one rule (src/core/homeWeather.ts rainHour) on the
 * one rain series (src/lib/rainChanceHere.ts).
 */
const HOUR = 3_600_000
const TZ = 'America/New_York'
const SPOT = { lat: 36.851, lon: -75.98 }
/** Thu 10 Dec 2026, 9:20 AM EST. */
const NOW = new Date('2026-12-10T14:20:00Z')
const H0 = Math.floor(NOW.getTime() / HOUR) * HOUR

/* Six hours: 9a now (cloud), rain from the forecast at 11a, 12p and 1p (cloud by its code, 0.4–1.2 mm), dry after. */
const PCT = [30, 40, 70, 85, 60, 15]
const MM = [0, 0, 0.4, 1.2, 0.3, 0]
/* On the hour, as Open-Meteo gives it: the chance at H0 + k h is hour k's; the precipitation at T is the hour before T, so hour k's amount sits at H0 + (k + 1) h. */
const WX: Hourly = {
  times: Array.from({ length: 10 }, (_, i) => H0 + (i - 1) * HOUR),
  values: {
    precipitation_probability: Array.from({ length: 10 }, (_, i) => PCT[i - 1] ?? null),
    precipitation: Array.from({ length: 10 }, (_, i) => MM[i - 2] ?? null),
  },
}
/* The nowcast reaches only the first hour: wet from 9:30. */
const NOWCAST = Array.from({ length: 8 }, (_, q) => ({ from: H0 + q * 15 * 60_000, mm: q >= 2 && q < 4 ? 0.2 : 0 }))

describe('each hour with rain shows its own rain icon and chance', () => {
  it('the rule, hour by hour', () => {
    const r = (icon: SkyIcon | null, pct: number | null, mm: number | null, nowcastWet = false) => rainHour({ icon, pct, mm, nowcastWet })
    /* The forecast rains in it: the rain icon, its chance. */
    expect(r('cloud', 60, 0.4)).toEqual({ icon: 'rain', pct: 60, wet: true, rainingNow: false })
    /* A low chance with rain in the hour still says it (never left out because it is low). */
    expect(r('partly', 12, RAIN_HOUR_MM)).toEqual({ icon: 'rain', pct: 12, wet: true, rainingNow: false })
    /* Its own sky already wet: kept (a storm stays a storm, snow stays snow). */
    expect(r('storm', 40, 1)).toEqual({ icon: 'storm', pct: 40, wet: true, rainingNow: false })
    expect(r('snow', 50, 0)).toEqual({ icon: 'snow', pct: 50, wet: true, rainingNow: false })
    /* The nowcast's hour, as 4.8 had it: rain, and the forecast's own chance whatever it is. */
    expect(r('cloud', 9, 0, true)).toEqual({ icon: 'rain', pct: 9, wet: true, rainingNow: false })
    /* A dry hour: its sky; its chance from the floor (20% on the home), else nothing (never a dash). */
    expect(r('cloud', 60, 0)).toEqual({ icon: 'cloud', pct: 60, wet: false, rainingNow: false })
    expect(r('sun', 10, 0)).toEqual({ icon: 'sun', pct: null, wet: false, rainingNow: false })
    expect(r('sun', null, null)).toEqual({ icon: 'sun', pct: null, wet: false, rainingNow: false })
    /* A chance not said is not made up. */
    expect(r('cloud', null, 0.5)).toEqual({ icon: 'rain', pct: null, wet: true, rainingNow: false })
  })

  it('the home strip: every hour the forecast rains in, not only the nowcast\'s first hour (failed before: 11a, 12p, 1p kept their cloud)', () => {
    const slots = weatherStrip({
      now: NOW,
      timeZone: TZ,
      ...SPOT,
      hours: 6,
      nowcast: NOWCAST,
      hour: (_t, _first, slotAt) => {
        const k = Math.round((slotAt - H0) / HOUR)
        return { icon: 'cloud', tC: 10, rainPct: PCT[k], mm: rainMmIn(WX, slotAt) }
      },
    }).filter((s) => s.kind === 'hour')
    expect(slots.map((s) => s.icon)).toEqual(['rain', 'cloud', 'rain', 'rain', 'rain', 'cloud'])
    /* SIMPLE-8d-1d 4: Now, which the nowcast says rains, says "Rain", not the model's 30%. */
    expect(slots.map((s) => s.rainPct)).toEqual([null, 40, 70, 85, 60, null])
    expect(slots[0].rainNow).toBe(true)
    /* Icon and chance together: every later rain icon has its own chance under it. */
    for (const s of slots) if (s.icon === 'rain' && s.rainNow !== true) expect(s.rainPct).not.toBeNull()
  })

  it('now is the observed sky\'s: the forecast\'s amount over the hour holding now does not paint it rain', () => {
    const slots = weatherStrip({ now: NOW, timeZone: TZ, ...SPOT, hours: 2, nowcast: null, hour: (_t, _f, slotAt) => ({ icon: 'cloud', tC: 10, rainPct: 5, mm: slotAt === H0 ? 2 : 0 }) }).filter((s) => s.kind === 'hour')
    expect(slots[0].icon).toBe('cloud')
    expect(slots[0].rainPct).toBeNull()
    expect(rainHourHere({ ...WX, values: { ...WX.values, precipitation: WX.values.precipitation.map(() => 2) } }, H0, NOW, 'cloud', null).icon).toBe('cloud')
  })

  it('the Weather page\'s hours say what the home\'s say, hour for hour (one rule, one series)', () => {
    const home = weatherStrip({
      now: NOW,
      timeZone: TZ,
      ...SPOT,
      hours: 6,
      nowcast: NOWCAST,
      /* As src/components/TileHome.tsx asks it. */
      hour: (_t, _first, slotAt) => {
        const c = rainChanceAt(WX, slotAt, NOW)
        return { icon: 'cloud', tC: 10, rainPct: c === null ? null : c * 100, mm: rainMmIn(WX, slotAt) }
      },
    }).filter((s) => s.kind === 'hour')
    for (const s of home) {
      const page = rainHourHere(WX, s.at, NOW, 'cloud', NOWCAST)
      expect(page.icon, new Date(s.at).toISOString()).toBe(s.icon)
      expect(page.pct, new Date(s.at).toISOString()).toBe(s.rainPct)
    }
  })

  it('the forecast\'s rain for an hour is read at the hour\'s end (Open-Meteo gives each hour\'s total at its end)', () => {
    expect(rainMmIn(WX, H0 + 2 * HOUR)).toBe(0.4)
    expect(rainMmIn(WX, H0 + 3 * HOUR)).toBe(1.2)
    expect(rainMmIn(null, H0)).toBeNull()
  })
})
