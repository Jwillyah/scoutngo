/*
 * The airports' names (src/core/stationNames.ts), from the bundled ASOS list,
 * loaded once on demand. Every loader that hands on a station report awaits
 * this first (SIMPLE-8, 3.4 leftovers), so no screen gets a report before its
 * station has a name; the app also starts it early (src/main.tsx) for reports
 * kept from an earlier visit.
 */
import { learnAirportNames } from '../core/stationNames.ts'

let loading: Promise<void> | null = null

export function loadAirportNames(): Promise<void> {
  loading ??= import('../data/asosStations.ts').then(({ ASOS_STATIONS }) => learnAirportNames(ASOS_STATIONS)).catch(() => {
    /* No list: the ids stay, said as they are. Try again next time. */
    loading = null
  })
  return loading
}
