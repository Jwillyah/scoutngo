import { useEffect, useMemo } from 'react'
import type { LatLon } from '../core/geo.ts'
import { skyCalls, type SkyCalls } from '../core/skyCall.ts'
import { holdSkyCalls, type HeldCall } from '../core/skyCallHold.ts'
import { skyStep } from '../core/skyStep.ts'
import { markStep, stepsKey } from './skyCallSteps.ts'
import { formatClock } from '../core/timezone.ts'
import { hourlyAt } from './tideSheetData.ts'
import type { Briefing } from './useBriefing.ts'
import { useOnline } from './useOnline.ts'
import { useStationNow } from './useStationNow.ts'
import { useFogRain } from './useFogRain.ts'

/*
 * THE ONE SKY CALL, FOR A SCREEN (Batch SIMPLE-3, Section 0.2). The home tile,
 * its moment card, the Go alert, Sky Tonight and the Sky color page all read
 * this: the shared briefing's days (src/lib/useBriefing.ts, one set of inputs
 * per spot), the nearest station's report (src/lib/useStationNow.ts, one per
 * place) and the models' deck motion, at the minute, through
 * src/core/skyCall.ts skyCalls. Same spot, same minute: the same object.
 *
 * THE FOG IS IN IT (Batch SIMPLE-3, Section 1.3): the spot's fog at each
 * event (src/lib/useFogRain.ts, the one fog source) goes into skyCalls, so a
 * beach call dropped for sea fog is dropped on every screen that reads this,
 * the home tile and the Go alert as much as the Sky page.
 */
/** Every screen's held words, per spot and event (src/core/skyCallHold.ts). */
const HELD = new Map<string, HeldCall>()

/** The spot's name in the held calls and the kept steps: "36.851,-75.980". */
export const skyPlace = (venue: LatLon): string => `${venue.lat.toFixed(3)},${venue.lon.toFixed(3)}`

export function useSkyCalls(brief: Briefing, venue: LatLon | null, now: Date, timeZone: string): SkyCalls {
  const minute = Math.floor(now.getTime() / 60_000)
  const online = useOnline()
  const station = useStationNow(venue, now, online)
  const stationAt = station === null || station.at === '' ? null : new Date(station.at).getTime()
  const fogAt = useFogRain(venue, now, timeZone, { facing: brief.facing }).fogAt
  const held = useMemo((): SkyCalls => {
    if (venue === null) return { now: null, sunrise: null, sunset: null }
    const at = new Date(minute * 60_000)
    const wx = brief.wx
    const cover = (layer: 'low' | 'mid', t: Date) => (wx === null ? null : hourlyAt(wx, layer === 'low' ? 'cloud_cover_low' : 'cloud_cover_mid', t))
    const aloft = wx === null ? null : hourlyAt(wx, 'wind_speed_500hPa', at)
    const aloftFrom = wx === null ? null : hourlyAt(wx, 'wind_direction_500hPa', at)
    const motion = aloft === null || aloftFrom === null ? null : { fromDeg: aloftFrom, mps: aloft }
    const calls = skyCalls(brief.days, at, venue, station === null || stationAt === null ? null : { sky: station.sky, at: new Date(stationAt) }, cover, motion, (d) => formatClock(d, timeZone), fogAt)
    /* Batch SIMPLE-4, 3.2: the word holds until a new one has stood SKY_CALL_HOLD_MS (src/core/skyCallHold.ts); one store, so every screen holds the same word. */
    return holdSkyCalls(calls, HELD, skyPlace(venue), at.getTime())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brief, venue?.lat, venue?.lon, minute, station, stationAt, timeZone, fogAt])
  /* Batch SIMPLE-6, H12: the step shown, kept on this phone for Sky › Sunset's strip (src/lib/skyCallSteps.ts); only what was shown. */
  const calls = held
  useEffect(() => {
    if (venue === null) return
    const at = new Date(minute * 60_000)
    for (const c of [calls.sunrise, calls.sunset]) {
      const step = c === null ? null : skyStep(c.read)
      if (c !== null && step !== null) markStep(stepsKey(skyPlace(venue), c.kind, c.event), c.event, step, at)
    }
  }, [calls, venue, minute])
  return calls
}
