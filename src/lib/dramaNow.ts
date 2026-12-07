import { getPosition } from 'suncalc'
import { ASOS_STATIONS } from '../data/asosStations.ts'
import { dramaticSky, type Drama, type DramaStation } from '../core/dramaticSky.ts'
import { bearingBetween, distanceMeters, type LatLon } from '../core/geo.ts'
import { windsNear, type LevelWind } from '../core/deckMotion.ts'
import type { SatRead } from '../core/goesNowcast.ts'
import type { MetarSky } from '../core/metar.ts'

/*
 * "DRAMATIC SKY NOW" FROM WHAT THE APP HAS READ (Batch SIMPLE-6, H9). The
 * rule is src/core/dramaticSky.ts; this only hands it the briefing's own
 * pieces: the stations' latest reports (where each station is, from the
 * bundled ASOS list; a station not in it does not count), the satellite's
 * line toward the sun at the next event (the line runs to the sun's azimuth
 * at that event), and the models' winds by height for the hour nearest now.
 * Nothing is asked for this; with any piece missing, nothing is said.
 */
const where = new Map<string, LatLon>()
function stationAt(id: string): LatLon | null {
  if (where.size === 0) for (const [sid, , lat, lon] of ASOS_STATIONS) where.set(sid, { lat, lon })
  return where.get(id) ?? null
}

/** The sun's compass bearing (this app's suncalc gives degrees from north, as SkyPage's compassPoint(sunNow.azimuth) reads it). */
export const sunAzDeg = (t: Date, at: LatLon): number => getPosition(t, at.lat, at.lon).azimuth

export function dramaNow(
  at: LatLon,
  now: Date,
  stations: readonly { sky: MetarSky; at: string }[] | null,
  sat: { read: SatRead | null; event: Date } | null,
  windsByHour: readonly { at: number; winds: readonly LevelWind[] }[] | null,
): Drama | null {
  const list: DramaStation[] = (stations ?? []).flatMap((s) => {
    const p = stationAt(s.sky.station)
    const t = new Date(s.at)
    if (s.at === '' || Number.isNaN(t.getTime())) return []
    return [{ sky: s.sky, at: t, km: p === null ? null : distanceMeters(at, p) / 1000, bearingDeg: p === null ? null : bearingBetween(at, p) }]
  })
  return dramaticSky({
    now,
    stations: list,
    sat: sat === null || sat.read === null ? null : { read: sat.read, azimuthDeg: sunAzDeg(sat.event, at) },
    winds: windsByHour === null ? null : windsNear(windsByHour, now),
    sunAltDeg: getPosition(now, at.lat, at.lon).altitude,
    sunAzDeg: sunAzDeg(now, at),
  })
}
