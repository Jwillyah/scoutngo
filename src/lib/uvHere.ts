/*
 * THE NWS UV FORECAST FOR THE SPOT (SIMPLE-8b, 1.8): the spot's ZIP code, then
 * the forecast for that ZIP. src/core/uvNws.ts says what it means.
 *
 * THE ZIP: the reverse geocode the app already asks to name a pin
 * (src/lib/search.ts reverseUrl: the spot to 2 decimals, about a kilometre,
 * through this app's /api/geocode, on Nominatim's one-a-second clock), its
 * postcode, only in the US. THE FORECAST: the ZIP alone, as a POST body to
 * this app's /api/uv (api/uv.ts), which asks the EPA. No coordinate goes to
 * /api/uv, and nothing about the user goes anywhere.
 *
 * Both are kept in this page's memory only: the ZIP for the session, the
 * forecast for an hour. Nothing is stored on the phone.
 */
import { useEffect, useState } from 'react'
import { getPosition } from 'suncalc'
import type { LatLon } from '../core/geo.ts'
import { usZipFromReverse, uvToday, type EpaUv, type UvToday } from '../core/uvNws.ts'
import { inUs } from '../core/usOnly.ts'
import type { Hourly } from './tideSheetData.ts'
import { geoFetch } from './geoProxy.ts'
import { markNominatim, msUntilNominatim, reverseUrl } from './search.ts'

export const UV_ENDPOINT = '/api/uv'
/** The forecast for a ZIP is asked again after this. */
export const UV_KEEP_MS = 3_600_000
const TIMEOUT_MS = 9000

const zips = new Map<string, Promise<string | null>>()
const forecasts = new Map<string, { at: number; got: Promise<EpaUv | null> }>()

/** For the tests: forget every ZIP and forecast. */
export function forgetUvHere(): void {
  zips.clear()
  forecasts.clear()
}

const keyOf = (at: LatLon) => `${at.lat.toFixed(2)},${at.lon.toFixed(2)}`

/** The spot's US ZIP code from the reverse geocode; null outside the US, with no postcode, or on any failure. */
export function zipFor(at: LatLon): Promise<string | null> {
  /* Outside the US there is no ZIP and no NWS UV: nothing is asked (src/core/usOnly.ts, decided from the coordinate on the phone). */
  if (!inUs(at.lat, at.lon)) return Promise.resolve(null)
  const key = keyOf(at)
  const known = zips.get(key)
  if (known !== undefined) return known
  const got = (async () => {
    try {
      const wait = msUntilNominatim()
      if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      markNominatim()
      const r = await geoFetch(reverseUrl(at), { signal: AbortSignal.timeout(TIMEOUT_MS) })
      return r.ok ? usZipFromReverse(await r.json()) : null
    } catch {
      return null
    }
  })()
  zips.set(key, got)
  /* A failure is not kept: the next open asks again. */
  void got.then((z) => {
    if (z === null) zips.delete(key)
  })
  return got
}

/** The NWS UV forecast for a ZIP, through /api/uv; null when it did not answer. */
export function uvForZip(zip: string, now: number = Date.now()): Promise<EpaUv | null> {
  const kept = forecasts.get(zip)
  if (kept !== undefined && now - kept.at < UV_KEEP_MS) return kept.got
  const got = (async () => {
    try {
      const r = await fetch(UV_ENDPOINT, { method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ zip }) })
      if (!r.ok) return null
      const b = (await r.json()) as { status?: unknown } & Partial<EpaUv>
      return b.status === 'ok' && Array.isArray(b.hours) ? { zip, hours: b.hours, day: b.day ?? null } : null
    } catch {
      return null
    }
  })()
  forecasts.set(zip, { at: now, got })
  void got.then((u) => {
    if (u === null) forecasts.delete(zip)
  })
  return got
}

/** The NWS UV forecast for the spot, once it has come; null before, outside the US, or when it did not. */
export function useUvNws(venue: LatLon): EpaUv | null {
  /* Kept with the spot it is for: another spot's answer is never shown while this one's is asked. */
  const [got, setGot] = useState<{ key: string; uv: EpaUv | null } | null>(null)
  const key = keyOf(venue)
  useEffect(() => {
    let live = true
    void zipFor(venue)
      .then((zip) => (zip === null ? null : uvForZip(zip)))
      .then((uv) => live && setGot({ key, uv }), () => undefined)
    return () => {
      live = false
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return got !== null && got.key === key ? got.uv : null
}

/**
 * Today's UV for every screen that says it (the Weather page, its old tiles,
 * the weather-only home): the NWS's for the ZIP when it came, else
 * Open-Meteo's cloud-adjusted uv_index by the hour (`extra`, the Weather
 * page's own numbers), said as an estimate.
 */
export function uvTodayHere(nws: EpaUv | null, extra: Hourly | null, venue: LatLon, now: Date, timeZone: string): UvToday | null {
  const estimate = extra === null ? [] : extra.times.map((t, i) => ({ at: new Date(t), uv: extra.values.uv_index?.[i] ?? null }))
  const sunDown = getPosition(now, venue.lat, venue.lon).altitude < 0
  return uvToday({ nws, estimate, now, timeZone, sunDown })
}
