import type { LatLon } from '../core/geo.ts'
import { briefWindUrl, marineUrl } from './tideSheetData.ts'
import { setWeatherBoot } from './weatherStore.ts'

/*
 * THE HOME'S ONE REQUEST, TAKEN (Batch SIMPLE-6, H7.3). index.html's first
 * script asks /api/home (api/home.ts) for the kept spot's 0.05° square
 * before the app's code has come down, and leaves the question on
 * window.__homeBoot: the spot (on the phone only), the hour, and the answer
 * on its way. Here the app takes it and puts each part in the weather store
 * under the request the home would send for that spot (the same builders
 * api/home.ts used), so the home finds them kept. With no spot, a failed
 * function or a strange answer, nothing is put.
 */
export interface HomeBoot {
  lat: number
  lon: number
  p: Promise<unknown>
}
declare global {
  interface Window {
    __homeBoot?: HomeBoot
  }
}

const PARTS: Record<string, (at: LatLon) => string> = { wind: briefWindUrl, marine: marineUrl }

/** The boot's answer as store entries for the spot. Pure; [] for anything that is not /api/home's answer. */
export function bootAnswers(answer: unknown, at: LatLon, now: number = Date.now()): { url: string; payload: unknown; fetchedAt: number }[] {
  if (typeof answer !== 'object' || answer === null) return []
  const a = answer as { v?: unknown; at?: unknown; answers?: unknown }
  if (a.v !== 1 || typeof a.at !== 'number' || !Number.isFinite(a.at) || a.at > now + 60_000) return []
  if (typeof a.answers !== 'object' || a.answers === null) return []
  const parts = a.answers as Record<string, unknown>
  return Object.entries(PARTS).flatMap(([name, url]) => {
    const payload = parts[name]
    return payload === null || typeof payload !== 'object' ? [] : [{ url: url(at), payload, fetchedAt: a.at as number }]
  })
}

/** Called once at start-up (src/main.tsx). */
export function takeHomeBoot(w: Pick<Window, '__homeBoot'> = window): void {
  const b = w.__homeBoot
  w.__homeBoot = undefined
  if (b === undefined || !Number.isFinite(b.lat) || !Number.isFinite(b.lon)) return
  setWeatherBoot(b.p.then((j) => bootAnswers(j, { lat: b.lat, lon: b.lon })))
}
