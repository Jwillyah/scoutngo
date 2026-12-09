/*
 * THE ONE SKY WORD NOW, FED ONE WAY (SIMPLE-8 follow-up to 06441b1). The
 * Weather page said now's sky by src/core/weatherSkyNow.ts (a report under
 * 45 min, else the satellite's frame under 45 min, else the forecast, said as
 * such, else a dash) while the home's Weather tile, the menu, the old home
 * and its hours took freshSky's 75 minutes and no satellite: two words for
 * one moment. Every screen that says the sky NOW reads it here, from the same
 * inputs: the spot, the forecast's hours, the station's report and the
 * satellite read the briefing kept (src/lib/useBriefing.ts satLatestFor).
 * src/components/skyNowOne.test.tsx holds every screen to it.
 */
import { weatherSkyNow, type WeatherSkyNow } from '../core/weatherSkyNow.ts'
import { getPosition } from 'suncalc'
import type { SatRead } from '../core/goesNowcast.ts'
import type { MetarSky } from '../core/metar.ts'
import type { Layers } from '../core/skyWord.ts'
import { hourlyAt, type Hourly } from './tideSheetData.ts'
import { satLatestFor } from './useBriefing.ts'

export interface SkyObs {
  sky?: MetarSky | null
  visMi?: number | null
  skyAt?: Date | null
}

/**
 * Now's one sky word at a spot. `sat` defaults to the newest read the
 * briefing kept for the spot; a test passes its own (or null).
 */
export function skyNowHere(
  spot: { lat: number; lon: number },
  wx: Hourly | null,
  obs: SkyObs | null,
  now: Date,
  sat: { read: SatRead; event: Date } | null = satLatestFor(spot.lat, spot.lon),
): WeatherSkyNow | null {
  const at = (n: string) => (wx === null ? null : hourlyAt(wx, n, now))
  return skyNowFromLayers(spot, at('weather_code'), wx === null ? null : { low: at('cloud_cover_low'), mid: at('cloud_cover_mid'), high: at('cloud_cover_high') }, obs, now, sat)
}

/** The same, for a screen that holds the forecast's code and layers now rather than its hours (the map's strip). */
export function skyNowFromLayers(
  spot: { lat: number; lon: number },
  code: number | null,
  layers: Layers | null,
  obs: SkyObs | null,
  now: Date,
  sat: { read: SatRead; event: Date } | null = satLatestFor(spot.lat, spot.lon),
): WeatherSkyNow | null {
  return weatherSkyNow({
    station: obs?.sky != null && obs.skyAt != null ? { sky: obs.sky, at: obs.skyAt, visMi: obs.visMi ?? null } : null,
    sat,
    code,
    layers,
    day: getPosition(now, spot.lat, spot.lon).altitude > -0.8,
    now,
  })
}
