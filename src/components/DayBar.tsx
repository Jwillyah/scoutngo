import { useEffect, useMemo, useRef, useState } from 'react'
import { barDays, dayArrows, dayAverages, dayHourLabels, dayOfHour, dayTabs, edgeSwipe, hourCentre, hourIndexAt, limitSide, sameHourIn, type BarDay } from '../core/dayBar.ts'
import { HOUR_MS, KT_PER_MPS, LABEL_CHAR_PX, limitBottomPct, cloudHourBand, windPlot, type BarSpan, type WindHour } from '../core/layerTimeline.ts'
import { formatShortHour, wallClock } from '../core/timezone.ts'
import { windIn, windUnitLabel, type WindUnit } from '../lib/units.ts'

/*
 * THE DAY BAR (Batch SIMPLE-3, Section 5b; board Wind_Bar_8): day tabs under
 * ONE day of 24 hourly bars, for the wind and the clouds.
 *
 *   tap a tab           that day, at the same hour of the day
 *   drag anywhere on    scrubs the hours; the whole strip is the touch
 *   the bars            target and the thumb's handle is 44 px
 *   pull past an edge   the next or previous day (once per pull; back inside
 *                       the bars arms it again)
 *
 * SCRUBBING AT 60 FPS. The thumb moves by `left` on every frame with no
 * render; the parent hears a new time (a setState of the hour, nothing
 * fetched) only when the hour under the finger changes, at most once a
 * frame, and `onHold` tells the map to keep the frames it has. Pointer events
 * with capture, so the finger keeps the bar when it leaves it, and the sheet
 * and the map never see it (ux-rules 8; docs/gestures.md, "The day bar").
 * The arithmetic is src/core/dayBar.ts.
 */
export interface DayBarProps {
  layer: 'wind' | 'clouds'
  span: BarSpan
  at: Date
  timeZone: string
  onAt: (t: Date) => void
  onHold: (held: Date | null) => void
  /** A finger came down on the bars: stop the play. */
  onTouch: () => void
  wind?: { hours: readonly WindHour[]; unit: WindUnit; limitMps: number | null }
  percent?: readonly (number | null)[]
  /** Counted per drag under ?probe=1 (the parent owns the probe). */
  onFrame?: (ts: number, last: number) => void
  onDragStart?: () => void
}

/** The bars' plot height, px (timeline.css .dbar__plot). */
const PLOT_PX = 52
const W = 240

export function DayBar({ layer, span, at, timeZone, onAt, onHold, onTouch, wind, percent, onFrame, onDragStart }: DayBarProps) {
  const days = useMemo(() => barDays(span, timeZone), [span, timeZone])
  const hourIdx = Math.max(0, Math.min(span.hours - 1, Math.floor((at.getTime() - span.from.getTime()) / HOUR_MS)))
  const dayIdx = Math.max(0, dayOfHour(days, hourIdx))
  const day = useMemo(() => days[dayIdx] ?? { from: 0, to: span.hours, at: span.from }, [days, dayIdx, span])
  const n = day.to - day.from

  const plotRef = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const limitEl = useRef<HTMLSpanElement>(null)
  const dragging = useRef(false)
  const atRef = useRef(at)
  const dayRef = useRef(day)
  const hourRef = useRef(hourIdx)
  const limitPx = useRef(0)

  const mps = useMemo(() => (wind === undefined ? [] : wind.hours.map((h) => h.mps)), [wind])
  const tabs = useMemo(() => (layer === 'wind' ? dayTabs(mps, days) : []), [layer, mps, days])
  const means = useMemo(() => (layer === 'clouds' && percent !== undefined ? dayAverages(percent, days) : []), [layer, percent, days])

  /* The thumb's place: the hour's centre, by `left`, with the limit's words out from under it. */
  function place(h: number, d: BarDay) {
    const len = d.to - d.from
    const x = hourCentre(h - d.from, len)
    if (thumb.current !== null) thumb.current.style.left = `${(x * 100).toFixed(3)}%`
    const w = plotRef.current?.getBoundingClientRect().width ?? 350
    if (limitEl.current !== null) limitEl.current.dataset.side = limitSide(x, w, limitPx.current)
  }

  useEffect(() => {
    atRef.current = at
    if (dragging.current) return
    dayRef.current = day
    hourRef.current = hourIdx
    place(hourIdx, day)
  })

  const drag = useRef({ x: 0, raf: 0, last: 0, sent: -1, armed: true })
  function frame(ts: number) {
    const p = drag.current
    p.raf = 0
    const el = plotRef.current
    if (el !== null) {
      const width = el.getBoundingClientRect().width
      const d = dayRef.current
      const s = edgeSwipe(p.x, width)
      let h = hourRef.current
      if (s === 0) {
        p.armed = true
        h = d.from + hourIndexAt(p.x, width, d.to - d.from)
      } else if (p.armed) {
        const next = days[Math.max(0, Math.min(days.length - 1, dayOfHour(days, d.from) + s))]
        p.armed = false
        if (next !== undefined) {
          dayRef.current = next
          h = s > 0 ? next.from : next.to - 1
        }
      }
      hourRef.current = h
      place(h, dayRef.current)
      if (h !== p.sent) {
        p.sent = h
        onAt(new Date(span.from.getTime() + h * HOUR_MS))
      }
    }
    onFrame?.(ts, p.last)
    p.last = ts
    if (dragging.current) p.raf = requestAnimationFrame(frame)
  }
  const xOf = (clientX: number) => clientX - (plotRef.current?.getBoundingClientRect().left ?? 0)

  const pickDay = (k: number) => {
    const target = days[k]
    if (target === undefined) return
    const hod = wallClock(atRef.current, timeZone)?.hour ?? 12
    onTouch()
    onAt(new Date(span.from.getTime() + sameHourIn(target, hod) * HOUR_MS))
  }

  /* The bars, the caps and the limit of this day, on the whole bar's scale so a calm day looks calm. */
  const plot = useMemo(() => (layer === 'wind' && wind !== undefined ? windPlot(wind.hours, span, timeZone, wind.limitMps) : null), [layer, wind, span, timeZone])
  const band = useMemo(() => (layer === 'clouds' && percent !== undefined ? cloudHourBand(percent, span) : []), [layer, percent, span])
  const bars = plot === null ? [] : plot.bars.filter((b) => Math.round(b.x * span.hours) >= day.from && Math.round(b.x * span.hours) < day.to)
  const pcts = band.filter((b) => Math.round(b.x * span.hours) >= day.from && Math.round(b.x * span.hours) < day.to)
  const arrows = useMemo(() => (layer === 'wind' && wind !== undefined ? dayArrows(wind.hours, day, span, timeZone) : []), [layer, wind, day, span, timeZone])
  const labels = useMemo(() => dayHourLabels(day, span, timeZone), [day, span, timeZone])
  const unit = wind?.unit ?? 'kt'
  const limitText = plot?.limitH == null || wind === undefined ? null : `drone limit ${Math.round(windIn(wind.limitMps, unit) ?? 0)}`
  limitPx.current = limitText === null ? 0 : limitText.length * LABEL_CHAR_PX
  const [plotW, setPlotW] = useState(350)
  useEffect(() => {
    const el = plotRef.current
    if (el === null || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setPlotW(Math.round(el.getBoundingClientRect().width) || 350))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const x0 = hourCentre(hourIdx - day.from, n)
  const side = limitText === null ? 'right' : limitSide(x0, plotW, limitPx.current)
  const empty = layer === 'wind' ? bars.length === 0 : pcts.length === 0
  const weekday = (d: Date) => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone }).format(d)
  const cellW = W / n

  return (
    <div className="dbar" data-day-bar={layer}>
      <div
        className="dbar__track"
        data-timeline-track
        role="slider"
        aria-label="Time"
        aria-valuemin={day.from}
        aria-valuemax={day.to - 1}
        aria-valuenow={hourIdx}
        aria-valuetext={`${weekday(at)} ${formatShortHour(at, timeZone)}`}
        tabIndex={0}
        onPointerDown={(e) => {
          /* The sheet and the map never take this finger (ux-rules 8). */
          e.stopPropagation()
          e.currentTarget.setPointerCapture?.(e.pointerId)
          onTouch()
          dragging.current = true
          onDragStart?.()
          onHold(atRef.current)
          const p = drag.current
          p.x = xOf(e.clientX)
          p.sent = hourRef.current
          p.last = 0
          p.armed = true
          dayRef.current = day
          if (p.raf === 0) p.raf = requestAnimationFrame(frame)
        }}
        onPointerMove={(e) => {
          if (!dragging.current) return
          e.stopPropagation()
          drag.current.x = xOf(e.clientX)
        }}
        onPointerUp={(e) => {
          if (!dragging.current) return
          e.stopPropagation()
          dragging.current = false
          const p = drag.current
          p.x = xOf(e.clientX)
          cancelAnimationFrame(p.raf)
          p.raf = 0
          frame(performance.now())
          onHold(null)
        }}
        onPointerCancel={() => {
          dragging.current = false
          cancelAnimationFrame(drag.current.raf)
          drag.current.raf = 0
          onHold(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' && hourIdx + 1 < span.hours) onAt(new Date(at.getTime() + HOUR_MS))
          if (e.key === 'ArrowLeft' && hourIdx > 0) onAt(new Date(at.getTime() - HOUR_MS))
        }}
      >
        <div className="dbar__arrows" aria-hidden="true" data-wind-arrows={arrows.length}>
          {arrows.map((a) => (
            <span key={a.x} className="ltl__arrow" style={{ left: `${(a.x * 100).toFixed(2)}%`, transform: `translateX(-50%) rotate(${a.toDeg.toFixed(0)}deg)` }}>
              <svg viewBox="0 0 12 12">
                <path d="M6 11V1.5M2.5 5L6 1.5L9.5 5" />
              </svg>
            </span>
          ))}
        </div>
        <div ref={plotRef} className="dbar__plot" data-day-plot>
          <svg className="dbar__svg" viewBox={`0 0 ${W} 100`} preserveAspectRatio="none" aria-hidden="true">
            {bars.map((b) => {
              const k = Math.round(b.x * span.hours) - day.from
              return <rect key={k} className={`ltl__bar ltl__bar--b${b.band}`} data-day-bar-hour={k} x={k * cellW + 0.5} y={100 - b.h * 100} width={Math.max(1, cellW - 1)} height={b.h * 100} />
            })}
            {bars.map((b) => {
              if (b.gustH === null) return null
              const k = Math.round(b.x * span.hours) - day.from
              return <rect key={`g${k}`} className="ltl__cap" x={k * cellW + 0.5} y={100 - b.gustH * 100 - 3} width={Math.max(1, cellW - 1)} height={4} />
            })}
            {pcts.map((b) => {
              const k = Math.round(b.x * span.hours) - day.from
              return <rect key={k} className={b.none ? 'ltl__pct ltl__pct--none' : 'ltl__pct'} data-no-data={b.none ? '' : undefined} x={k * cellW + 0.5} y={100 - b.h * 100} width={Math.max(1, cellW - 1)} height={b.h * 100} />
            })}
            {plot?.limitH == null ? null : <line className="ltl__limit" x1={0} x2={W} y1={100 - plot.limitH * 100} y2={100 - plot.limitH * 100} vectorEffect="non-scaling-stroke" />}
          </svg>
          {limitText === null || plot?.limitH == null ? null : (
            <span ref={limitEl} className="dbar__limit num" data-drone-limit data-side={side} style={{ bottom: `${limitBottomPct(plot.limitH, PLOT_PX).toFixed(0)}%` }}>
              {limitText}
            </span>
          )}
          {empty ? <span className="ltl__empty">{layer === 'wind' ? 'Reading the wind…' : 'Reading the clouds…'}</span> : null}
          <div ref={thumb} className="dbar__thumb" data-timeline-thumb style={{ left: `${(x0 * 100).toFixed(3)}%` }}>
            <span className="dbar__handle" data-timeline-handle />
          </div>
        </div>
        <div className="dbar__hours" aria-hidden="true">
          {labels.map((l) => (
            <span key={l.x} className="dbar__hour" style={{ left: `${(l.x * 100).toFixed(2)}%` }}>
              {formatShortHour(l.at, timeZone)}
            </span>
          ))}
        </div>
      </div>
      <div className="dbar__tabs" role="tablist" aria-label="Day">
        {days.map((d, k) => {
          const on = k === dayIdx
          const t = tabs[k]
          const sub =
            layer === 'wind'
              ? t === undefined || t.maxMps === null || t.calm === null
                ? '—'
                : t.calm
                  ? 'calm'
                  : `max ${Math.round(windIn(t.maxMps, unit) ?? t.maxMps * KT_PER_MPS)} ${windUnitLabel(unit)}`
              : means[k] === null || means[k] === undefined
                ? '—'
                : /* SIMPLE-8, 3.4: the day's mean cloud, said "40% cloud", never "avg 40%". */
                  `${Math.round(means[k] as number)}% cloud`
          return (
            <button key={d.from} type="button" role="tab" aria-selected={on} className={`dbar__tab${on ? ' dbar__tab--on' : ''}`} data-day-tab={k} onClick={() => pickDay(k)}>
              <span className="dbar__tabday">{weekday(d.at)}</span>
              <span className="dbar__tabsub num">{sub}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
