import { useMemo } from 'react'
import { getMoonIllumination, getMoonPosition, getPosition } from 'suncalc'
import { skyGlassScene, SKY_GLASS_STATES, type SkyGlassScene } from '../core/skyGlass.ts'
import { readForcedGlass } from './liveSkySetting.ts'

/*
 * THE SKY PAGE'S BACKGROUND (SIMPLE-7, S2.10): W1's sky engine
 * (src/core/skyGlass.ts), fed the way the Weather page feeds it: the sun and
 * the moon now (suncalc), the forecast's weather code and cloud for this
 * hour, the sky word winning over the layers. Sun altitude first, clouds
 * second, so the two pages draw the same sky.
 */
type Cover = { low: number | null; mid: number | null; high: number | null } | null

/** The scene for one minute: pure, so the home, the Weather page and the Sky page can be held to the same sky. */
export function skyGlassAt(venue: { lat: number; lon: number }, t: Date, code: number | null, cover: Cover, word: string | null): SkyGlassScene {
  const sun = getPosition(t, venue.lat, venue.lon)
  const m = getMoonPosition(t, venue.lat, venue.lon)
  const ill = getMoonIllumination(t)
  const layers = cover === null ? [] : [cover.low, cover.mid, cover.high].filter((x): x is number => x !== null)
  const top = layers.length === 0 ? null : Math.max(...layers)
  const w = word?.toLowerCase() ?? null
  const pct = top === null ? null : w === 'overcast' ? 100 : w === 'clear' ? Math.min(top, 5) : top
  return skyGlassScene({ sun: { alt: sun.altitude, az: sun.azimuth }, moon: { alt: m.altitude, az: m.azimuth, fraction: ill.fraction }, code, cover: pct, fallingNow: null, fogSeen: false, wind: null })
}

export function useSkyGlassNow(venue: { lat: number; lon: number }, now: Date, code: number | null, cover: Cover, word: string | null): SkyGlassScene {
  const minute = Math.floor(now.getTime() / 60_000)
  return useMemo(() => {
    const forced = readForcedGlass()
    if (forced !== null && forced in SKY_GLASS_STATES) return skyGlassScene(SKY_GLASS_STATES[forced as keyof typeof SKY_GLASS_STATES])
    return skyGlassAt(venue, new Date(minute * 60_000), code, cover, word)
  }, [minute, venue.lat, venue.lon, code, cover?.low, cover?.mid, cover?.high, word]) // eslint-disable-line react-hooks/exhaustive-deps
}
