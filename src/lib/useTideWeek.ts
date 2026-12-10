import { useEffect, useState } from 'react'
import type { TideExtreme, TideSample } from '../core/tide.ts'
import { uniqueTurns } from '../core/tideDay.ts'
import { fetchPredictions, TIDE_AHEAD_DAYS, type TidePredictions } from './noaa.ts'

/*
 * THE NEXT 7 DAYS' TIDE (SIMPLE-8, 4.10). No new request: fetchPredictions
 * already asks NOAA for the day before to TIDE_AHEAD_DAYS ahead in ONE
 * request (Batch CORE, Section 3.1: the highs and lows, and the six-minute
 * curve beside them) and keeps each following day's window, in memory and on
 * the phone (src/lib/savedForecast.ts). Each day here is that kept window:
 * with signal, no second request goes out; without, each day's saved table,
 * said as saved.
 *
 * The days' tables overlap (each is the day before to the day after); they
 * are joined into one list of turns and one curve, each instant once.
 */
export const WEEK_DAYS = 7

export interface TideWeek {
  extremes: TideExtreme[]
  curve: TideSample[]
  /** How many of the WEEK_DAYS answered. */
  days: number
  /** Any day's table came from the phone, not NOAA just now. */
  saved: boolean
}

/** One list of turns and one curve from the days' overlapping tables. */
export function joinDays(days: readonly (TidePredictions | null)[]): TideWeek {
  const ok = days.filter((d): d is TidePredictions => d !== null)
  const curve = [...new Map(ok.flatMap((d) => d.curve).map((c) => [c.at.getTime(), c])).values()].sort((a, b) => a.at.getTime() - b.at.getTime())
  return { extremes: uniqueTurns(ok.flatMap((d) => d.extremes)), curve, days: ok.length, saved: ok.some((d) => d.provenance.kind === 'saved') }
}

const DAY = 86_400_000

/** The week's tide for a station, from `from` (the instant useTide asked with, so day k is the window it kept); null while asking. */
export function useTideWeek(stationId: string | null, from: Date | null): TideWeek | null {
  const [week, setWeek] = useState<{ key: string; value: TideWeek } | null>(null)
  const dayKey = from === null ? null : from.toISOString().slice(0, 10)
  const key = stationId === null || dayKey === null ? null : `${stationId}|${dayKey}`
  useEffect(() => {
    if (key === null || stationId === null || from === null) return
    let live = true
    /* Day 0 first: it is the request; the others are the windows it kept (WEEK_DAYS is within TIDE_AHEAD_DAYS). */
    const ask = async () => {
      const first = await fetchPredictions(stationId, from)
      const rest = await Promise.all(Array.from({ length: Math.min(WEEK_DAYS, TIDE_AHEAD_DAYS) - 1 }, (_, k) => fetchPredictions(stationId, new Date(from.getTime() + (k + 1) * DAY))))
      const all = [first, ...rest].map((r) => (r.status === 'ok' ? r.predictions : null))
      if (live) setWeek({ key, value: joinDays(all) })
    }
    void ask()
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return week !== null && week.key === key ? week.value : null
}
