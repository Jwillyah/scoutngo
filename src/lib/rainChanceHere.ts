/*
 * THE ONE RAIN CHANCE BY THE HOUR (SIMPLE-8b, 1.12). 10 Dec, 8:47 AM: the
 * home's strip said 10a 9%, the Weather page's 33%, and the page's Now 17%
 * under a Today of 100%. The home read the briefing's precipitation_probability
 * (Open-Meteo's, the forecast its temperatures and icons are from); the page
 * read the six-model blend's chance (src/core/modelSkill.ts rainChance). One
 * series now: the briefing's, read at the time the home's strip reads an hour
 * (src/core/homeWeather.ts stripReadAt: now for the hour holding now, else the
 * hour's half past). The page's hours, its Now, the picked hour, the Rain
 * tile's "Next" and Today's row all read this. Null when the forecast did not
 * say, never a zero.
 */
import { nowcastWetHour, rainHour, stripReadAt } from '../core/homeWeather.ts'
import type { SkyIcon } from '../core/homeDay.ts'
import { hourlyAt, type Hourly } from './tideSheetData.ts'

const HOUR = 3_600_000

/** The chance of rain (0..1) for the hour starting at `slotAt` (epoch ms, on the hour), as the home's strip reads it. */
export function rainChanceAt(wx: Hourly | null, slotAt: number, now: Date): number | null {
  if (wx === null) return null
  const p = hourlyAt(wx, 'precipitation_probability', stripReadAt(slotAt, now, slotAt <= now.getTime() && now.getTime() < slotAt + HOUR))
  return p === null || !Number.isFinite(p) ? null : p / 100
}

/** SIMPLE-8b: the forecast's rain (mm) in the hour starting at `slotAt`: Open-Meteo's hourly precipitation at T is the hour before T, so the hour's own is read at its end. Null when not said. */
export function rainMmIn(wx: Hourly | null, slotAt: number): number | null {
  if (wx === null) return null
  const mm = hourlyAt(wx, 'precipitation', new Date(slotAt + HOUR))
  return mm === null || !Number.isFinite(mm) ? null : mm
}

/**
 * SIMPLE-8b (decided 10 Dec): one hour of the Weather page's strip, the home
 * strip's way (src/core/homeWeather.ts rainHour): an hour with rain (the
 * nowcast's, the forecast's sky or amount) shows the rain icon and its own
 * chance from this one series; a dry hour its sky, and its chance from
 * RAIN_SHOW_PCT, the home strip's one threshold (SIMPLE-8c, 0: the page
 * passed 10%, so it said hours the home did not).
 */
export function rainHourHere(wx: Hourly | null, slotAt: number, now: Date, icon: SkyIcon | null, nowcast: readonly { from: number; mm: number | null }[] | null, rainingNow = false): { icon: SkyIcon | null; pct: number | null; wet: boolean; rainingNow: boolean } {
  const chance = rainChanceAt(wx, slotAt, now)
  /* The hour holding now is the observed sky's (the one sky word, the radar's nowcast), never the forecast's amount over it. */
  const isNow = slotAt <= now.getTime() && now.getTime() < slotAt + HOUR
  /* SIMPLE-8d-2i, 9: raining at the spot now (the nowcast's state), the Now hour says "Rain", never a chance (the home strip's rule). */
  return rainHour({ icon, pct: chance === null ? null : chance * 100, mm: isNow ? null : rainMmIn(wx, slotAt), nowcastWet: nowcastWetHour(nowcast, slotAt) || (isNow && rainingNow), now: isNow })
}
