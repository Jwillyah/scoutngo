import { useEffect, useState } from 'react'
import { loadZoneTable, onZoneTable, zoneTableReady } from '../core/timezone.ts'
import { afterHomeNumber } from './homeSpeed.ts'

/* Asked once a home tile shows its first value, at most this long after the first paint; a page that reads a zone asks for it itself when it opens (src/App.tsx withZones). */
export const ZONE_TABLE_CAP_MS = 4_000

/*
 * THE ZONE TABLE, ASKED FOR ONCE THE HOME SHOWS A NUMBER (Batch SIMPLE-8, H7).
 *
 * tz-lookup left the code a cold phone downloads before the home's first
 * number (src/core/timezone.ts, "THE TABLE LOADS AFTER THE HOME"). This asks
 * for it once the home has drawn its first number (src/lib/homeSpeed.ts afterHomeNumber: measured on 8 Dec, asked at the
 * first paint it was 27.7 KB on the line beside what that number waits for,
 * measurements/2026-12-08-home-speed.md), and re-renders when it lands, so
 * every venue clock goes from a dash to its time. Returns whether the table
 * is in.
 */
export function useZoneTable(): boolean {
  const [ready, setReady] = useState(zoneTableReady)
  useEffect(() => {
    const off = onZoneTable(() => setReady(true))
    const load = () =>
      void loadZoneTable().catch(() => {
        /* The file did not come (offline, no worker yet): asked again on the next open; the clocks keep their dashes. */
      })
    const cancel = afterHomeNumber(load, ZONE_TABLE_CAP_MS)
    return () => {
      off()
      cancel()
    }
  }, [])
  return ready
}
