import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { N0Q_PALETTE } from '../data/n0qPalette.ts'
import { LEGEND_DBZ } from '../core/radarLegend.ts'
import { legendStops, SCALE } from '../core/windViewport.ts'
import { RAIN_FIELD_RGB } from '../core/mapCloudField.ts'
import { bigTime, bigTimeShown, clampTo, lessSureLabelX, MAP_CHIPS, MAP_RANGES, playNext, type MapLayer, type MapRange, type RangeSpan, type Tag } from '../core/weatherMapV3.ts'
import type { WindUnit } from '../lib/units.ts'
import '../styles/weathermap.css'

/*
 * THE WEATHER MAP, MAP FIRST (Batch SIMPLE-8c, Section 1; boards
 * docs/mockups/map3r.png, map3w.png, map3x.png). The map fills the screen;
 * the controls are the chip row at the top (Wind · Rain · Clouds, beside the
 * page's ‹ back) and ONE card at the bottom, the same for all three layers:
 * Play, the big time with its tag (green "RADAR · LIVE" for real data, blue
 * "FORECAST" for the model's), Live · 24 h · 3 days, one slider with its
 * labelled ticks, and the layer's scale. Under 15% of the screen's height
 * (src/core/weatherMapV3.ts controlsFit; tests/weatherMapV3.test.tsx).
 *
 * It draws and asks nothing: the times, the words and the tag come from
 * src/core/weatherMapV3.ts through PlanMode.
 */

/** The chip row: one tap switches (1.2). Radio buttons, the bar's chips' names for the audits (.ltl__chip, data-layer-pick). */
/*
 * Off (gate, 11 Dec 12:50, strike 1): the old bar's More › Off was the only way from the Weather
 * map to the plain map with its place pill, chips and Layers (the Map button opens the last layer
 * used, B3.2). Without it those were unreachable from the Map button: a fourth, plain chip keeps
 * that door, and sets the Map button to the plain map next time, as the old Off did.
 */
/* SIMPLE-8d-2, 1: `layer` 'off' is the Weather map with its layer cleared in place: Off is the checked chip. */
export function WeatherChips({ layer, onPick, onOff }: { layer: MapLayer | 'off'; onPick: (l: MapLayer) => void; onOff?: () => void }) {
  return (
    <div className="wmap-chips" role="radiogroup" aria-label="Weather layer" data-layer-chips={layer}>
      {MAP_CHIPS.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={layer === c.id} className={`wmap-chip ltl__chip${layer === c.id ? ' wmap-chip--on' : ''}`} data-layer-pick={c.id} onClick={() => onPick(c.id)}>
          {c.label}
        </button>
      ))}
      {onOff === undefined ? null : (
        <button type="button" role="radio" aria-checked={layer === 'off'} className={`wmap-chip wmap-chip--off ltl__chip${layer === 'off' ? ' wmap-chip--on' : ''}`} data-layer-pick="off" aria-label="Weather layers off" onClick={onOff}>
          Off
        </button>
      )}
    </div>
  )
}

const radarColour = (dbz: number) => `#${N0Q_PALETTE[Math.round((dbz + 32.5) * 2)].toString(16).padStart(6, '0')}`

/** The layer's scale (1.5): wind in the user's unit on Windy's ramp; rain light to heavy, the radar's colours live, the forecast's blue otherwise. */
function Scale({ layer, live, unit }: { layer: MapLayer; live: boolean; unit: WindUnit }) {
  if (layer === 'wind') {
    const stops = legendStops(unit)
    const top = SCALE[SCALE.length - 1].kt
    return (
      <div className="wmap-scale" data-scale="wind" role="img" aria-label={`Wind colours, ${stops.join(', ')} ${unit}`}>
        <span className="wmap-scale__unit" aria-hidden="true">
          {unit === 'ms' ? 'm/s' : unit === 'kmh' ? 'km/h' : unit}
        </span>
        <span className="wmap-scale__body" aria-hidden="true">
          <span className="wmap-scale__bar" style={{ background: `linear-gradient(90deg, ${SCALE.map((s) => `rgb(${s.rgb.join(' ')}) ${((s.kt / top) * 100).toFixed(1)}%`).join(', ')})` }} />
          <span className="wmap-scale__ticks num">
            {stops.map((t, i) => (
              <span key={t} style={{ left: `${((SCALE[i].kt / top) * 100).toFixed(1)}%` }} data-align={i === 0 ? 'start' : i === stops.length - 1 ? 'end' : 'center'}>
                {t}
              </span>
            ))}
          </span>
        </span>
      </div>
    )
  }
  if (layer === 'radar') {
    const bar = live
      ? `linear-gradient(90deg, ${LEGEND_DBZ.map((d, i) => `${radarColour(d)} ${Math.round((i / (LEGEND_DBZ.length - 1)) * 100)}%`).join(', ')})`
      : `linear-gradient(90deg, rgb(${RAIN_FIELD_RGB.join(' ')} / 0.3), rgb(${RAIN_FIELD_RGB.join(' ')} / 1))`
    return (
      <div className="wmap-scale wmap-scale--words" data-scale={live ? 'radar' : 'forecast-rain'} role="img" aria-label={live ? 'Radar colours, light to heavy rain' : 'Forecast rain, light to heavy, in blue'}>
        <span className="wmap-scale__unit" aria-hidden="true">
          light
        </span>
        <span className="wmap-scale__body" aria-hidden="true">
          <span className="wmap-scale__bar" style={{ background: bar }} />
        </span>
        <span className="wmap-scale__unit" aria-hidden="true">
          heavy
        </span>
      </div>
    )
  }
  return null
}

export interface WeatherMapCardProps {
  layer: MapLayer
  range: MapRange
  onRange: (r: MapRange) => void
  span: RangeSpan
  /** The time on show, ms; null until the map has one. */
  at: number | null
  now: number
  timeZone: string
  onAt: (ms: number) => void
  /** Live rain: the radar's frames' times; the slider snaps to them and Play steps through them. */
  stops?: readonly number[] | null
  tag: Tag
  /** Offline (5): the time the frame on show was saved, "as of 2:10 PM". */
  asOf?: string | null
  windUnit: WindUnit
  /** A drag began (its time) or ended (null): the map holds its frames for it. */
  onHold?: (at: Date | null) => void
}

const STEPS = 1000

export function WeatherMapCard({ layer, range, onRange, span, at, now, timeZone, onAt, stops = null, tag, asOf = null, windUnit, onHold }: WeatherMapCardProps) {
  /* Playing, for this layer and range: a new range or layer stops it (the key no longer matches). */
  const playKey = `${layer}|${range}`
  const [playingKey, setPlayingKey] = useState<string | null>(null)
  const playing = playingKey === playKey
  const setPlaying = (on: boolean | ((p: boolean) => boolean)) => setPlayingKey((cur) => ((typeof on === 'function' ? on(cur === playKey) : on) ? playKey : null))
  const atNow = useRef(at)
  useEffect(() => {
    atNow.current = at
  })
  const shown = at === null ? null : clampTo(span, at)
  const frac = shown === null ? 0 : (shown - span.from) / Math.max(1, span.to - span.from)
  /* Play: within the chosen range, from the time on show, and it stops at the end (5). */
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      const cur = atNow.current ?? span.from
      const next = stops !== null && stops.length > 0 ? (stops.find((s) => s > cur + 1000 && s <= span.to) ?? null) : playNext(span, cur, range)
      if (next === null) {
        setPlaying(false)
        return
      }
      onAt(next)
    }, 700)
    return () => clearInterval(t)
  }, [playing, span.from, span.to, range, stops]) // eslint-disable-line react-hooks/exhaustive-deps
  const snap = (ms: number): number => {
    if (stops === null || stops.length === 0) return ms
    return stops.reduce((a, b) => (Math.abs(b - ms) < Math.abs(a - ms) ? b : a))
  }
  const onInput = (v: number) => {
    setPlaying(false)
    onAt(snap(span.from + (v / STEPS) * (span.to - span.from)))
  }
  const card = useRef<HTMLDivElement>(null)
  /* The card's height, for the map's own bottom padding and the audits' 15% (data-card-px). */
  useLayoutEffect(() => {
    const el = card.current
    if (el === null) return
    el.dataset.cardPx = String(Math.round(el.getBoundingClientRect().height))
  })
  return (
    <div
      ref={card}
      className="wmap-card"
      data-layer-timeline={layer}
      data-range={range}
      data-tag={tag.kind}
      /* For the audits: the radar's frames on Live and the one on show, the time itself (never the clamped one). */
      data-radar-frames={stops === null ? undefined : stops.length}
      data-radar-frame={stops === null || at === null ? undefined : new Date(at).toISOString()}
      data-at={at === null ? undefined : new Date(at).toISOString()}
      data-radar-stops={stops === null ? undefined : stops.join(',')}
      data-span={`${span.from},${span.to}`}
      role="group"
      aria-label="Time on the map"
    >
      <div className="wmap-card__row">
        <button type="button" className="wmap-play" aria-label={playing ? 'Pause' : 'Play'} aria-pressed={playing} data-play onClick={() => {
          /* At the end, Play starts the range again from its start. */
          if (!playing && shown !== null && shown >= span.to) onAt(stops !== null && stops.length > 0 ? stops.find((s) => s >= span.from) ?? span.from : span.from)
          setPlaying((p) => !p)
        }}>
          {playing ? (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
              <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
            </svg>
          )}
        </button>
        <div className="wmap-when">
          <p className="wmap-when__time num" data-map-time>
            {shown === null ? '—' : bigTimeShown(shown, now, timeZone, tag)}
          </p>
          {/* Offline (5): the last picture kept, said with its time; never LIVE then. */}
          <p className={`wmap-tag wmap-tag--${tag.kind}`} data-source-tag={tag.text} data-as-of={asOf ?? undefined}>
            {asOf === null ? tag.text : tag.text.replace(/ · LIVE$/, '')}
            {asOf === null ? null : <span className="wmap-tag__asof"> · as of {asOf}</span>}
          </p>
        </div>
        <div className="wmap-range" role="radiogroup" aria-label="Range">
          {MAP_RANGES.map((r) => (
            <button key={r.id} type="button" role="radio" aria-checked={range === r.id} className={`wmap-range__opt${range === r.id ? ' wmap-range__opt--on' : ''}`} data-range-pick={r.id} aria-label={r.name} onClick={() => onRange(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="wmap-slider" style={{ ['--fill' as string]: `${(frac * 100).toFixed(2)}%` }}>
        {/* The bar drawn under the input (a pseudo-element track did not paint in WebKit): green on real data, blue on the forecast. */}
        <span className="wmap-slider__track" aria-hidden="true">
          <span className="wmap-slider__fill" />
          {/* SIMPLE-8d-2, 2: 7 days: days 4-7 are 3-hourly and less sure, the track hatched from there. */}
          {span.lessSureX === undefined ? null : <span className="wmap-slider__less" data-less-sure-x={span.lessSureX.toFixed(3)} style={{ left: `${(span.lessSureX * 100).toFixed(2)}%` }} />}
        </span>
        <input
          type="range"
          className="wmap-slider__range"
          min={0}
          max={STEPS}
          step={1}
          value={Math.round(frac * STEPS)}
          aria-label="Time"
          aria-valuetext={shown === null ? undefined : bigTime(shown, now, timeZone)}
          onChange={(e) => onInput(Number(e.target.value))}
          onPointerDown={() => onHold?.(shown === null ? null : new Date(shown))}
          onPointerUp={() => onHold?.(null)}
          onPointerCancel={() => onHold?.(null)}
        />
        <div className="wmap-ticks num" aria-hidden="true">
          {span.lessSureX === undefined ? null : (
            <span className="wmap-tick wmap-tick--less" data-less-sure data-align="center" style={{ left: `${(lessSureLabelX(span) * 100).toFixed(2)}%` }}>
              less sure
            </span>
          )}
          {span.ticks.map((t) => (
            <span key={t.at} className="wmap-tick" data-align={t.align} style={{ left: `${(t.x * 100).toFixed(2)}%` }}>
              {t.label}
            </span>
          ))}
        </div>
      </div>
      <Scale layer={layer} live={tag.kind === 'live' || (layer === 'radar' && range === 'live')} unit={windUnit} />
    </div>
  )
}

/** "Hold anywhere to move the marker", once (1.6): × closes it, moving the marker uses it (src/lib/holdTip.ts). */
export function HoldTip({ onClose }: { onClose: () => void }) {
  return (
    <div className="wmap-tip" role="note" data-hold-tip>
      <span className="wmap-tip__words">Hold anywhere to move the marker</span>
      <button type="button" className="wmap-tip__x" aria-label="Close the tip" onClick={onClose}>
        ×
      </button>
    </div>
  )
}
