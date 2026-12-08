import { getPosition } from 'suncalc'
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
/*
 * Batch SIMPLE-7, H7: the ASOS list (39 KB gzipped) is not in the home's boot
 * code. It is read here once loaded (loadStationPlaces, awaited by the
 * briefing before it keeps any station report: src/lib/useBriefing.ts), and
 * until it is, a report's station has no known place, so dramaNow says
 * nothing rather than reading the stations without where they are.
 */
let where: Map<string, LatLon> | null = null
let loading: Promise<void> | null = null
export function loadStationPlaces(): Promise<void> {
  loading ??= import('../data/asosStations.ts').then(({ ASOS_STATIONS }) => {
    where = new Map(ASOS_STATIONS.map(([sid, , lat, lon]) => [sid, { lat, lon }] as const))
  })
  return loading
}
function stationAt(places: ReadonlyMap<string, LatLon>, id: string): LatLon | null {
  return places.get(id) ?? null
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
  const places = where
  /* Reports to read and the list not loaded yet: not known, so nothing is said (never read without the stations' places). */
  if (places === null && (stations ?? []).length > 0) return null
  const list: DramaStation[] = (stations ?? []).flatMap((s) => {
    const p = places === null ? null : stationAt(places, s.sky.station)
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
