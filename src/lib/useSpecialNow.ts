import { useEffect, useState } from 'react'
import type { LatLon } from '../core/geo.ts'
import { rareKept } from '../core/skyPage.ts'
import { onNow, strong, type Special } from '../core/specialLight.ts'
import { getSunPosition } from '../core/sun.ts'
import { fetchSpecialWeek, specialsFrom } from './specialLightData.ts'
import { useWeatherEpoch } from './useWeatherStatus.ts'

/*
 * SPECIAL LIGHT ON NOW, for the one status line over the map: fog, a
 * rainbow or god rays whose window holds `at`. Asked once per venue (the
 * same request Sky › Special makes), never while offline. Only when at least
 * half the models agree (strong): "1 of 5 models" is a long shot for the
 * list, not a reason to interrupt the map (1 Nov).
 */
export function useSpecialNow(venue: LatLon | null, at: Date | null): Special | null {
  const key = venue === null ? null : `${venue.lat},${venue.lon}`
  const [answer, setAnswer] = useState<{ key: string; list: Special[] } | null>(null)
  const epoch = useWeatherEpoch()
  useEffect(() => {
    if (venue === null || key === null) return
    let live = true
    void fetchSpecialWeek(venue).then((w) => {
      if (live && w !== null) setAnswer({ key, list: specialsFrom(w.week, venue, w.seaCAt) })
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, epoch])
  if (answer === null || answer.key !== key || at === null) return null
  /* The Sky page's list's own filter (src/core/skyPage.ts rareKept): what the map's card says, the list says too. */
  /* SIMPLE-8, 1.6: the sun's height at `at`, computed here; god rays are not "now" once it is 2° down (src/core/specialLight.ts onNow). */
  const sunAlt = venue === null ? Number.NaN : getSunPosition(at, venue.lat, venue.lon).altitude
  return answer.list.find((s) => strong(s) && rareKept(s, venue) && onNow(s, at, sunAlt)) ?? null
}
