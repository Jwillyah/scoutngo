import * as maplibregl from 'maplibre-gl'
import { useEffect, useRef } from 'react'
import type { LatLon } from '../core/geo.ts'
import { planBounds, planMapFeatures } from '../core/planMap.ts'
import type { ShootLayout } from '../core/planPositions.ts'
import { ESRI_ATTRIBUTION } from '../lib/mapConstants.ts'
import { loadTile, PROTOCOL, viaProtocol } from '../lib/offlineCache.ts'
import { IMAGERY_TEMPLATE } from '../lib/offlineSources.ts'
import { readToken } from '../lib/tokens.ts'

/*
 * THE PLAN'S MAP (PLAN A SHOOT v2, 3, board PS_Plan; patch plan2-34). The
 * photograph (the planner map's own imagery, through the same cache), the
 * numbered positions, each lens's cone, the pier, and the sun's and moon's
 * lines at the time on the bar. Everything drawn is src/core/planMap.ts; this
 * only paints it. Panned and zoomed by hand, never tilted or turned.
 */

/* MapView registers this too; the plan can open first, so here as well (the same handler). */
maplibregl.addProtocol(PROTOCOL, loadTile)

interface Props {
  layout: ShootLayout
  spot: LatLon
  at: Date
  cones: boolean
}

export function PlanMiniMap({ layout, spot, at, cones }: Props) {
  const box = useRef<HTMLDivElement | null>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const pins = useRef<maplibregl.Marker[]>([])
  const ready = useRef(false)
  const data = planMapFeatures(layout, spot, at, cones)
  const latest = useRef(data)
  latest.current = data

  useEffect(() => {
    if (box.current === null) return
    const el = box.current
    const tone = (name: string, fallback: string) => readToken(name, fallback, el)
    const m = new maplibregl.Map({
      container: el,
      bounds: planBounds(layout, spot),
      fitBoundsOptions: { padding: 36, maxZoom: 17.5 },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: { compact: true },
      style: {
        version: 8,
        sources: {
          sat: { type: 'raster', tiles: [viaProtocol(IMAGERY_TEMPLATE)], tileSize: 256, maxzoom: 19, attribution: ESRI_ATTRIBUTION },
          plan: { type: 'geojson', data: latest.current as unknown as GeoJSON.FeatureCollection },
        },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': tone('--d-night-mid', '#131c46') } },
          { id: 'sat', type: 'raster', source: 'sat' },
          { id: 'cone-fill', type: 'fill', source: 'plan', filter: ['==', ['get', 'kind'], 'cone'], paint: { 'fill-color': tone('--accent', '#f5c542'), 'fill-opacity': 0.22 } },
          { id: 'cone-line', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'cone'], paint: { 'line-color': tone('--accent', '#f5c542'), 'line-width': 1.5 } },
          { id: 'pier', type: 'line', source: 'plan', filter: ['==', ['get', 'kind'], 'pier'], paint: { 'line-color': tone('--white', '#ffffff'), 'line-width': 2, 'line-opacity': 0.7 } },
          { id: 'sun', type: 'line', source: 'plan', filter: ['all', ['==', ['get', 'kind'], 'sun'], ['==', ['get', 'up'], true]], paint: { 'line-color': tone('--sun', '#ffb020'), 'line-width': 3 } },
          { id: 'sun-down', type: 'line', source: 'plan', filter: ['all', ['==', ['get', 'kind'], 'sun'], ['==', ['get', 'up'], false]], paint: { 'line-color': tone('--sun', '#ffb020'), 'line-width': 2, 'line-dasharray': [2, 2] } },
          { id: 'moon', type: 'line', source: 'plan', filter: ['all', ['==', ['get', 'kind'], 'moon'], ['==', ['get', 'up'], true]], paint: { 'line-color': tone('--moon', '#c4b5fd'), 'line-width': 3 } },
          { id: 'moon-down', type: 'line', source: 'plan', filter: ['all', ['==', ['get', 'kind'], 'moon'], ['==', ['get', 'up'], false]], paint: { 'line-color': tone('--moon', '#c4b5fd'), 'line-width': 2, 'line-dasharray': [2, 2] } },
          { id: 'target', type: 'circle', source: 'plan', filter: ['==', ['get', 'kind'], 'target'], paint: { 'circle-radius': 6, 'circle-color': tone('--white', '#ffffff'), 'circle-stroke-color': tone('--sky-ink', '#141821'), 'circle-stroke-width': 2 } },
        ],
      },
    })
    m.touchZoomRotate.disableRotation()
    m.on('load', () => {
      ready.current = true
      ;(m.getSource('plan') as maplibregl.GeoJSONSource | undefined)?.setData(latest.current as unknown as GeoJSON.FeatureCollection)
    })
    map.current = m
    return () => {
      m.remove()
      map.current = null
      ready.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* The drawing follows the time bar and the cones switch. */
  useEffect(() => {
    if (!ready.current) return
    ;(map.current?.getSource('plan') as maplibregl.GeoJSONSource | undefined)?.setData(data as unknown as GeoJSON.FeatureCollection)
  })

  /* The numbered pins: one per position. */
  const key = layout.spots.map((s) => `${s.n}:${s.at.lat.toFixed(6)},${s.at.lon.toFixed(6)}`).join('|')
  useEffect(() => {
    const m = map.current
    if (m === null) return
    for (const p of pins.current) p.remove()
    pins.current = layout.spots.map((s) => {
      const dot = document.createElement('div')
      dot.className = 'pplan__pin'
      dot.textContent = String(s.n)
      dot.setAttribute('aria-hidden', 'true')
      return new maplibregl.Marker({ element: dot }).setLngLat([s.at.lon, s.at.lat]).addTo(m)
    })
    m.fitBounds(planBounds(layout, spot), { padding: 36, maxZoom: 17.5, duration: 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return <div ref={box} className="pplan__map" data-plan-mapview role="img" aria-label={`Map: ${layout.spots.length} numbered positions with their lens cones, the pier, and the sun and moon lines`} />
}
