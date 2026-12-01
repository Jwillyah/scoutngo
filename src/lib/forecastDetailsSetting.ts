import { useEffect, useState } from 'react'

/*
 * SETTINGS › SHOW FORECAST DETAILS (Batch SIMPLE-4, Section 5.8). Off by
 * default: the Sky page's Sunrise and Sunset tabs say the call, the times and
 * one short "More details" section, and the Sky color page shows its verdict,
 * best time and colour strip only. On: the old extras come back unchanged
 * (the Canvas · Gap · Not blocked tiles, Compare the 5 forecasts with the week
 * of skies, the side view, the run counts, the NWS quote), and the short
 * section carries a row to them. Hidden, not deleted. Kept on this phone only.
 */
export const FORECAST_DETAILS_KEY = 'scoutngo.forecastDetails.v1'
const EVENT = 'scoutngo:forecastDetails'

export function readForecastDetails(): boolean {
  try {
    return localStorage.getItem(FORECAST_DETAILS_KEY) === '1'
  } catch {
    return false
  }
}

export function useForecastDetails(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(readForecastDetails)
  useEffect(() => {
    const f = () => setOn(readForecastDetails())
    window.addEventListener(EVENT, f)
    return () => window.removeEventListener(EVENT, f)
  }, [])
  return [
    on,
    (next) => {
      try {
        localStorage.setItem(FORECAST_DETAILS_KEY, next ? '1' : '0')
      } catch {
        /* Not kept. */
      }
      window.dispatchEvent(new Event(EVENT))
    },
  ]
}
