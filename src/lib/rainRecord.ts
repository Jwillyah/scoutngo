/*
 * THE RAIN RECORD, ON THIS PHONE (SIMPLE-8, 4.9). Every nowcast call the
 * home saw at a spot (its time, state, start and strength), kept in
 * localStorage for KEEP_MS, so the rain card can hold through a flip-flop
 * (src/core/rainHold.ts) and so a call can later be set against what fell.
 * Nothing leaves the phone; the spot is a key to 2 decimals, as the station
 * choice's (src/lib/useStationObs.ts).
 */
import { useEffect } from 'react'
import type { LatLon } from '../core/geo.ts'
import { heldRain, UPDATE_MS, type HeldRain, type RainCall } from '../core/rainHold.ts'

export const RAIN_RECORD_KEY = 'scoutngo.rainRecord.v1'
/** A day and a half: today's calls and last night's. */
export const KEEP_MS = 36 * 3_600_000
const MAX_PER_SPOT = 400

const spotKey = (spot: LatLon): string => `${spot.lat.toFixed(2)},${spot.lon.toFixed(2)}`

function readAll(): Record<string, RainCall[]> {
  try {
    const all = JSON.parse(localStorage.getItem(RAIN_RECORD_KEY) ?? '{}') as unknown
    return all !== null && typeof all === 'object' ? (all as Record<string, RainCall[]>) : {}
  } catch {
    return {}
  }
}

/** The spot's kept calls, oldest first. */
export function rainRecord(spot: LatLon): RainCall[] {
  const got = readAll()[spotKey(spot)]
  return Array.isArray(got) ? got.filter((c) => c !== null && typeof c === 'object' && typeof c.at === 'number' && typeof c.state === 'string') : []
}

/**
 * Keep one call: a new state or start, or the same UPDATE_MS after the last
 * kept (so a redraw every minute is not a new update). The list returned.
 */
export function keepRainCall(spot: LatLon, call: RainCall): RainCall[] {
  const all = readAll()
  const key = spotKey(spot)
  const mine = (Array.isArray(all[key]) ? all[key] : []).filter((c) => call.at - c.at < KEEP_MS)
  const last = mine[mine.length - 1]
  const same = last !== undefined && last.state === call.state && last.startsAt === call.startsAt && call.at - last.at < UPDATE_MS
  if (same || (last !== undefined && call.at < last.at)) return mine
  const next = [...mine, call].slice(-MAX_PER_SPOT)
  try {
    all[key] = next
    localStorage.setItem(RAIN_RECORD_KEY, JSON.stringify(all))
  } catch {
    /* Private browsing or a full quota: held in this session only. */
  }
  return next
}

/** The rain card's call at a spot now: the live call kept, then held by src/core/rainHold.ts. */
export function useRainHold(spot: LatLon, rain: { state: string; startsAt: Date | null; intensity: string | null } | null, now: Date): HeldRain {
  const state = rain?.state ?? null
  const startsAt = rain?.startsAt?.getTime() ?? null
  const minute = Math.floor(now.getTime() / 60_000)
  /* The effect only keeps the call on the phone; each draw reads the record (lint: no setState in an effect). */
  useEffect(() => {
    if (state !== null) keepRainCall(spot, { at: minute * 60_000, state, startsAt, intensity: rain?.intensity ?? null })
  }, [spot.lat, spot.lon, state, startsAt, minute]) // eslint-disable-line react-hooks/exhaustive-deps
  /* This draw's call counts before the effect has kept it (the first draw, a static one). */
  const live: RainCall[] = state === null ? [] : [{ at: minute * 60_000, state, startsAt, intensity: rain?.intensity ?? null }]
  return heldRain([...rainRecord(spot).filter((c) => c.at < minute * 60_000), ...live], now.getTime())
}
