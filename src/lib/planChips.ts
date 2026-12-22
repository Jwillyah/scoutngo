/*
 * THE PLAN MAP'S READ-ONLY WEATHER CHIPS (SIMPLE-8d-1c, 2; batch-simple8d-
 * shoot-trim.md "Two maps, never combined"). The plan map shows the weather
 * only as four chips in its top strip, Sunrise · Wind · Sky · Tide; it never
 * draws a weather layer itself. A tap opens the Weather map (or the Sun,
 * moon, night or Tide page), and Back returns to the plan.
 *
 * ONE NUMBER: each value comes from the selector the home's tile reads, never
 * a second reading. On 11 Dec the plan chip said "Overcast" while the home said
 * "Partly cloudy": the chip had worked its word out of the wind request's
 * cloud layers with no weather code, the home out of the briefing's hour, the
 * station and the satellite (src/lib/skyNowHere.ts). Now both call
 * skyNowHere on the briefing's hours, and both call windAt for the wind.
 * src/lib/planChips.test.ts holds it.
 */
import { nextSunrise } from '../core/sunrise.ts'
import { formatShortClock } from '../core/timezone.ts'
import { stationLabel, tideStationShort } from '../core/tideWater.ts'
import { MODEL_TIDE_LABEL } from '../core/modelTide.ts'
import type { WeatherMapLayer } from '../core/weatherMapRoute.ts'
import { skyNowHere, type SkyObs } from './skyNowHere.ts'
import type { Hourly } from './tideSheetData.ts'
import { tideNoneWords, type TideInfo } from './useTide.ts'
import { windAt, type WindNow } from './windNow.ts'

/** The sky word now at a spot: the home's selector (TileHome's `cond`), on the same briefing hours and station report. */
export function chipSkyNow(spot: { lat: number; lon: number }, wx: Hourly | null, obs: SkyObs | null, now: Date): string | null {
  return skyNowHere(spot, wx, obs, now)?.word ?? null
}

/** The wind now: the home's Wind tile's selector (windAt, leaned to the same station). */
export function chipWindNow(wx: Hourly | null, now: Date, obs: Parameters<typeof windAt>[2]): WindNow | null {
  return windAt(wx, now, obs, now)
}

/** "Sunrise 7:07a": the next sunrise after now at the spot, worked out in src/core/sunrise.ts; null (a dash) when there is none within three days. */
export function sunriseChipValue(now: Date, lat: number, lon: number, timeZone: string | null): string | null {
  if (timeZone === null) return null
  const rise = nextSunrise(now, lat, lon, timeZone)
  return rise === null ? null : `Sunrise ${formatShortClock(rise, timeZone)}`
}

/**
 * "Tide · Virginia Beach": the station the tide chip reads, said under the
 * strip (different spots can be right; the chip says which), its name cut to
 * fit 390 px (src/core/tideWater.ts tideStationShort; the whole name is on the
 * Tide page the chip opens). Where the turns are the model's, it says so.
 */
export function tideStationLine(tide: TideInfo): string | null {
  if (tide.status === 'model') return `Tide · ${MODEL_TIDE_LABEL}`
  /* SIMPLE-8d-2, 0.2: no station within 50 km says so on the strip too (src/lib/useTide.ts tideNoneWords). */
  /* SIMPLE-8d-2c 1: and outside the US, and still asking after TIDE_WAIT_MS. */
  if (tide.status !== 'ok') {
    const none = tideNoneWords(tide, { waiting: '', reason: false })
    if (none !== '') return none
  }
  return tide.status === 'ok' ? `Tide · ${tideStationShort(stationLabel(tide.station))}` : null
}

/**
 * Where a plan-map chip goes (SIMPLE-8d-1d, 2): Sunrise the plan's own Sun,
 * moon, night page (the light card and the sun's day are its rows, and it
 * works with no signal: the offline audit's field case), Wind the Weather map
 * on Wind, Sky the Weather map on Clouds, Tide the Tide page. Back from each
 * is the plan, as it was left.
 */
export type ChipDoor = { to: 'weathermap'; layer: WeatherMapLayer } | { to: 'tides' } | { to: 'sunmoon' }
export function planChipDoor(kind: 'golden' | 'wind' | 'cloud' | 'tide'): ChipDoor {
  if (kind === 'tide') return { to: 'tides' }
  if (kind === 'golden') return { to: 'sunmoon' }
  return { to: 'weathermap', layer: kind === 'wind' ? 'wind' : 'clouds' }
}
