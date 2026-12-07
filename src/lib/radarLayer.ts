/*
 * THE RADAR ON THE MAP, WITH ITS TIME (Batch K, Section 6; Batch SIMPLE-4,
 * Section 2.2). The frames are src/core/radarFrames.ts: LibreWXR's scans of
 * the past two hours and its nowcast, or Iowa State's composite every 10
 * minutes when LibreWXR's list does not load. The tracked cells carried
 * along their motion (src/core/stormCells.ts) ride over the nowcast as rings
 * labelled a projection, never as radar. The legend owns the slider; the map
 * listens (PlanMode), as it does for the guide.
 */
import { useEffect, useState } from 'react'
import { radarFrames, type RadarFrame } from '../core/radarFrames.ts'
import { RADAR_TILES, RADAR_Z, radarValid } from './stormData.ts'
import { fetchRainMaps, RAIN_MAX_ZOOM, RAIN_PROTOCOL, rainTemplate } from './worldRain.ts'

export const RADAR_EVENT = 'scoutngo:radar'

/** The radar frame to draw, or null to take the radar off the map. */
export function showRadar(at: Date | null): void {
  window.dispatchEvent(new CustomEvent(RADAR_EVENT, { detail: at }))
}

const stamp = (d: Date) => d.toISOString().replace(/[-:T]/g, '').slice(0, 12)
/** Iowa State's composite at one time, through the phone's painter (src/lib/worldRain.ts rainMaskProtocol). */
export const radarTemplate = (at: Date) => `${RADAR_TILES.replace(/^https:\/\//, `${RAIN_PROTOCOL}://`)}/ridge::USCOMP-N0Q-${stamp(at)}/{z}/{x}/{y}.png`
/**
 * The same composite as a plain https picture, for an <img> outside MapLibre
 * (src/components/RadarStrip.tsx). The painter's `rainw://` scheme is a
 * MapLibre protocol (maplibregl.addProtocol in MapView / DroneAirspace): the
 * browser itself does not know it, so an <img> with it never loaded and
 * printed "net::ERR_UNKNOWN_URL_SCHEME" once per tile (SIMPLE-6, F5 strike 1,
 * the abroad audit; the scheme came in with e8c4a06).
 */
export const radarImageTemplate = (at: Date) => `${RADAR_TILES}/ridge::USCOMP-N0Q-${stamp(at)}/{z}/{x}/{y}.png`
/** Neither service is drawn finer than this; nearer in, MapLibre stretches it, smoothly (raster-resampling linear). */
export const RADAR_MAX_ZOOM = Math.min(RADAR_Z + 3, RAIN_MAX_ZOOM)

/** A frame's tile template; `estimate` draws the satellite's rain estimate beyond radar (Batch SIMPLE-6, H8: off unless turned on). Iowa State's composite is radar only. */
export const frameTemplate = (f: RadarFrame, estimate = false): string => (f.src === null ? radarTemplate(f.at) : rainTemplate(f.src.host, f.src.path, estimate))

/** One tile of a frame's template, as the address the painter is asked. */
export const frameTileUrl = (template: string, t: { z: number; x: number; y: number }): string =>
  template.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y))

/** How often the frame list is asked again while the radar is on. */
export const FRAMES_REFRESH_MS = 5 * 60_000

/** The radar's frames while `on`: asked when it comes on and every FRAMES_REFRESH_MS; null until the first answer. */
export function useRadarFrames(on: boolean): RadarFrame[] | null {
  const [frames, setFrames] = useState<RadarFrame[] | null>(null)
  useEffect(() => {
    if (!on) return
    let live = true
    const ask = async () => {
      const list = await fetchRainMaps()
      const iem = list === null ? await radarValid() : null
      if (live) setFrames(radarFrames(list, iem))
    }
    void ask()
    const t = setInterval(() => void ask(), FRAMES_REFRESH_MS)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [on])
  return on ? frames : null
}
