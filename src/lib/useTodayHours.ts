import { useMemo } from 'react'
import { venueToday } from '../core/eventDay.ts'
import type { StationObs } from '../core/nowcast.ts'
import type { SpotStats } from '../core/spotSkill.ts'
import { BEACH_CAP } from '../core/surf.ts'
import { buoyLean, dayHours, type RangeHour } from './surfPageData.ts'
import { surfObs } from './useSurfNow.ts'
import type { SurfSea } from './useSurfSea.ts'

/* POLISH-3 3: the Today chart's hours (src/components/SurfRangeChart.tsx), one worker for the Surf page and the hidden detail page. */
/**
 * The day's hours for the chart: the next 6 h lean to the live buoy (src/core/surfNowcast.ts, Batch Beach,
 * Section 2), with the same measured wind and sea near now as the head (Batch FIX, Section 3.3; surfNowFrom).
 */
export function useTodayHours(sea: SurfSea, stats: SpotStats, now: Date, timeZone: string, station: StationObs | null): RangeHour[] {
  const { marine, wind, facing, factor } = sea
  const today = venueToday(now, timeZone)
  const nowMs = now.getTime()
  const shelter = sea.shelter ?? null
  const lean = useMemo(() => (marine === null ? null : buoyLean(marine, wind, sea.buoy, facing, stats, factor ?? BEACH_CAP, nowMs, sea.buoys ?? [], shelter)), [marine, wind, sea.buoy, sea.buoys, facing, stats, factor, nowMs, shelter])
  const obs = useMemo(() => surfObs(sea, now, station), [sea, now, station])
  return useMemo(() => (marine === null ? [] : dayHours(marine, wind, today, timeZone, facing, stats, factor, lean, shelter, obs)), [marine, wind, today, timeZone, facing, stats, factor, lean, shelter, obs])
}
