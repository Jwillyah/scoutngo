/*
 * THE AIRSPACE READ AT THE SPOT, FOR THE HOME'S DRONE TILE (Batch SIMPLE-5,
 * Section 3). The same read the Drone page makes (src/lib/airspaceAtPoint.ts
 * and src/core/droneAirRead.ts airspaceRead, at 400 ft), so the tile and the
 * page cannot say different things. The baked data is imported on demand: it
 * is the app's own file, carries no coordinate, and is cached once fetched.
 *
 *   null            not read yet (or the chunk did not load: the tile then
 *                   says nothing about airspace rather than guessing)
 *   'outside-us'    the FAA's data covers the US only (src/core/usOnly.ts)
 *   AirspaceRead    the read
 */
import { useEffect, useState } from 'react'
import type { AirspaceRead } from '../core/droneAirRead.ts'
import type { LatLon } from '../core/geo.ts'
import { isUsOnlySourceAvailableAt } from '../core/usOnly.ts'
import { afterHomeDrawn } from './homeSpeed.ts'

const reads = new Map<string, AirspaceRead>()
const keyOf = (at: LatLon) => `${at.lat.toFixed(5)},${at.lon.toFixed(5)}`

/*
 * Batch SIMPLE-6, H7: `afterHome` (the home's drone tile) asks for the files
 * only once every home tile is drawn and the phone is idle (src/lib/homeSpeed.ts
 * afterHomeDrawn): they are about 2.6 MB gzipped (the facility grid, the
 * classes, the special-use areas, the parks and refuges), and on slow 4G they
 * shared the line with the forecast the home's first number waits on. Until
 * then the tile says nothing about airspace, as it did while they loaded.
 */
const AIR_HOME_CAP_MS = 20_000
export function useAirspaceRead(at: LatLon | null, opts: { afterHome?: boolean } = {}): AirspaceRead | 'outside-us' | null {
  const key = at === null ? null : keyOf(at)
  const us = at !== null && isUsOnlySourceAvailableAt('faa-airspace', at.lat, at.lon)
  const [got, setGot] = useState<{ key: string; read: AirspaceRead } | null>(null)
  useEffect(() => {
    if (at === null || key === null || !us || reads.has(key)) return
    let live = true
    const read = () =>
      void Promise.all([import('./airspaceAtPoint.ts'), import('./uasfm.ts'), import('../core/droneAirRead.ts')])
        .then(async ([pt, grid, core]) => {
          const here = await pt.airspaceAtPoint(at, 400)
          const read = core.airspaceRead(here, grid.facilityCellAt(at.lat, at.lon))
          reads.set(key, read)
          if (reads.size > 24) reads.delete(reads.keys().next().value as string)
          if (live) setGot({ key, read })
        })
        .catch(() => undefined)
    const cancel = opts.afterHome === true ? afterHomeDrawn(read, AIR_HOME_CAP_MS) : (read(), () => undefined)
    return () => {
      live = false
      cancel()
    }
  }, [key, us]) // eslint-disable-line react-hooks/exhaustive-deps
  if (at === null || key === null) return null
  if (!us) return 'outside-us'
  return reads.get(key) ?? (got !== null && got.key === key ? got.read : null)
}
