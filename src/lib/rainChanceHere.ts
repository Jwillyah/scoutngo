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
import { stripReadAt } from '../core/homeWeather.ts'
import { hourlyAt, type Hourly } from './tideSheetData.ts'

const HOUR = 3_600_000

/** The chance of rain (0..1) for the hour starting at `slotAt` (epoch ms, on the hour), as the home's strip reads it. */
export function rainChanceAt(wx: Hourly | null, slotAt: number, now: Date): number | null {
  if (wx === null) return null
  const p = hourlyAt(wx, 'precipitation_probability', stripReadAt(slotAt, now, slotAt <= now.getTime() && now.getTime() < slotAt + HOUR))
  return p === null || !Number.isFinite(p) ? null : p / 100
}
