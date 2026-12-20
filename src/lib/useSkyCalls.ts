import { useEffect, useMemo } from 'react'
import type { LatLon } from '../core/geo.ts'
import { skyCalls, type SkyCalls } from '../core/skyCall.ts'
import { holdSkyCalls, type HeldCall } from '../core/skyCallHold.ts'
import { skyStep } from '../core/skyStep.ts'
import { sunBehindCloud } from '../core/overcastCap.ts'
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

/** How near an event a moment is for that event's call to speak for its light: the golden hour either side of it. */
export const LIGHT_NEAR_MS = 90 * 60_000

/** The held call's read for the event nearest `at`, within LIGHT_NEAR_MS: the one every screen shows. Null when none is held. */
export function heldReadNear(venue: LatLon, at: Date, store: ReadonlyMap<string, HeldCall> = HELD): HeldCall['shown']['read'] | null {
  const place = skyPlace(venue)
  let best: { gap: number; read: HeldCall['shown']['read'] } | null = null
  for (const [k, h] of store) {
    const [p, , ev] = k.split('|')
    const gap = Math.abs(Number(ev) - at.getTime())
    if (p === place && gap <= LIGHT_NEAR_MS && (best === null || gap < best.gap)) best = { gap, read: h.shown.read }
  }
  return best?.read ?? null
}

/*
 * SIMPLE-8d-1b, 3.2: ONE "SUN BEHIND CLOUD". The home's Shoot line and the
 * planner's LIGHT cell both ask this: the held call (capped for overcast,
 * src/core/overcastCap.ts) for the event at that moment, and the spot's low
 * and mid cloud at that hour. Before, the planner asked lightCell with no
 * sky call and promised "Golden light · N min left" under the capped Flat.
 */
export function sunHiddenAt(venue: LatLon, at: Date, low: number | null, mid: number | null, store: ReadonlyMap<string, HeldCall> = HELD): boolean {
  return sunBehindCloud(heldReadNear(venue, at, store), low, mid)
}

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
