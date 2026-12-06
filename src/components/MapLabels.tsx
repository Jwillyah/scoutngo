import { useEffect, useRef, useState } from 'react'
import type * as maplibregl from 'maplibre-gl'
import { chooseLabels, MAP_CONTROLS, MAX_LABELS, type LabelCandidate, type PlacedLabel, type ScreenBox } from '../core/mapLabels.ts'
import { labelCandidates } from '../lib/mapLabelsData.ts'
import '../styles/labels.css'

/*
 * THE MAP'S LABELS (Batch Map, Section 3), drawn over the map in the app's
 * font: white with a soft dark halo, water names light and upright, towns
 * sized by importance, no route shields, at most twelve, never under the
 * marker or the spot's pin (src/core/mapLabels.ts chooses them). They
 * replace Esri's reference overlay. Placed again as the map moves.
 */
interface Props {
  map: maplibregl.Map | null
  on: boolean
  /** Points no label may cover: the spot's pin and the layer marker (Batch DRONE, Section 3: the crosshair is gone). */
  keepClear: () => { lat: number; lon: number }[]
}

/*
 * LABELS NEVER UNDER CONTROLS (Batch SIMPLE-5, B3.4: "Toronto" sat under the
 * layer chip). The controls over the map are read off the page where they
 * are drawn, each time the labels are placed, and no label goes under one.
 * A box over half the map is a sheet or a page, not a control: it is not
 * counted (the labels under a page are not on show anyway).
 */
function controlBoxes(container: Element): ScreenBox[] {
  const c = container.getBoundingClientRect()
  const out: ScreenBox[] = []
  for (const e of document.querySelectorAll(MAP_CONTROLS)) {
    if (e.closest('.mlabels') !== null || (container.contains(e) && e.closest('.lmark__card') === null && !e.matches('.lmark__card'))) continue
    const r = e.getBoundingClientRect()
    if (r.width === 0 || r.height === 0 || r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom) continue
    if (r.width * r.height > (c.width * c.height) / 2) continue
    const st = getComputedStyle(e)
    if (st.visibility === 'hidden' || st.display === 'none' || st.opacity === '0') continue
    out.push({ l: r.left - c.left, t: r.top - c.top, r: r.right - c.left, b: r.bottom - c.top })
  }
  return out
}

export function MapLabels({ map, on, keepClear }: Props) {
  const [placed, setPlaced] = useState<PlacedLabel[]>([])
  const cands = useRef<LabelCandidate[]>([])
  const clear = useRef(keepClear)
  useEffect(() => {
    clear.current = keepClear
  }, [keepClear])

  useEffect(() => {
    if (map === null || !on) return
    let live = true
    let raf = 0
    const place = () => {
      const c = map.getContainer().getBoundingClientRect()
      const pts = clear.current().map((p) => {
        const s = map.project([p.lon, p.lat])
        return { x: s.x, y: s.y }
      })
      setPlaced(chooseLabels(cands.current, map.getZoom(), (lat, lon) => {
        const s = map.project([lon, lat])
        return { x: s.x, y: s.y }
      }, c.width, c.height, pts, MAX_LABELS, controlBoxes(map.getContainer())))
    }
    const load = () => {
      const b = map.getBounds()
      void labelCandidates({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }, map.getZoom()).then((got) => {
        if (!live) return
        cands.current = got
        place()
      })
    }
    const onMove = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(place)
    }
    load()
    /* A control that comes or goes (the layer chip, the readout card) moves no map: the labels are placed again each second too. */
    const again = window.setInterval(onMove, 1000)
    map.on('move', onMove)
    map.on('moveend', load)
    return () => {
      live = false
      clearInterval(again)
      cancelAnimationFrame(raf)
      map.off('move', onMove)
      map.off('moveend', load)
    }
  }, [map, on])

  if (!on) return null
  return (
    <div className="mlabels" aria-hidden="true" data-labels={placed.length}>
      {placed.map((l) => (
        <span key={`${l.kind}|${l.name}`} className={`mlabel mlabel--${l.kind}`} style={{ left: `${l.x.toFixed(1)}px`, top: `${l.y.toFixed(1)}px`, fontSize: `${l.size}px` }}>
          {l.name}
        </span>
      ))}
    </div>
  )
}
