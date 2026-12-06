import { useCallback, useEffect, useMemo, useState } from 'react'
import { boardFrom, BUOY_ANSWER_MS, onSameWater, type BuoyAnswer, type BuoyBoard } from '../core/buoyBoard.ts'
import type { LatLon } from '../core/geo.ts'
import { askBuoyOnce, BUOY_WITHIN_KM, BUOYS_SHOWN, nearestBuoys, SAME_WATER_DEG, type OkBuoyReading } from './buoy.ts'
import { coastFacing } from './coast.ts'
import { onConnectivity } from './netState.ts'
import { retrying } from './retrying.ts'
import { fetchMarine, type Hourly } from './tideSheetData.ts'

/*
 * WHAT THE BUOYS PANEL ASKS, only while it is open (the Buoys page, and the
 * Surf page's Buoys tab): the nearest NDBC buoys' latest readings (/api/buoy,
 * a buoy number only), the beach's facing (which water the buoys shown must be
 * on, src/core/buoyBoard.ts), and the spot's own Open-Meteo Marine forecast
 * (the same request and cache as the Tide sheet and the Surf page) for the
 * "running smaller / bigger" line.
 *
 * SIMPLE-5 addendum 5, F2 (6 Dec, Sandbridge: "No buoy reading" over "Asking
 * the nearest buoys…", nothing ever loaded). The buoys were asked only after
 * the coast's facing answered, which reads map tiles and had no time limit,
 * and the Surf tab's heading read a different store. Now the buoys are asked
 * at once, the BUOY_CANDIDATES nearest whatever the water, each once; the
 * facing, when it comes, only picks which of them are shown. The panel's one
 * state is `board` (src/core/buoyBoard.ts boardFrom): after BUOY_ANSWER_MS
 * with no waves it is "Buoys didn't answer", and `retry` asks again.
 */
export const BUOY_CANDIDATES = 6

export interface BuoyPageData {
  /** The panel's one state: loading, data, none (and why) or timeout. */
  board: BuoyBoard<OkBuoyReading>
  /** Ask the buoys again (the "Retry" on "Buoys didn't answer"). */
  retry: () => void
  /** The spot's marine forecast; 'inland' where there is no sea; null while asking or when it failed. */
  marine: Hourly | 'inland' | null
  marineFailed: boolean
  /** The beach's facing, the same one the Surf page reads (src/lib/coast.ts); null while asking, inland or when it failed. */
  facing: number | null
}

/** What came back for one round of asking at one spot. */
export interface Asked {
  key: string
  round: number
  /** One per buoy asked, in nearestBuoys' order; undefined while out. */
  answers: (BuoyAnswer<OkBuoyReading> | undefined)[]
  timedOut: boolean
}

/**
 * The board for this spot and this round: nothing back yet (or another
 * spot's, or an earlier round's) is loading; no buoy to ask is none; the
 * facing picks the buoys shown.
 */
export function boardOf(asked: Asked | null, key: string, round: number, count: number, venue: LatLon, facing: number | null): BuoyBoard<OkBuoyReading> {
  if (count === 0) return { kind: 'none', reason: `No NDBC buoy within ${BUOY_WITHIN_KM} km of this spot.` }
  const mine = asked !== null && asked.key === key && asked.round === round ? asked : { key, round, answers: Array.from({ length: count }, () => undefined), timedOut: false }
  return boardFrom(mine.answers, mine.timedOut, (ok) => ok.filter((r) => onSameWater(venue, r.buoy.at, facing, SAME_WATER_DEG)).slice(0, BUOYS_SHOWN))
}

export function useBuoyPage(venue: LatLon, enabled = true): BuoyPageData {
  const { lat, lon } = venue
  /* Each answer is kept with the spot it is for, so a moved spot shows nothing old (failure-modes.md, A). */
  const key = `${lat},${lon}`
  const [asked, setAsked] = useState<Asked | null>(null)
  const [round, setRound] = useState(0)
  const [marineFor, setMarine] = useState<{ key: string; value: Hourly | 'inland' | null } | null>(null)
  const [facingFor, setFacing] = useState<{ key: string; value: number | null } | null>(null)

  /* The buoys: asked at once, each once; BUOY_ANSWER_MS later the panel stops waiting. */
  useEffect(() => {
    if (!enabled) return
    const at = { lat, lon }
    const k = `${lat},${lon}`
    const picks = nearestBuoys(at, BUOY_CANDIDATES, null)
    let live = true
    /* This round's record, begun by whichever comes back first (an answer or the clock). */
    const base = (a: Asked | null): Asked => (a !== null && a.key === k && a.round === round ? a : { key: k, round, answers: picks.map(() => undefined), timedOut: false })
    picks.forEach((p, i) => {
      void askBuoyOnce(p).then((answer) => {
        if (!live) return
        setAsked((a) => {
          const b = base(a)
          return { ...b, answers: b.answers.map((x, j) => (j === i ? answer : x)) }
        })
      })
    })
    const timer = setTimeout(() => {
      if (live) setAsked((a) => ({ ...base(a), timedOut: true }))
    }, BUOY_ANSWER_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [lat, lon, enabled, round])

  /* The facing and the sea forecast, on their own: neither holds the buoys. */
  useEffect(() => {
    if (!enabled) return
    let live = true
    const at = { lat, lon }
    const k = `${lat},${lon}`
    const stops: (() => void)[] = []
    stops.push(
      retrying(async () => {
        const f = await coastFacing(at)
        if (!live) return true
        /* Failed facing: the nearest buoys, whichever water (as the Tide sheet does). */
        setFacing({ key: k, value: f === 'unavailable' || f === 'inland' ? null : Math.round(f.facing) })
        if (f === 'inland') setMarine({ key: k, value: 'inland' })
        else
          stops.push(
            retrying(async () => {
              const m = await fetchMarine(at)
              if (!live) return true
              setMarine({ key: k, value: m === null ? null : m.value })
              return m !== null
            }),
          )
        return true
      }),
    )
    return () => {
      live = false
      for (const s of stops) s()
    }
  }, [lat, lon, enabled])

  const facing = facingFor?.key === key ? facingFor.value : null
  const count = useMemo(() => nearestBuoys({ lat, lon }, BUOY_CANDIDATES, null).length, [lat, lon])
  const board = useMemo(() => boardOf(asked, key, round, count, { lat, lon }, facing), [asked, key, round, count, lat, lon, facing])
  const retry = useCallback(() => setRound((r) => r + 1), [])

  /* Didn't answer, and the network comes back: ask again by itself. */
  const timedOut = board.kind === 'timeout'
  useEffect(() => (timedOut && enabled ? onConnectivity((online) => (online ? retry() : undefined)) : undefined), [timedOut, enabled, retry])

  const marine = marineFor?.key === key ? marineFor : null
  return { board, retry, marine: marine === null ? null : marine.value, marineFailed: marine !== null && marine.value === null, facing }
}
