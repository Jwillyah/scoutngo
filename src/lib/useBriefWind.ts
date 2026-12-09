import { useEffect, useState } from 'react'
import type { LatLon } from '../core/geo.ts'
import { fetchBriefWind, type Hourly } from './tideSheetData.ts'
import { useWeatherEpoch } from './useWeatherStatus.ts'

/*
 * THE BRIEFING'S WIND ON A WIND PAGE (SIMPLE-8, 4.13). Wind › Charts and the
 * Wind page each asked fetchBriefWind in their own effect, the same request
 * through the forecast cache as the home's (no second request). One hook now,
 * so both pages read the one series src/lib/windNow.ts windHours turns into
 * hours. Undefined while the first answer for this spot is awaited, null
 * when it failed; a failed re-ask keeps the answer already in hand.
 */
export function useBriefWind(venue: LatLon): Hourly | null | undefined {
  const key = `${venue.lat},${venue.lon}`
  const [wx, setWx] = useState<{ key: string; value: Hourly | null } | null>(null)
  const epoch = useWeatherEpoch()
  useEffect(() => {
    let live = true
    void fetchBriefWind({ lat: venue.lat, lon: venue.lon })
      .catch(() => null)
      .then((h) => {
        if (live) setWx((prev) => (h === null && prev !== null && prev.key === key ? prev : { key, value: h }))
      })
    return () => {
      live = false
    }
  }, [key, venue.lat, venue.lon, epoch])
  return wx !== null && wx.key === key ? wx.value : undefined
}
