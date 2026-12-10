/*
 * THE LINE ICONS (SIMPLE-8, 3.2; 4.10 and 4.12 reuse them). One set, one
 * hand: drawn on a 24 unit box, shown at LINE_ICON_PX (17 px) with a
 * LINE_ICON_STROKE_PX (1.6 px) stroke at that size, round caps and joins, no
 * fill, in the --line-icon token (src/styles/line-icons.css). They are not
 * the golden-bubble tiles (src/components/Icon.tsx): those are buttons, these
 * sit beside a label for a first-glance read, and are aria-hidden (the label
 * carries the words).
 *
 *   wind      three lines, two with a curl (Wind tile)
 *   wave      a breaking wave over a line (Swell tile; 4.10 surf)
 *   buoy      a buoy on the water (Buoy tile)
 *   water     a thermometer in a drop's place: the bulb and the tube (Water tile)
 *   aperture  a lens's six blades (4.10 reflections, light; kept, no longer used)
 *   reflect   a ridge over the waterline and its faded reflection below
 *             (SIMPLE-8b, 1.12: low-tide reflections, in the aperture's place)
 *   sunset    the sun half over the horizon (4.10 sunrise / sunset)
 *   low, high an arrow down to / up from a line (4.10 the tide's turns)
 *   horizon   the horizon and a still reflection (4.10 calm, mirror)
 *
 * SIMPLE-8, 4.3: the Weather page's tile headers, the same hand:
 *   thermo    a thermometer (Feels like)
 *   drop      one drop (Rain, Precipitation)
 *   drops     two drops (Humidity)
 *   sun       the sun (UV)
 *   eye       an eye (Visibility)
 *   moon      a crescent (Moon)
 *   gauge     a dial and its needle (Pressure)
 *   averages  a line over a dashed middle (Averages)
 */
import type { ReactNode } from 'react'
import '../styles/line-icons.css'

export const LINE_ICON_PX = 17
export const LINE_ICON_STROKE_PX = 1.6
const BOX = 24
/* The stroke in the box's units that renders LINE_ICON_STROKE_PX at LINE_ICON_PX. */
const STROKE = Math.round(((LINE_ICON_STROKE_PX * BOX) / LINE_ICON_PX) * 100) / 100

export type LineIconId = 'wind' | 'wave' | 'buoy' | 'water' | 'aperture' | 'reflect' | 'sunset' | 'low' | 'high' | 'horizon' | 'thermo' | 'drop' | 'drops' | 'sun' | 'eye' | 'moon' | 'gauge' | 'averages'

const GLYPHS: Record<LineIconId, ReactNode> = {
  wind: (
    <>
      <path d="M3 8h11a3 3 0 1 0-3-3" />
      <path d="M3 12h16a3 3 0 1 1-3 3" />
      <path d="M3 16h7" />
    </>
  ),
  wave: (
    <>
      <path d="M2 15c2.5 0 3.5-2 5-5s4-5 7-5c2.5 0 4 1.5 4 3.5-1.5-1-4-.5-4.5 2-.5 2.5 1 4.5 4.5 4.5h4" />
      <path d="M2 19c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5" />
    </>
  ),
  buoy: (
    <>
      <path d="M12 3v3" />
      <path d="M8.5 15l1.5-9h4l1.5 9z" />
      <path d="M9.3 11h5.4" />
      <path d="M2 19c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5" />
    </>
  ),
  water: (
    <>
      <path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z" />
      <path d="M12 9v7" />
    </>
  ),
  aperture: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3l3.5 6M21 12h-7M16.5 19.8L13 13.8M7.5 19.8L11 13.8M3 12h7M7.5 4.2L11 10.2" />
    </>
  ),
  reflect: (
    <>
      <path d="M4 11l5-6 3.5 3.5L15 6l5 5" />
      <path d="M2 12h20" />
      <path d="M4 13l5 6 3.5-3.5L15 18l5-5" opacity="0.45" />
    </>
  ),
  sunset: (
    <>
      <path d="M6.5 16a5.5 5.5 0 0 1 11 0" />
      <path d="M2 16h20" />
      <path d="M12 5v2.5M4.6 8.6l1.8 1.8M19.4 8.6l-1.8 1.8" />
      <path d="M7 20h10" />
    </>
  ),
  low: (
    <>
      <path d="M12 3v12" />
      <path d="M7 10.5l5 5 5-5" />
      <path d="M4 20h16" />
    </>
  ),
  high: (
    <>
      <path d="M12 21V9" />
      <path d="M7 13.5l5-5 5 5" />
      <path d="M4 4h16" />
    </>
  ),
  horizon: (
    <>
      <path d="M2 12h20" />
      <path d="M6 8.5c2-1.5 4-2 6-2s4 .5 6 2" />
      <path d="M6 15.5c2 1.5 4 2 6 2s4-.5 6-2" opacity="0.6" />
    </>
  ),
  thermo: (
    <>
      <path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z" />
      <path d="M12 11v5.5" />
      <path d="M16.5 6h2M16.5 9h2" />
    </>
  ),
  drop: <path d="M12 3c3.5 4.6 6 8 6 11a6 6 0 0 1-12 0c0-3 2.5-6.4 6-11z" />,
  drops: (
    <>
      <path d="M9 5c2.6 3.3 4.5 5.8 4.5 8a4.5 4.5 0 0 1-9 0c0-2.2 1.9-4.7 4.5-8z" />
      <path d="M17 9.5c1.6 2 2.8 3.6 2.8 5a2.8 2.8 0 0 1-5.1 1.6" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12c2.5-4.5 6-6.5 10-6.5s7.5 2 10 6.5c-2.5 4.5-6 6.5-10 6.5S4.5 16.5 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  moon: <path d="M15.5 3.5a8.5 8.5 0 1 0 5 14.5A7 7 0 0 1 15.5 3.5z" />,
  gauge: (
    <>
      <path d="M4.2 17.5a9 9 0 1 1 15.6 0" />
      <path d="M12 13.5l4-4.5" />
      <circle cx="12" cy="14" r="1.2" />
    </>
  ),
  averages: (
    <>
      <path d="M3 17l5-6 4 3 5-7 4 4" />
      <path d="M3 12h2M8 12h2M13 12h2M18 12h2" opacity="0.6" />
    </>
  ),
}

export function LineIcon({ id, className }: { id: LineIconId; className?: string }) {
  return (
    <svg className={`licon${className === undefined ? '' : ` ${className}`}`} viewBox={`0 0 ${BOX} ${BOX}`} width={LINE_ICON_PX} height={LINE_ICON_PX} fill="none" stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" data-line-icon={id}>
      {GLYPHS[id]}
    </svg>
  )
}
