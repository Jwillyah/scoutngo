/*
 * "Moon visible at rise?", asked (Batch SIMPLE-4, Section 4.5). The cloud
 * along the moon's bearing at the moonrise hour: the Sky fire question
 * (src/lib/skyFireData.ts fetchFirePaths, through the one weather store),
 * asked on the moon's azimuth instead of the sun's. What leaves the phone is
 * what Sky fire sends: points along the line rounded to 2 decimals, and a
 * date. The reading is src/core/moonVisible.ts.
 */
import { useEffect, useState } from 'react'
import type { LatLon } from '../core/geo.ts'
import { moonSeenAtRise, type MoonSeen } from '../core/moonVisible.ts'
import { fetchFirePaths, nearestHour, pathsAt } from './skyFireData.ts'

/** Moonrises further ahead than this are not asked: the forecast's cloud does not reach them. */
export const MOON_ASK_DAYS = 7

export async function moonSeenFor(venue: LatLon, rise: Date, azimuthDeg: number, fetchImpl: typeof fetch = fetch): Promise<MoonSeen | null> {
  const hour = nearestHour(rise)
  const data = await fetchFirePaths(venue, azimuthDeg, hour.slice(0, 10), fetchImpl).catch(() => null)
  return data === null ? null : moonSeenAtRise(pathsAt(data, hour))
}

/** The reading for one moonrise: undefined while it is asked, null when the forecast did not say. */
export function useMoonSeen(venue: LatLon | null, rise: Date | null, azimuthDeg: number | null, now: Date): MoonSeen | null | undefined {
  const lat = venue?.lat ?? null
  const lon = venue?.lon ?? null
  const t = rise?.getTime() ?? null
  const far = t === null || t - now.getTime() > MOON_ASK_DAYS * 86_400_000
  const key = lat === null || lon === null || t === null || azimuthDeg === null || far ? null : `${lat},${lon},${t},${Math.round(azimuthDeg)}`
  const [got, setGot] = useState<{ key: string; seen: MoonSeen | null } | null>(null)
  useEffect(() => {
    if (key === null || lat === null || lon === null || t === null || azimuthDeg === null) return
    let live = true
    void moonSeenFor({ lat, lon }, new Date(t), azimuthDeg).then((seen) => live && setGot({ key, seen }))
    return () => {
      live = false
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (key === null) return null
  return got !== null && got.key === key ? got.seen : undefined
}
