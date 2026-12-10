import { useEffect, useRef } from 'react'
import type { LatLon } from '../core/geo.ts'
import { latLonPixel } from '../core/stormCells.ts'
import { rainNearLine } from '../core/weatherWords.ts'
import { formatClock } from '../core/timezone.ts'
import type { Radar } from '../lib/stormData.ts'
import { radarImageTemplate, radarTemplate } from '../lib/radarLayer.ts'
import { rainMaskProtocol } from '../lib/worldRain.ts'

/*
 * THE LIVE RADAR STRIP (Batch K addendum, A6): the real map round the venue
 * with the radar composite on it, a wide window about 700 km across at zoom
 * 6, the venue marked; "live · 1:30 PM", the nearest rain and its motion,
 * and a door to the main map with the Radar layer on. The tiles are the
 * same map cells the map asks for: nothing about you.
 *
 * SIMPLE-8, 3.1 (8 Dec 10:12 PM: "satellite with pixel noise"): the dark
 * basemap (Esri's dark grey canvas, the drone map's own) under the newest
 * scan, painted by the map's own painter (src/lib/worldRain.ts
 * rainMaskProtocol: the composite's speckle under RAIN_CLEAR_BELOW_DBZ
 * cleared, the map's rain colours), so the strip draws what the Weather map
 * draws (the H8 rule). The satellite picture is behind RADAR_STRIP_IMAGERY.
 */
const Z = 6
/** SIMPLE-8, 3.1: off, the dark basemap; on, the satellite picture the strip drew before (hidden, not deleted). */
export const RADAR_STRIP_IMAGERY = false
const IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile'
export const RADAR_STRIP_BASE = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile'
export const STRIP_W = 358
export const STRIP_H = 76
/** On a storm day the strip gives up height to the storm line (Batch L): the Weather tab is one screen. */
export const STRIP_H_SHORT = 52

export function RadarStrip({ venue, radar, timeZone, dist, onOpen, short = false }: { venue: LatLon; radar: Radar | null; timeZone: string; dist: 'mi' | 'km'; onOpen: () => void; short?: boolean }) {
  const H = short ? STRIP_H_SHORT : STRIP_H
  const v = latLonPixel(Z, venue)
  /* The strip's top-left in global pixels, the venue in its middle. */
  const x0 = v.gx - STRIP_W / 2
  const y0 = v.gy - H / 2
  const tiles: { x: number; y: number }[] = []
  for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + H) / 256); ty += 1) for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + STRIP_W) / 256); tx += 1) tiles.push({ x: tx, y: ty })
  const radarUrl = radar === null ? null : radarImageTemplate(radar.scanAt)
  const painted = radar === null ? null : radarTemplate(radar.scanAt)
  const base = RADAR_STRIP_IMAGERY ? IMAGERY : RADAR_STRIP_BASE
  const cell = (tpl: string, t: { x: number; y: number }) => tpl.replace('{z}', String(Z)).replace('{x}', String(t.x)).replace('{y}', String(t.y))
  const line = radar === null ? 'Radar did not answer.' : rainNearLine(radar.nearRain, radar.flowToDeg, dist) ?? `no rain within ${dist === 'mi' ? '450 mi' : '700 km'}`
  return (
    <button type="button" className={`rstrip${short ? ' rstrip--short' : ''}`} onClick={onOpen} aria-label={`Radar: ${line}. Open on the map`}>
      <span className="rstrip__map" aria-hidden="true">
        {tiles.map((t) => (
          <span key={`${t.x}/${t.y}`} className="rstrip__tile" style={{ left: t.x * 256 - x0, top: t.y * 256 - y0 }}>
            <img src={`${base}/${Z}/${t.y}/${t.x}`} alt="" loading="lazy" />
            {radarUrl === null || painted === null ? null : <PaintedRadar url={cell(painted, t)} src={cell(radarUrl, t)} />}
          </span>
        ))}
        <i className="rstrip__you" />
      </span>
      <span className="rstrip__text">
        <span className="rstrip__live num">{radar === null ? 'radar' : `live · ${formatClock(radar.scanAt, timeZone)}`}</span>
        <span className="rstrip__line">{line}</span>
        <span className="rstrip__open">map ›</span>
      </span>
    </button>
  )
}

/**
 * One radar cell through the map's painter: the same https picture (`src`,
 * the address the painter fetches), drawn on a canvas. Nothing is drawn when
 * the painter cannot (no canvas, a failed answer): no radar, never noise.
 */
function PaintedRadar({ url, src }: { url: string; src: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const ac = new AbortController()
    let live = true
    rainMaskProtocol({ url }, ac).then(
      async ({ data }) => {
        const bmp = data instanceof ArrayBuffer ? null : data
        const g = ref.current?.getContext('2d') ?? null
        if (!live || g === null || bmp === null) return
        g.clearRect(0, 0, 256, 256)
        g.drawImage(bmp, 0, 0, 256, 256)
      },
      () => undefined,
    )
    return () => {
      live = false
      ac.abort()
    }
  }, [url])
  return <canvas ref={ref} className="rstrip__radar" width={256} height={256} data-radar-src={src} aria-hidden="true" />
}
