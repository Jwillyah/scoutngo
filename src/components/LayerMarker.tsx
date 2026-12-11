import { useEffect, useRef, type ReactNode } from 'react'
import type * as maplibregl from 'maplibre-gl'
import type { LatLon } from '../core/geo.ts'
import { readoutBeside, type ReadoutLine, type Rect } from '../core/markerReadout.ts'
import '../styles/timeline.css'

/*
 * THE ONE MARKER (Batch DRONE, Section 3; board docs/mockups/Map_Timeline_Wind.png).
 *
 * Where the layer is read: the spot by default, moved by holding anywhere on
 * the map (src/components/PlanMode.tsx). The readout sits beside it, not in
 * a pill under the search and not under a crosshair fixed to the middle of
 * the screen (both gone): the layer's value, its direction and gusts, the
 * swell at sea, the nearest station with its age.
 *
 * Placed on every frame the map moves by writing its transform directly,
 * never through React state, so a pan or a scrub costs no render.
 */
interface Props {
  map: maplibregl.Map | null
  at: LatLon | null
  /** The readout's lines; the first is the value. */
  lines: readonly ReadoutLine[]
  /** Extra content in the card (a Retry). */
  children?: ReactNode
  /** Which layer it reads, for the audits: wind, clouds, tide. */
  layer: string
  /** Whether the marker sits on the spot (the back-to-spot chip hides then). */
  atSpot: boolean
  /**
   * SIMPLE-8c, 1.3/1.4: the Weather map's answer bubble. The marker is the
   * planner's dot and ring (SIMPLE-8b 1.2) with a soft glow, the card a small
   * glass bubble of one or two lines, and a tap on it opens the layer's page.
   */
  onOpen?: (() => void) | null
  /** SIMPLE-8c, 2: the value every screen shares (data-shared, scripts/audit-one-number.mjs): the bubble's wind at now at the spot. */
  shared?: { name: string; value: string } | null
}

/** The card's gap from the marker's centre, and the screen's edge it keeps off. */
const GAP = 30
const EDGE = 8

export function LayerMarker({ map, at, lines, children, layer, atSpot, onOpen = null, shared = null }: Props) {
  const mark = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const lat = at?.lat ?? null
  const lon = at?.lon ?? null
  const placeNow = useRef<() => void>(() => undefined)
  useEffect(() => {
    if (map === null || lat === null || lon === null) return
    let raf = 0
    const place = () => {
      raf = 0
      const m = mark.current
      const c = card.current
      if (m === null || c === null) return
      const p = map.project([lon, lat])
      const box = map.getContainer().getBoundingClientRect()
      m.style.transform = `translate(${p.x}px, ${p.y}px)`
      /*
       * Beside the marker, never on it (src/core/markerReadout.ts readoutBeside,
       * Batch FIX 2.3): right, or left near the edge, or narrowed to the wider
       * side. Measured at its own width first, then again once narrowed, since
       * its lines wrap and it grows taller.
       */
      c.style.maxWidth = ''
      c.dataset.tight = '0'
      /*
       * Batch 3D, Section 4.2: the layer chip under the search is an obstacle
       * (src/core/markerReadout.ts avoid), and so is each of the rail's round
       * buttons: on the right of the marker at 390 x 664 the card covered the
       * compass.
       */
      const avoid: Rect[] = [...document.querySelectorAll('[data-layer-source], .rail2__btn, .lmark-hint__words, .lmark-back, .wmap-tip')]
        .map((e) => e.getBoundingClientRect())
        .filter((q) => q.width > 0 && q.height > 0)
        .map((q) => ({ x: q.left - box.left, y: q.top - box.top, w: q.width, h: q.height }))
      /*
       * Batch SIMPLE-2, Section 5.5: never off the glass. The card keeps below
       * the bar at the top (whose box starts under the status bar's safe area
       * in standalone) and above the sheet that holds the timeline, measured
       * here, so a marker under either still has its card on show beside it.
       */
      const shown = (sel: string) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((q) => q.width > 0 && q.height > 0)
      const top = Math.max(0, ...shown('.topbar').map((q) => q.bottom - box.top))
      /* SIMPLE-8c, 1.5: the Weather map's one bottom card is the floor too. */
      const sheetTop = Math.min(box.height, ...shown('.sheet, .wmap-card').map((q) => q.top - box.top))
      const fit = { avoid, px: p.x, py: p.y, w: c.offsetWidth, h: c.offsetHeight, boxW: box.width, boxH: box.height, gap: GAP, edge: EDGE, top, bottom: Math.max(0, box.height - sheetTop) }
      let at = readoutBeside(fit)
      if (at.maxWidth !== null) {
        c.style.maxWidth = `${Math.floor(at.maxWidth)}px`
        c.dataset.tight = '1'
        at = readoutBeside({ ...fit, h: c.offsetHeight })
      }
      c.style.transform = `translate(${at.x}px, ${at.y}px)`
      c.dataset.side = at.side
      const off = p.x < -20 || p.y < -20 || p.x > box.width + 20 || p.y > box.height + 20
      m.dataset.off = off ? '1' : '0'
      c.dataset.off = off ? '1' : '0'
    }
    const later = () => {
      if (raf === 0) raf = requestAnimationFrame(place)
    }
    placeNow.current = place
    place()
    map.on('move', later)
    map.on('resize', later)
    return () => {
      cancelAnimationFrame(raf)
      placeNow.current = () => undefined
      map.off('move', later)
      map.off('resize', later)
    }
  }, [map, lat, lon])
  /* The card's size changes with its words: placed again after each render. */
  useEffect(() => {
    placeNow.current()
  })
  if (at === null) return null
  if (onOpen !== null) {
    /* SIMPLE-8c, 1.4: the bubble, its first line the answer, the second what qualifies it; the whole bubble is the door to the layer's page. */
    return (
      <>
        <div ref={mark} className="lmark lmark--dot" data-layer-marker={layer} data-at-spot={atSpot ? '1' : '0'} aria-hidden="true">
          <span className="lmark__ring" />
        </div>
        <div ref={card} className="lmark__card lmark__card--bubble" data-marker-readout={layer} data-bubble={layer}>
          <button type="button" className="lmark__open" onClick={onOpen} aria-label={`${lines.map((l) => (typeof l === 'string' ? l : 'text' in l ? l.text : `${l.name} ${l.rest}`)).join(', ')}. Open the ${layer === 'radar' ? 'Weather' : layer === 'clouds' ? 'Sky' : 'Wind'} page`}>
            {lines.map((l, i) => (
              <span key={i} className={`lmark__line ${i === 0 ? 'lmark__line--value' : 'lmark__line--third'}`} data-shared={i === 0 && shared !== null ? shared.name : undefined} data-value={i === 0 && shared !== null ? shared.value : undefined}>
                {typeof l === 'string' ? l : 'text' in l ? l.text : `${l.name} ${l.rest}`}
              </span>
            ))}
          </button>
          {children}
        </div>
      </>
    )
  }
  return (
    <>
      <div ref={mark} className="lmark" data-layer-marker={layer} data-at-spot={atSpot ? '1' : '0'} aria-hidden="true">
        <span className="lmark__ring" />
      </div>
      <div ref={card} className="lmark__card" role="status" data-marker-readout={layer}>
        {lines.map((l, i) => {
          const tone = typeof l === 'object' && 'tone' in l ? l.tone : i === 0 ? 'value' : i === 1 ? 'second' : 'third'
          /* Batch 3D, Section 4.3: a station's name may be cut, its reading and age never. */
          if (typeof l === 'object' && 'name' in l) {
            return (
              <p key={i} className={`lmark__line lmark__line--${tone} lmark__line--split`}>
                <span className="lmark__name">{l.name}</span> <span className="lmark__rest">{l.rest}</span>
              </p>
            )
          }
          const text = typeof l === 'string' ? l : l.text
          /*
           * SIMPLE-8, 1.5 (8 Dec: "Thin high cloud ·…"): the clouds' words
           * wrap between their parts, never inside one where it fits and
           * never cut: "Thin high cloud ·" over "sky shows through".
           */
          /* SIMPLE-8, 3.4: wind's value too, now "gusts 12" in words: "8 kt NNE ·" over "gusts 12", never "8 kt NNE · gus…". */
          if ((layer === 'clouds' || (layer === 'wind' && tone === 'value')) && text.includes(' · ')) {
            const parts = text.split(' · ')
            return (
              <p key={i} className={`lmark__line lmark__line--${tone}`}>
                {/* The space between parts is outside them: an inline-block drops its own trailing space. */}
                {parts.flatMap((part, k) => [
                  ...(k === 0 ? [] : [' ']),
                  <span key={k} className="lmark__seg">
                    {k < parts.length - 1 ? `${part} ·` : part}
                  </span>,
                ])}
              </p>
            )
          }
          return (
            <p key={i} className={`lmark__line lmark__line--${tone}`}>
              {text}
            </p>
          )
        })}
        {children}
      </div>
    </>
  )
}
