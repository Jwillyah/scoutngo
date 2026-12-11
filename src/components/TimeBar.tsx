import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { dragAxis, releaseVelocity, VERTICAL_SLOP_ON_SIDEWAYS_PX } from '../core/sheetMotion.ts'
import { ALTITUDE_RANGE, MINUTES_ACROSS, minutesForDrag, timeBarModel } from '../core/timeBar.ts'
import { getMoonArc } from '../core/moonArc.ts'
import { getPosition } from 'suncalc'
import { moonLine, moonLitPath } from '../lib/moonGlyph.ts'
import { formatClock, venueAndYours, zonedTimeToUtc } from '../core/timezone.ts'
import { claimGesture, gestureOwner } from '../lib/gestureOwner.ts'
import { publishLiveTime } from '../lib/liveTime.ts'
import { useNow } from '../lib/useNow.ts'
import { labelFits } from '../core/timeBarLabels.ts'

/*
 * THE DOCKED TIME BAR.
 *
 * The needle stays in the middle; the sky slides under it. Drag the strip
 * sideways to move through the day, flick it and it coasts, tap anywhere on
 * it to jump there; tap the big date and time to jump to any moment, the
 * arrow to come back to the shoot window. The sun's height is the line, the
 * dots are the horizon, and the bands are the light. With the moon on, its
 * line is drawn too.
 *
 * WHITE NEEDLE, NOT RED. Red in this app means hazard and nothing else.
 *
 * Every number on it is src/core/timeBar.ts; this only draws and listens.
 */
interface TimeBarProps {
  at: Date
  lat: number
  lon: number
  timeZone: string
  moon: boolean
  onAt: (next: Date) => void
  /** Tap the ↺: back to now (Batch K addendum, D). */
  onReset: () => void
  /** Hold the ↺: the start of the shoot window (Batch L), with a one-time hint after the first tap. */
  onHoldReset?: () => void
}

const HOLD_MS = 550
const HINT_KEY = 'scoutngo.hint.holdReset.v1'

const HEIGHT = 52
/* The light's bar within the strip (Batch Flow, Section 7). */
const BAR_Y = 14
const BAR_H = 24
const MINUTE = 60_000
/** A quarter hour: the light tick under a thumb, where the phone can give one. */
const QUARTER = 15 * MINUTE

/*
 * THE STRIP IS DRAWN THREE SCREENS WIDE AND SLID, NOT REDRAWN.
 *
 * 29 Oct: "the ruler doesn't follow the finger smoothly, sometimes doesn't
 * move at all, and the map shadows lag or jump." Every move used to send the
 * new time up through the whole app (the plan, the map, the shadows) and the
 * ruler only moved when that came back down: a busy frame was a frozen ruler.
 * Now the finger moves the drawing directly (a transform, in the same frame),
 * the time on the label is written straight into it, and the app hears the
 * new time at most once a frame, as a transition it may interrupt. The strip
 * is redrawn round the new time only when the drag has run a screen's width.
 */
const SPAN = 3

/* After a flick, the ruler coasts and slows like a scroll wheel: velocity falls by e every 325 ms. */
const COAST_MS = 325
const COAST_FROM_PX_PER_MS = 0.15
const COAST_STOP_PX_PER_MS = 0.01

/* yyyy-mm-dd and HH:MM at the venue, for the jump field: the input's own format, always 24 hour. */
function venueParts(at: Date, timeZone: string): { date: string; time: string } {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
  return { date, time: formatClock(at, timeZone, 24) }
}

/** While the ruler is held or coasting, the plan is told the time at most this often (ms); the shadows follow every frame. */
export const SCRUB_COMMIT_MS = 250

export function TimeBar({ at, lat, lon, timeZone, moon, onAt, onReset, onHoldReset }: TimeBarProps) {
  /* The ↺: a tap is Back to now, a hold the shoot window; the first tap shows that once. */
  const holdTimer = useRef<number | null>(null)
  const held = useRef(false)
  const [hint, setHint] = useState(false)
  const holdStart = () => {
    if (onHoldReset === undefined) return
    held.current = false
    holdTimer.current = window.setTimeout(() => {
      held.current = true
      holdTimer.current = null
      onHoldReset()
    }, HOLD_MS)
  }
  const holdEnd = () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    holdTimer.current = null
  }
  const showHintOnce = () => {
    if (onHoldReset === undefined) return
    try {
      if (localStorage.getItem(HINT_KEY) !== null) return
      localStorage.setItem(HINT_KEY, '1')
    } catch {
      return
    }
    setHint(true)
    window.setTimeout(() => setHint(false), 4000)
  }
  const strip = useRef<HTMLDivElement>(null)
  const drawing = useRef<SVGGElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState(360)
  useEffect(() => {
    const el = strip.current
    if (el === null || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setWidth(Math.max(120, Math.round(entry.contentRect.width)))
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  /* The time the wide drawing is centred on. Follows `at` except while the finger (or a coast) has the ruler. */
  const [anchor, setAnchor] = useState(at)
  const busy = useRef(false)
  const live = useRef(at.getTime())
  /* The last time this bar sent up: a different `at` coming down is someone else's (the date field, the arrow, a jump). */
  const sentAt = useRef(at.getTime())
  /* The coast after a flick: its animation frame, or 0. */
  const coast = useRef(0)
  useEffect(() => {
    if (busy.current) {
      if (Math.abs(at.getTime() - sentAt.current) < 60_000) return
      /* Set from elsewhere mid-coast: the coast stops, the new time stands (29 Oct: a coast overwrote a picked time). */
      if (coast.current !== 0) cancelAnimationFrame(coast.current)
      coast.current = 0
      busy.current = false
    }
    live.current = at.getTime()
    setAnchor(at)
  }, [at])

  const model = useMemo(
    () => timeBarModel({ at: anchor, width: width * SPAN, height: HEIGHT, lat, lon, timeZone, moon, minutesAcross: MINUTES_ACROSS * SPAN }),
    [anchor, width, lat, lon, timeZone, moon],
  )
  const pxPerMs = width / (MINUTES_ACROSS * MINUTE)
  /* Read by the handlers, which outlive the render they were made in. */
  const anchorAt = useRef(anchor.getTime())
  const slideX = (from: number, t: number) => (-width * (SPAN - 1)) / 2 + (from - t) * pxPerMs
  const slideFrom = (from: number, t: number) => `translate(${slideX(from, t)} 0)`
  const slide = (t: number) => slideFrom(anchorAt.current, t)
  /* SIMPLE-8b, 1.2: the hour labels the strip's edges would cut are hidden while they would be cut (labelFits). */
  const fitLabels = (t: number) => {
    const g = drawing.current
    if (g === null) return
    const dx = slideX(anchorAt.current, t)
    for (const el of g.querySelectorAll<SVGTextElement>('text[data-tick-x]')) {
      const fits = labelFits(Number(el.dataset.tickX) + dx, el.textContent ?? '', width)
      el.style.visibility = fits ? '' : 'hidden'
    }
  }
  /* A redraw round a new anchor puts the drawing back under the live time, whatever React thinks it last wrote. */
  useLayoutEffect(() => {
    anchorAt.current = anchor.getTime()
    drawing.current?.setAttribute('transform', slide(live.current))
    fitLabels(live.current)
  })

  /* ------------------------------------------------- the ruler, by hand */
  const sent = useRef(0)
  /* When the plan was last told the time (performance.now()). */
  const committed = useRef(0)
  const quarter = useRef(Math.floor(at.getTime() / QUARTER))
  /** Puts the ruler at a time: the drawing slid, the label rewritten, the app told once a frame. */
  const show = (t: number) => {
    live.current = t
    const g = drawing.current
    if (g !== null) g.setAttribute('transform', slide(t))
    fitLabels(t)
    if (label.current !== null) label.current.textContent = venueAndYours(new Date(t), timeZone)
    /* The same time to whatever follows the needle in the same frame: the shadows (src/lib/liveTime.ts). */
    publishLiveTime(t)
    /* The needle's time as drawn, for scripts/measure-timebar.mjs. */
    if (strip.current !== null) strip.current.dataset.live = String(Math.round(t))
    const q = Math.floor(t / QUARTER)
    if (q !== quarter.current) {
      quarter.current = q
      /* A light tick on each quarter hour. No API for it on an iPhone; elsewhere, 4 ms. */
      ;(navigator as Navigator & { vibrate?: (ms: number) => boolean }).vibrate?.(4)
    }
    if (sent.current === 0) {
      /*
       * NOT EVERY MINUTE WHILE THE FINGER MOVES (Batch TRUTH, Section 5: 32 fps
       * at 4x slowdown, the plan rendering each minute). The shadows and the
       * sun follow the needle every frame on their own (publishLiveTime); the
       * plan hears the time at most every SCRUB_COMMIT_MS while the ruler is
       * held or coasting, and at once when it stops (finish).
       */
      const tick = () => {
        if (busy.current && performance.now() - committed.current < SCRUB_COMMIT_MS) {
          sent.current = requestAnimationFrame(tick)
          return
        }
        sent.current = 0
        committed.current = performance.now()
        const next = new Date(Math.round(live.current / MINUTE) * MINUTE)
        sentAt.current = next.getTime()
        startTransition(() => onAt(next))
      }
      sent.current = requestAnimationFrame(tick)
    }
    /* A screen's width from the drawing's centre: redraw round here. */
    if (Math.abs(t - anchorAt.current) * pxPerMs > width * 0.9) setAnchor(new Date(t))
  }

  const stopCoast = () => {
    if (coast.current !== 0) cancelAnimationFrame(coast.current)
    coast.current = 0
  }
  /*
   * A TIME SET HERE BY HAND (the date field, the arrow back, the keys) WINS.
   * The coast stops and its last frame's time, not yet sent, is dropped:
   * otherwise it arrived after the picked time and replaced it (29 Oct, the
   * gate's thumb drags, twice).
   */
  const takeOver = (next: Date) => {
    stopCoast()
    if (sent.current !== 0) cancelAnimationFrame(sent.current)
    sent.current = 0
    busy.current = false
    drag.current = null
    live.current = next.getTime()
    sentAt.current = next.getTime()
    onAt(next)
  }
  useEffect(() => () => stopCoast(), [])

  const drag = useRef<{ x: number; y: number; t0: number; mine: boolean; samples: [number, number][] } | null>(null)

  const finish = () => {
    busy.current = false
    if (sent.current !== 0) cancelAnimationFrame(sent.current)
    sent.current = 0
    const final = new Date(Math.round(live.current / MINUTE) * MINUTE)
    sentAt.current = final.getTime()
    onAt(final)
    setAnchor(final)
  }

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    stopCoast()
    drag.current = { x: event.clientX, y: event.clientY, t0: live.current, mine: false, samples: [[event.timeStamp, event.clientX]] }
  }
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d === null) return
    const dx = event.clientX - d.x
    if (!d.mine) {
      /* Sideways is the ruler's, up or down the sheet's, decided once on the first 8 px (src/core/sheetMotion.ts). */
      const axis = dragAxis(dx, event.clientY - d.y, VERTICAL_SLOP_ON_SIDEWAYS_PX)
      if (axis === null) return
      if (axis === 'y' || (gestureOwner() !== null && gestureOwner() !== 'scrub') || !claimGesture('scrub')) {
        drag.current = null
        return
      }
      d.mine = true
      busy.current = true
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        /* Nothing to capture for a synthetic pointer. */
      }
    }
    event.stopPropagation()
    d.samples.push([event.timeStamp, event.clientX])
    if (d.samples.length > 12) d.samples.shift()
    show(d.t0 + minutesForDrag(dx, width) * MINUTE)
  }
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    drag.current = null
    if (d === null) return
    if (!d.mine) {
      /* A tap: jump to the time under the finger. */
      const box = event.currentTarget.getBoundingClientRect()
      const offset = event.clientX - (box.left + box.width / 2)
      const next = new Date(Math.round((live.current + minutesForDrag(-offset, width) * MINUTE) / MINUTE) * MINUTE)
      live.current = next.getTime()
      onAt(next)
      return
    }
    const v = releaseVelocity(d.samples)
    if (Math.abs(v) < COAST_FROM_PX_PER_MS) {
      finish()
      return
    }
    /* Coast: the ruler keeps going the way it was flicked and slows to a stop. */
    let speed = v
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(48, now - last)
      last = now
      speed *= Math.exp(-dt / COAST_MS)
      show(live.current + minutesForDrag(speed * dt, width) * MINUTE)
      if (Math.abs(speed) < COAST_STOP_PX_PER_MS) {
        coast.current = 0
        finish()
        return
      }
      coast.current = requestAnimationFrame(step)
    }
    coast.current = requestAnimationFrame(step)
  }
  const onPointerCancel = () => {
    const d = drag.current
    drag.current = null
    if (d?.mine) finish()
  }

  /* With the moon on: where it is at the needle, drawn at its phase, and the moon in one line under the bar (29 Oct). */
  const moonNow = useMemo(() => (moon ? getMoonArc(at, lat, lon) : null), [moon, at, lat, lon])
  const moonY = moonNow === null ? null : HEIGHT - ((Math.max(ALTITUDE_RANGE[0], Math.min(ALTITUDE_RANGE[1], moonNow.altitude)) - ALTITUDE_RANGE[0]) / (ALTITUDE_RANGE[1] - ALTITUDE_RANGE[0])) * HEIGHT
  const moonLit = moonNow === null ? null : moonLitPath(moonNow.phase, 14)

  const parts = venueParts(at, timeZone)
  const day = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }).format(at)
  /* Batch Flow, Section 7 (board D_TimeBar): the light at the moment, in a word, after the day. */
  const light = lightWord(getPosition(at, lat, lon).altitude, getPosition(at, lat, lon).azimuth)
  const fullWidth = width * SPAN
  /*
   * NOW → LATER, THE PAST DIMMED (SIMPLE-8b, 1.2), as on the Weather map's
   * bar: the light before this minute is shaded, and a thin line marks now.
   * Layout only: where now falls on the strip, from the strip's own scale.
   */
  const realNow = useNow(60_000)
  const firstX = model.bands[0]?.x0 ?? 0
  const lastX = model.bands[model.bands.length - 1]?.x1 ?? fullWidth
  const nowX = Math.max(firstX, Math.min(lastX, fullWidth / 2 + (realNow.getTime() - anchor.getTime()) * pxPerMs))

  return (
    <div className="tbar">
      <div className="tbar__head">
        {/* The date row: a tap jumps to a moment, a drag up or down moves the sheet (BottomSheet.tsx). */}
        <label className="tbar__when" data-sheet-drag>
          <span className="tbar__day">
            {day} · {light}
          </span>
          <span ref={label} className="tbar__time num">
            {venueAndYours(at, timeZone)}
          </span>
          {/* The real control, over the text: tap the time to jump to any moment. */}
          <input
            className="tbar__jump"
            type="datetime-local"
            aria-label="Jump to a date and time"
            value={`${parts.date}T${parts.time}`}
            onChange={(event) => {
              const [date, time] = event.target.value.split('T')
              if (date === undefined || time === undefined) return
              const next = zonedTimeToUtc(date, time.slice(0, 5), timeZone)
              if (next !== null) takeOver(next)
            }}
          />
        </label>
        {hint ? (
          <span className="tbar__hint" role="status">
            Hold Now: the shoot window
          </span>
        ) : null}
        <button
          type="button"
          className="tbar__reset"
          onPointerDown={holdStart}
          onPointerUp={holdEnd}
          onPointerLeave={holdEnd}
          onPointerCancel={holdEnd}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => {
            stopCoast()
            busy.current = false
            if (held.current) {
              held.current = false
              return
            }
            onReset()
            showHintOnce()
          }}
          aria-label={onHoldReset === undefined ? 'Back to now: the venue, north up, the current time' : 'Back to now: the venue, north up, the current time. Hold for the shoot window'}
        >
          {/* Batch Flow, Section 7: a white "Now" pill; no ↺ beside it. */}
          Now
        </button>
      </div>

      <div
        ref={strip}
        className="tbar__strip"
        data-sideways
        role="slider"
        aria-label="Time of day. Drag sideways to move through it, or tap a time."
        aria-valuetext={venueAndYours(at, timeZone)}
        aria-valuenow={at.getTime()}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') takeOver(new Date(live.current + QUARTER))
          if (event.key === 'ArrowLeft') takeOver(new Date(live.current - QUARTER))
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <svg width={width} height={HEIGHT + 18} aria-hidden="true">
          <g ref={drawing} transform={slideFrom(anchor.getTime(), at.getTime())}>
            {/* Batch Flow, Section 7: one rounded bar coloured by the light, day blue to night navy, never black. */}
            <clipPath id="tbarRound">
              <rect x={model.bands[0]?.x0 ?? 0} y={BAR_Y} width={Math.max(1, (model.bands[model.bands.length - 1]?.x1 ?? fullWidth) - (model.bands[0]?.x0 ?? 0))} height={BAR_H} rx={BAR_H / 2} />
            </clipPath>
            {model.bands.map((b) => (
              <rect key={`${b.band}-${b.x0}`} className={`curve__band curve__band--${b.band}`} x={b.x0} y={BAR_Y} width={Math.max(0, b.x1 - b.x0)} height={BAR_H} clipPath="url(#tbarRound)" />
            ))}
            {nowX > firstX ? <rect className="tbar__past" data-past x={firstX} y={BAR_Y} width={nowX - firstX} height={BAR_H} clipPath="url(#tbarRound)" /> : null}
            {nowX > firstX && nowX < lastX ? <line className="tbar__nowline" data-now-line x1={nowX} x2={nowX} y1={BAR_Y - 3} y2={BAR_Y + BAR_H + 3} /> : null}
            <line className="tbar__horizon" x1={0} x2={fullWidth} y1={model.horizonY} y2={model.horizonY} />
            {model.moonPath === null ? null : <path className="tbar__moon" d={model.moonPath} />}
            <path className="tbar__sun" d={model.sunPath} />
            {model.marks.map((m) => (
              <g key={`${m.body}-${m.kind}-${Math.round(m.x)}`} className={`tbar__mark tbar__mark--${m.body}`} transform={`translate(${m.x} ${model.horizonY})`}>
                <circle r={4} />
                <path d={m.kind === 'rise' ? 'M0 -5 V-12 M-3 -9 L0 -12 L3 -9' : 'M0 5 V12 M-3 9 L0 12 L3 9'} />
              </g>
            ))}
            {model.ticks.map((t) => (
              <g key={t.x} className="tbar__tick">
                <line x1={t.x} x2={t.x} y1={HEIGHT} y2={HEIGHT + (t.major ? 7 : 4)} />
                {t.label === null ? null : (
                  <text x={t.x} y={HEIGHT + 17} textAnchor="middle" data-tick-x={t.x} style={labelFits(t.x + slideX(anchor.getTime(), at.getTime()), t.label, width) ? undefined : { visibility: 'hidden' }}>
                    {t.label}
                  </text>
                )}
              </g>
            ))}
          </g>
          {/* Batch Flow, Section 7: a white thumb on the bar. */}
          <rect className="tbar__needle tbar__thumb" x={width / 2 - 5} y={BAR_Y - 6} width={10} height={BAR_H + 12} rx={5} />
          {moonNow === null || moonY === null ? null : (
            <g className="tbar__moonhere" transform={`translate(${width / 2 - 7} ${moonY - 7})`}>
              <circle cx={7} cy={7} r={6} className="calm__dark" />
              {moonLit === null ? null : <path d={moonLit} className="calm__lit" />}
            </g>
          )}
        </svg>
      </div>
      {moonNow === null ? null : <p className="tbar__moonline num">{moonLine(moonNow, at, (t) => formatClock(t, timeZone))}</p>}
    </div>
  )
}

/** The light in a word (board D_TimeBar): day, golden hour, sunset or sunrise glow, blue hour, night. */
function lightWord(altDeg: number, azDeg: number): string {
  const evening = azDeg > 180
  if (altDeg >= 6) return 'day'
  if (altDeg >= 0) return 'golden hour'
  if (altDeg >= -4) return evening ? 'sunset glow' : 'dawn glow'
  if (altDeg >= -6) return 'blue hour'
  return 'night'
}
