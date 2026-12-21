/*
 * WHICH SKY TAB THE PAGE OPENS ON (Batch SIMPLE-2, Section 4), on the fixed
 * tabs of Batch SIMPLE-3, Section 3.1: Now · Sunrise · Sunset · Night. The
 * pills never change their words; the day the event is on goes in the hero's
 * eyebrow ("TONIGHT · SUNSET 4:49 PM", "TOMORROW AM · SUNRISE 6:51 AM",
 * eventDayWord). Arithmetic on the venue's own day; the page only reads the
 * answer.
 *
 * THE RULE, on the venue's local day (sunrise, sunset and civil dusk from
 * suncalc at local noon, as src/core/moonNights.ts does):
 *
 *   before sunrise - MORNING_LEAD_MIN       night     the night still running
 *   until sunrise + NOW_AFTER_SUNRISE_MIN   sunrise   the morning's light and its call
 *   until sunset - NOW_BEFORE_SUNSET_MIN    now       the day's middle (src/core/skyNow.ts opensOnNow)
 *   until civil dusk (sun at -6°)           sunset    the evening's light and its call
 *   after civil dusk                        night     the moon and the dark
 *
 * The morning's lead is the evening's (90 minutes) so the two calls get the
 * same warning. A day with no sunrise or sunset (polar) opens on Now: there is
 * no event to lead up to and nothing here can say it is dark.
 *
 * Batch SIMPLE-5, C2: the page opens on the NEXT event's tab, never Now and
 * never Night: Sunrise until 30 min after it, Sunset until civil dusk, then
 * tomorrow's Sunrise. Now and Night are one tap away (the home's Moon tile
 * still opens on Night).
 *
 *   until sunrise + NOW_AFTER_SUNRISE_MIN   sunrise
 *   until civil dusk                        sunset
 *   after civil dusk                        sunrise (tomorrow's)
 */
import { getTimes } from 'suncalc'
import { civilDusk } from './lastLight.ts'
import { localDate } from './moonTimes.ts'
import { NOW_AFTER_SUNRISE_MIN, NOW_BEFORE_SUNSET_MIN } from './skyNow.ts'
import { zonedTimeToUtc } from './timezone.ts'

export type SkyTabId = 'now' | 'sunrise' | 'sunset' | 'night'

/** The tabs, in the order the pills show them (fixed: a swipe always goes the same way). */
export const SKY_TAB_IDS: readonly SkyTabId[] = ['now', 'sunrise', 'sunset', 'night']

/** The pills' words: fixed, whatever the day (Batch SIMPLE-3, Section 3.1; no more "This AM" / "Tmrw PM" / "Tonight" swapping). */
export const SKY_TAB_LABEL: Record<SkyTabId, string> = { now: 'Now', sunrise: 'Sunrise', sunset: 'Sunset', night: 'Night' }

/** The morning's tab opens this long before sunrise: the evening's lead, mirrored. */
export const MORNING_LEAD_MIN = NOW_BEFORE_SUNSET_MIN

const MIN = 60_000
const usable = (d: unknown): d is Date => d instanceof Date && !Number.isNaN(d.getTime())

export interface SkyDayTimes {
  sunrise: Date | null
  sunset: Date | null
  /** Civil dusk, the sun 6° down after sunset. */
  dusk: Date | null
}

/** The venue's own day's sunrise, sunset and civil dusk (suncalc at local noon). */
export function skyDayTimes(now: Date, lat: number, lon: number, timeZone: string): SkyDayTimes {
  const noon = zonedTimeToUtc(localDate(now, timeZone), '12:00', timeZone)
  if (noon === null) return { sunrise: null, sunset: null, dusk: null }
  const t = getTimes(noon, lat, lon)
  return { sunrise: usable(t.sunrise) ? t.sunrise : null, sunset: usable(t.sunset) ? t.sunset : null, dusk: civilDusk(noon, lat, lon) }
}

/** The tab the Sky page opens on at `now`, by THE RULE above. */
export function skyOpenTab(now: Date, day: SkyDayTimes): SkyTabId {
  const { sunrise, sunset, dusk } = day
  if (sunrise === null || sunset === null) return 'now'
  const t = now.getTime()
  if (t < sunrise.getTime() + NOW_AFTER_SUNRISE_MIN * MIN) return 'sunrise'
  if (dusk === null || t < dusk.getTime()) return 'sunset'
  return 'sunrise'
}

/**
 * The day an event is on, for the eyebrow (Batch SIMPLE-3, Section 3.1):
 * "Tonight" / "This morning" when it is on today's date, "Tomorrow PM" /
 * "Tomorrow AM" when tomorrow's, else the date ("Sat 21 Nov"). Never a word
 * for a day the event is not on. With no event, the kind's own word.
 */
export function eventDayWord(kind: 'sunset' | 'sunrise', event: Date | null, now: Date, timeZone: string): string {
  if (event === null) return kind === 'sunset' ? 'Sunset' : 'Sunrise'
  const d = localDate(event, timeZone)
  const today = localDate(now, timeZone)
  const tomorrow = localDate(new Date(now.getTime() + 24 * 60 * MIN), timeZone)
  if (d === today) return kind === 'sunset' ? 'Tonight' : 'This morning'
  if (d === tomorrow) return kind === 'sunset' ? 'Tomorrow PM' : 'Tomorrow AM'
  return new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }).format(event).replace(',', '')
}
