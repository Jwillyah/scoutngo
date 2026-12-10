import { useId, useMemo } from 'react'
import { bandWordLines, tideCurveModel, timeAtFraction } from '../core/tideCurve.ts'
import type { TideSample } from '../core/tide.ts'
import { formatShortClock, formatShortHour } from '../core/timezone.ts'
import { TideFade } from './TideFade.tsx'
import '../styles/tapin.css'

/*
 * THE ONE TIDE CURVE (Batch SIMPLE-2, Section 1). Pure: it draws the samples
 * it is given and fetches nothing. The geometry is src/core/tideCurve.ts, so
 * the Surf strip, the Fish chart and the Tide page cannot disagree about the
 * water.
 *
 *   strip  thin: the line and a now dot (under the Surf bars)
 *   chart  the line, a shaded window band, the turn's marker and time (Fish)
 *   page   the line, a now line, the next turn's marker and time, the axis
 */
export type TideCurveVariant = 'strip' | 'chart' | 'page'

const SIZE: Record<TideCurveVariant, { h: number; padTop: number; padBottom: number; axis: number }> = {
  strip: { h: 40, padTop: 4, padBottom: 4, axis: 0 },
  chart: { h: 150, padTop: 40, padBottom: 30, axis: 18 },
  page: { h: 170, padTop: 26, padBottom: 30, axis: 18 },
}
const W = 330
const CHAR_PX = 6.6
/* SIMPLE-8b, 1.12: the band's words inside it on the Tide page: the last line's baseline this far above the plot's foot (the sunrise and sunset words sit at 10), the lines this far apart, and kept right of the scale's numbers. */
const BAND_WORDS_FOOT = 24
const BAND_LINE_PX = 13
const BAND_WORDS_LEFT = 24

export interface TideCurveProps {
  variant: TideCurveVariant
  curve: readonly TideSample[]
  from: Date
  to: Date
  timeZone: string
  now?: Date | null
  /** Highs and lows to mark; `label` is the words beside the dot ("low 5:48p"), or the time alone when none. */
  marks?: readonly { at: Date; kind: 'high' | 'low'; label?: string }[]
  /** Night to shade (the Tide page, src/core/tideCurve.ts nightSpans). */
  nights?: readonly { from: Date; to: Date }[]
  /** Only the ticks strictly inside the window (the Tide page: four in its 24 hours). */
  ticksInside?: boolean
  /** The window to shade (Fish: the best window), with its words above it. */
  band?: { from: Date; to: Date; label?: string } | null
  /** SIMPLE-8, 4.10: the foot scale down the left (the Tide page). */
  scale?: boolean
  /** SIMPLE-8, 4.10: sunrise and sunset ticked on the axis (src/core/tideDay.ts sunEventsIn). */
  suns?: readonly { kind: 'sunrise' | 'sunset'; at: Date }[]
  /** A finger on the curve (the Tide page): the time under it, and the callbacks. */
  scrubAt?: Date | null
  onScrub?: (at: Date) => void
  onRelease?: () => void
  label?: string
}

export function TideCurve({ variant, curve, from, to, timeZone, now = null, marks = [], band = null, nights, ticksInside = false, scale = false, suns, scrubAt = null, onScrub, onRelease, label }: TideCurveProps) {
  const size = SIZE[variant]
  const fade = `tfade${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const model = useMemo(
    () => tideCurveModel({ curve, from, to, now, marks, band, nights, ticksInside, suns, timeZone, width: W, height: size.h, padTop: size.padTop, padBottom: size.padBottom, axisRoom: size.axis }),
    [curve, from, to, now, marks, band, nights, ticksInside, suns, timeZone, size.h, size.padTop, size.padBottom, size.axis],
  )
  if (model === null) return <p className="tcurve__none">The tide curve does not reach this window.</p>
  const scrubX = scrubAt === null ? null : ((scrubAt.getTime() - model.from) / Math.max(1, model.to - model.from)) * W
  const at = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onScrub?.(timeAtFraction(from, to, (e.clientX - r.left) / Math.max(1, r.width)))
  }
  const scrubbing = onScrub !== undefined
  /* The "now" word goes left of its line when a turn's words are about to sit on it. */
  const nowLeft = model.now !== null && model.now.x >= 34 && model.marks.some((m) => m.x > model.now!.x - 12 && m.x - 48 < model.now!.x + 40)
  const clampX = (x: number, chars: number) => Math.min(W - (chars * CHAR_PX) / 2, Math.max((chars * CHAR_PX) / 2, x))
  /* Addendum 3, D3: every turn is labelled with its time and height now, wider words; the "now" word is left out where it would sit on one (the now line still marks it). */
  const nowX = model.now === null ? 0 : nowLeft ? model.now.x - 8 - 3 * CHAR_PX : Math.min(W - 24, model.now.x + 8) + 1.5 * CHAR_PX
  const nowWordHit =
    model.now !== null &&
    model.marks.some((m) => {
      const words = marks.find((x) => x.at.getTime() === m.at.getTime())?.label ?? formatShortClock(m.at, timeZone)
      const cx = clampX(m.x, words.length)
      const ty = m.kind === 'low' ? m.y + 20 : m.y - 11
      return Math.abs(cx - nowX) < ((words.length + 3) * CHAR_PX) / 2 + 2 && Math.abs(ty - (size.padTop - 2)) < 14
    })
  /*
   * SIMPLE-8b, 1.12 (10 Dec 8:47 AM: "clean surf 8a–12p" sat on "7:57a ·
   * 3.7 ft" and the scale's "4"). On the Tide page the band's words go INSIDE
   * the band, at its foot: the kind on one line, the times under it, above
   * the sunrise and sunset words, so they are below every high's words and
   * clear of the scale's numbers at the left (BAND_WORDS_LEFT). Elsewhere
   * (the Fish chart) they stay above the band.
   */
  const inside = variant === 'page' && model.band !== null && band?.label !== undefined
  const bandLines = band?.label === undefined ? [] : inside ? bandWordLines(band.label) : [band.label]
  const bandChars = Math.max(0, ...bandLines.map((l) => l.length))
  const bandX = model.band === null ? 0 : Math.max(inside && scale ? BAND_WORDS_LEFT + (bandChars * CHAR_PX) / 2 : 0, clampX((model.band.x0 + model.band.x1) / 2, bandChars))
  const bandY = (k: number) => (inside ? model.plotBottom - BAND_WORDS_FOOT - (bandLines.length - 1 - k) * BAND_LINE_PX : size.padTop - 12)
  /* SIMPLE-8, 4.10: nor where the band's words ("clean surf 7–10a") sit over it; the dashed line still marks now. */
  const bandWordHit =
    !inside &&
    model.now !== null &&
    model.band !== null &&
    band?.label !== undefined &&
    Math.abs(bandX - nowX) < ((band.label.length + 3) * CHAR_PX) / 2 + 2
  return (
    <svg
      className={`tcurve tcurve--${variant} dtide__curve`}
      viewBox={`0 0 ${W} ${size.h}`}
      role="img"
      aria-label={label ?? 'The water level, with now and the next turn marked.'}
      data-tide-curve={variant}
      {...(scrubbing ? { 'data-sideways': true } : {})}
      style={scrubbing ? { touchAction: 'pan-y' } : undefined}
      onPointerDown={
        scrubbing
          ? (e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              at(e)
            }
          : undefined
      }
      onPointerMove={scrubbing ? (e) => (e.buttons > 0 || e.pointerType === 'touch' ? at(e) : undefined) : undefined}
      onPointerUp={scrubbing ? onRelease : undefined}
      onPointerCancel={scrubbing ? onRelease : undefined}
    >
      {model.nights.map((n) => (
        <rect key={n.x0} className="tcurve__night dtide__night" x={n.x0} y={0} width={n.x1 - n.x0} height={model.plotBottom} data-tide-night />
      ))}
      {model.band === null ? null : (
        <>
          <rect className="tcurve__band" x={model.band.x0} y={size.padTop - 6} width={model.band.x1 - model.band.x0} height={model.plotBottom - size.padTop + 6} rx={6} data-tide-band />
          {bandLines.map((line, k) => (
            <text key={k} className={`tcurve__bandt${inside ? ' tcurve__bandt--in' : ''}`} x={bandX} y={bandY(k)} textAnchor="middle" data-band-words={k}>
              {line}
            </text>
          ))}
        </>
      )}
      {/* SIMPLE-8, 4.10: the foot scale, a faint rule at each whole foot with its number at the left. */}
      {scale
        ? model.feet.map((f, k) => (
            <g key={f.feet} className="tcurve__scale" data-tide-scale={f.feet}>
              <line x1={0} x2={W} y1={f.y} y2={f.y} />
              <text x={1} y={f.y - 3}>
                {k === 0 ? `${f.feet} ft` : f.feet}
              </text>
            </g>
          ))
        : null}
      {/* SIMPLE-8, 3.2: a thin line over a faint fade (src/components/TideFade.tsx), never a bold fill. */}
      {variant === 'strip' ? null : <TideFade id={fade} />}
      {variant === 'strip' ? null : <path className="tcurve__area" d={model.area} fill={`url(#${fade})`} />}
      <path className="tcurve__line" d={model.path} />
      {variant === 'page' && model.now !== null ? (
        <g data-now>
          <line className="tcurve__nowline" x1={model.now.x} x2={model.now.x} y1={size.padTop - 10} y2={model.plotBottom} />
          {nowWordHit || bandWordHit ? null : (
            <text className="tcurve__nowt" x={nowLeft ? model.now.x - 8 : Math.min(W - 24, model.now.x + 8)} y={size.padTop - 2} textAnchor={nowLeft ? 'end' : 'start'}>
              now
            </text>
          )}
        </g>
      ) : null}
      {variant !== 'page' && model.now !== null ? <circle className="tcurve__nowdot" cx={model.now.x} cy={model.now.y} r={variant === 'strip' ? 4 : 5} data-now /> : null}
      {variant === 'strip'
        ? null
        : model.marks.map((m) => {
            const words = marks.find((x) => x.at.getTime() === m.at.getTime())?.label ?? formatShortClock(m.at, timeZone)
            return (
              <g key={m.at.getTime()} className={`tcurve__mark tcurve__mark--${m.kind}`} data-tide-mark={m.kind}>
                <circle cx={m.x} cy={m.y} r={3.5} />
                <text x={clampX(m.x, words.length)} y={m.kind === 'low' ? m.y + 20 : m.y - 11} textAnchor="middle">
                  {words}
                </text>
              </g>
            )
          })}
      {/* SIMPLE-8, 4.10: sunrise and sunset ticked on the axis, the word above where no turn's words are near. */}
      {model.suns.map((sn) => {
        const crowded = model.marks.some((m) => Math.abs(m.x - sn.x) < 44 && m.kind === 'low')
        return (
          <g key={sn.at.getTime()} className={`tcurve__sun tcurve__sun--${sn.kind}`} data-tide-sun={sn.kind}>
            <line x1={sn.x} x2={sn.x} y1={model.plotBottom - 7} y2={model.plotBottom} />
            {crowded ? null : (
              <text x={clampX(sn.x, sn.kind.length)} y={model.plotBottom - 10} textAnchor="middle">
                {sn.kind}
              </text>
            )}
          </g>
        )
      })}
      {scrubX === null ? null : <line className="dtide__scrub" x1={scrubX} x2={scrubX} y1={0} y2={model.plotBottom} data-scrub />}
      {variant === 'strip'
        ? null
        : model.ticks.map((t, k) => (
            <text key={t.at.getTime()} className="tcurve__tick" x={t.x} y={size.h - 3} textAnchor={k === 0 && t.x < 14 ? 'start' : k === model.ticks.length - 1 && t.x > W - 14 ? 'end' : 'middle'}>
              {formatShortHour(t.at, timeZone)}
            </text>
          ))}
    </svg>
  )
}
