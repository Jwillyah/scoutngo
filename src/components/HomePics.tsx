import { useId, type ReactNode } from 'react'
import '../styles/surf-quality.css'
import '../styles/tapin.css'
import { TideFade } from './TideFade.tsx'
import type { MomentKind } from '../core/homeTiles.ts'
import { placeTicks, tickWidth } from '../core/tileTicks.ts'

/*
 * THE HOME TILES' MINI PICTURES (Batch SIMPLE-3, Section 2.1; mockup
 * Home_Visual, approved). Each tile's lower half: a live picture of the
 * number above it, drawn from data TileHome already worked out, never a
 * value of its own. Every picture is an SVG that stretches to the tile
 * (preserveAspectRatio none, strokes that do not scale) with its words in
 * HTML on a row under it, so a word is never squashed with the drawing.
 * The words go first when a tile is short (src/styles/home-tiles.css),
 * then the drawing shrinks; the picture itself never disappears once
 * drawn (S0's rule): a part shown keeps its picture.
 *
 * x along every picture is a share of its span, 0 to 1.
 */

export interface Tick {
  /** 0 to 1 across the picture. */
  x: number
  text: string
  tone?: 'now' | 'event' | 'tide' | 'moon'
}

const W = 160
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/**
 * The words under a picture, each at its own x, the ends inside the row.
 * Batch SIMPLE-4, Section 5.7: where each goes is src/core/tileTicks.ts
 * placeTicks, so two words never sit on each other ("now" on "12:01p"): one
 * moves clear, or goes. `left` is the box's left edge.
 */
export function Ticks({ ticks }: { ticks: readonly Tick[] }) {
  return (
    <span className="hpic__ticks">
      {placeTicks(ticks).map(({ tick: t, left }, i) => {
        /* SIMPLE-8c, 0 (the Drone tile's "7p" at its right end, largest text): a word placed against the row's end is held by its right edge, so text wider than placeTicks' 12 px estimate grows leftward, not past the picture's edge. */
        const atEnd = left > 0 && left + tickWidth(t.text) >= 1 - 0.001
        return (
          <span key={`${i}${t.text}`} className={`hpic__tick${t.tone === undefined ? '' : ` hpic__tick--${t.tone}`}`} data-anchor={atEnd ? 'end' : 'start'} style={{ left: atEnd ? '100%' : `${(left * 100).toFixed(1)}%` }}>
            {t.text}
          </span>
        )
      })}
    </span>
  )
}

function Frame({ kind, children, ticks, top, topClass, data }: { kind: string; children: ReactNode; ticks: readonly Tick[]; top?: ReactNode; topClass?: string; data?: Record<string, string> }) {
  return (
    <span className={`hpic hpic--frame hpic--${kind}`} aria-hidden="true" {...data}>
      {top === undefined ? null : <span className={`hpic__top${topClass === undefined ? '' : ` ${topClass}`}`}>{top}</span>}
      <span className="hpic__draw">{children}</span>
      {ticks.length === 0 ? null : <Ticks ticks={ticks} />}
    </span>
  )
}

/* ------------------------------------------------------------- sky */

/**
 * The sun's arc for the day of the call, sunrise at the left, sunset at the
 * right: the sun where it is now when it is up (by the clock along the
 * day), the event's end of the arc marked; a cloud band over it saying the
 * cover now and when it changes. Warm when the call is Likely or Possible.
 */
export function SkyPic({ nowShare, eventShare, lit, band, nowText }: { nowShare: number | null; eventShare: number; lit: boolean; band: string | null; nowText: string | null }) {
  const arcY = (s: number) => 34 - Math.sin(clamp01(s) * Math.PI) * 28
  /*
   * SIMPLE-8d-2, 5 (14 Dec: "the Sky tile says sunrise once"). The tile's line
   * says the event and its time ("sunset 5:05p · look WSW") and the arc's end
   * said the time again under its dot. The line says it; the dot marks it on
   * the arc, and the row under the arc keeps "now" alone.
   */
  const ticks: Tick[] = nowShare === null || nowText === null ? [] : [{ x: nowShare, text: nowText, tone: 'now' as const }]
  return (
    <Frame kind="sky" ticks={ticks} top={band === null ? undefined : <span className="hpic__band">{band}</span>} data={{ 'data-sky-art': lit ? 'lit' : 'muted' }}>
      <svg className={`hpic__svg${lit ? ' hpic--lit' : ''}`} viewBox={`0 0 ${W} 40`} preserveAspectRatio="none">
        <path d="M2 34 Q80 -22 158 34" className="hpic__arc" />
        <line x1="0" x2={W} y1="35" y2="35" className="hpic__horizon" />
        <circle cx={2 + eventShare * 156} cy={arcY(eventShare)} r="4" className="hpic__event" />
        {nowShare === null ? null : <circle cx={2 + nowShare * 156} cy={arcY(nowShare)} r="5" className="hpic__sun" />}
      </svg>
    </Frame>
  )
}

/* ------------------------------------------------------------- bars */

/**
 * Bars, an hour each, the value up; `on` hours bright; a dashed limit with its words; the window outlined over the bars with its words; `now` a line at
 * that share. A missing hour has no bar, never a zero one.
 */
export function BarsPic({ values, floor, tone, limit = null, limitText = null, window = null, ticks, scale = null, note = null, keys = [], now = null }: { values: readonly { v: number | null; on: boolean; tone?: string }[]; floor: number; tone: 'surf' | 'drone'; limit?: number | null; limitText?: string | null; window?: { from: number; to: number; text: string } | null; ticks: readonly Tick[]; scale?: { top: number; label: string } | null; note?: string | null; keys?: readonly { step: number; word: string }[]; now?: number | null }) {
  /* Addendum 3, D1.1: with a scale, the bars are drawn against its top and its one label says it ("2 ft"), on the row above the bars (SIMPLE-8, 1.1). */
  const top = scale !== null ? scale.top : Math.max(floor, limit ?? 0, ...values.map((x) => x.v ?? 0)) * 1.12
  const w = W / Math.max(1, values.length)
  const y = (v: number) => 40 - (v / top) * 40
  /*
   * SIMPLE-7b, item 2 (8 Dec, 7:56 AM: "2 ft" over "clean" at the tile's
   * right edge): the window's words ("clean → 5p") on a row of their own
   * ABOVE the drawing, at the window's start and held inside the row (the
   * shift by its own share), never on the time words under the bars.
   *
   * SIMPLE-8, 1.1 (8 Dec 3:42 PM: "3 ft" printed on the Surf tile's bars, the
   * Drone tile's "10 kt" on its bars). The one height label sat inside the
   * drawing, top left, over the first bars whenever they were tall, which is
   * always (the scale's top is the tallest hour's). It goes first on that row
   * above the drawing, every bar chart's, and the window's words take the rest
   * of the row after it, so the two never meet and neither is on a bar.
   */
  /*
   * SIMPLE-8 (9 Dec, after 1.1: the Drone tile's "limit 23" printed over its
   * bars at 390 x 844): the limit's words sat in the drawing beside the dashed
   * line, and with the line near the top they covered the tallest hours. They
   * go on the same row above the drawing, at its right end, in the line's
   * colour: the dashed line alone marks the height. scripts/audit-home-fit.mjs
   * fails any word on a bar.
   */
  const limitWords = limit === null || limitText === null ? null : limitText
  const windowShare = window === null ? 0 : clamp01(window.from)
  /*
   * SIMPLE-8b, 1.10 (9 Dec: "2 ft" floated far above flat bars, and the bars
   * began "Thu 7a" with no word that today's light was over). The label is
   * the axis's: on the Surf chart a faint line across the drawing at the
   * scale's top, the label sitting on it (the Drone chart's top has its limit
   * line). `note` ("tomorrow") follows the label on the same row.
   */
  const topRow =
    scale === null && window === null && limitWords === null && note === null && keys.length === 0 ? undefined : (
      <>
        {scale === null ? null : (
          <span className="hpic__scale num" data-scale>
            {scale.label}
          </span>
        )}
        {note === null ? null : (
          <span className="hpic__note" data-bars-note>
            {note}
          </span>
        )}
        {window === null ? null : (
          <span className="hpic__toprest">
            <span className="hpic__windowt" data-window-words style={{ left: `${(windowShare * 100).toFixed(1)}%`, transform: `translateX(-${(windowShare * 100).toFixed(1)}%)` }}>
              {window.text}
            </span>
          </span>
        )}
        {limitWords === null ? null : (
          <span className="hpic__limitt num" data-limit-words>
            {limitWords}
          </span>
        )}
        {/* SIMPLE-8d-2, 5 ("the surf bars get a key"): the colours on the bars, each with the Surf page legend's word, at the row's right end. */}
        {keys.length === 0 ? null : (
          <span className="hpic__keys" data-bars-key>
            {keys.map((k) => (
              <span key={k.step} className="hpic__key" data-sq={k.step}>
                {k.word}
              </span>
            ))}
          </span>
        )}
      </>
    )
  return (
    <Frame kind={tone} ticks={ticks} top={topRow} topClass="hpic__top--window">
      <svg className={`hpic__svg hpic--bars hpic--${tone}`} viewBox={`0 0 ${W} 40`} preserveAspectRatio="none">
        {scale === null || tone !== 'surf' ? null : <line x1="0" x2={W} y1="0.5" y2="0.5" className="hpic__scaleline" data-axis-line />}
        {limit === null ? null : <line x1="0" x2={W} y1={y(limit)} y2={y(limit)} className="hpic__limit" />}
        {values.map((x, i) =>
          x.v === null ? null : <rect key={i} x={i * w + 1.5} y={40 - Math.max(3, Math.min(1, x.v / top) * 40)} width={Math.max(2, w - 3)} height={Math.max(3, Math.min(1, x.v / top) * 40)} rx="1.5" className={x.tone !== undefined ? `hpic__bar hpic__bar--${x.tone}` : x.on ? 'hpic__bar hpic__bar--on' : 'hpic__bar'} data-tone={x.tone} data-sq={x.tone !== undefined && /^q[1-5]$/.test(x.tone) ? x.tone.slice(1) : undefined} />,
        )}
        {/* POLISH-3b 3: the window OUTLINED over the bars (a teal fill behind Fair's green bars was not seen, 25 Dec 11:40). */}
        {window === null ? null : <rect x={clamp01(window.from) * W + 0.5} y="0.5" width={Math.max(4, (clamp01(window.to) - clamp01(window.from)) * W - 1)} height="39" rx="3" className="hpic__window" data-window />}
        {/* POLISH-3b 3: now, the Surf page's line (src/components/SurfGlass.tsx HourBars). */}
        {now === null ? null : <line x1={clamp01(now) * W} x2={clamp01(now) * W} y1="0" y2="40" className="hpic__now" data-now />}
      </svg>
    </Frame>
  )
}

/* ------------------------------------------------------------- wind */

/** Arrows, now and every 2 h, each pointing where that hour's wind goes, its speed under it, then its hour. */
export function WindPic({ steps }: { steps: readonly { toDeg: number | null; calm: boolean; speed: string | null; at: string; key: number }[] }) {
  return (
    <span className="hpic hpic--arrows" aria-hidden="true">
      {steps.map((s) => (
        <span key={s.key} className="hpic__arrowcell">
          <svg viewBox="0 0 24 24" className="hpic__arrowsvg">
            {s.toDeg === null ? (
              <circle cx="12" cy="12" r={s.calm ? 3 : 0} className="hpic__calm" />
            ) : (
              <g transform={`rotate(${s.toDeg} 12 12)`} data-arrow-deg={Math.round(s.toDeg)}>
                <path d="M12 21V4M6.5 9.5L12 3.5l5.5 6" className="hpic__arrow" />
              </g>
            )}
          </svg>
          <span className="hpic__arrowkt num">{s.speed ?? '—'}</span>
          <span className="hpic__arrowat">{s.at}</span>
        </span>
      ))}
    </span>
  )
}

/* ------------------------------------------------------------- tide */

/** The water over the span as a filled curve, the turns as dots with their times under, the water now a dot. */
export function TidePic({ curve, now, turns }: { curve: readonly { x: number; feet: number }[]; now: { x: number; feet: number } | null; turns: readonly { x: number; feet: number; text: string }[] }) {
  const all = [...curve.map((c) => c.feet), ...turns.map((t) => t.feet)]
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const y = (f: number) => 36 - ((f - lo) / Math.max(0.1, hi - lo)) * 30
  const line = curve.map((c, i) => `${i === 0 ? 'M' : 'L'}${(c.x * W).toFixed(1)} ${y(c.feet).toFixed(1)}`).join(' ')
  const area = curve.length < 2 ? '' : `${line} L${(curve[curve.length - 1].x * W).toFixed(1)} 40 L${(curve[0].x * W).toFixed(1)} 40 Z`
  /* SIMPLE-8, 3.2: the one tide look, a thin line over a faint fade (src/components/TideFade.tsx). */
  const fade = `tfade${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <Frame kind="tide" ticks={turns.map((t) => ({ x: t.x, text: t.text, tone: 'tide' }))} data={{ 'data-tide-curve': 'strip' }}>
      <svg className="hpic__svg" viewBox={`0 0 ${W} 40`} preserveAspectRatio="none">
        <TideFade id={fade} />
        <path d={area} className="hpic__tidearea" fill={`url(#${fade})`} />
        <path d={line} className="hpic__tideline" />
        {turns.map((t) => (
          <circle key={t.x} cx={t.x * W} cy={y(t.feet)} r="3" className="hpic__tideturn" />
        ))}
        {now === null ? null : <circle cx={now.x * W} cy={y(now.feet)} r="4.5" className="hpic__tidenow" data-now />}
      </svg>
    </Frame>
  )
}

/* ------------------------------------------------------------- fish */

/** The next hours as a day bar: the tide's turns as ticks, the moon's rise or set as a tick; a computed window, when there is one, bright. */
export function FishPic({ marks, run, ticks }: { marks: readonly { x: number; kind: 'tide' | 'moon' }[]; run: { from: number; to: number } | null; ticks: readonly Tick[] }) {
  return (
    <Frame kind="fish" ticks={ticks}>
      <svg className="hpic__svg" viewBox={`0 0 ${W} 24`} preserveAspectRatio="none">
        <rect x="0" y="8" width={W} height="8" rx="4" className="hpic__trackbg" />
        {run === null ? null : <rect x={clamp01(run.from) * W} y="8" width={Math.max(4, (clamp01(run.to) - clamp01(run.from)) * W)} height="8" rx="4" className="hpic__run" />}
        {marks.map((m) => (
          <rect key={`${m.kind}${m.x}`} x={clamp01(m.x) * W - 1.5} y="2" width="3" height="20" rx="1.5" className={m.kind === 'tide' ? 'hpic__turn' : 'hpic__moonmark'} />
        ))}
      </svg>
    </Frame>
  )
}

/* ------------------------------------------------------------- the moment's icon */

/** The gold card's small picture, by what the moment is. */
export function MomentIcon({ kind }: { kind: MomentKind }) {
  return (
    <svg className={`hmoment__icon hmoment__icon--${kind}`} viewBox="0 0 32 32" aria-hidden="true" data-moment-icon={kind}>
      {kind === 'glassy' || kind === 'swell' ? (
        <>
          <path d="M3 17c4-6 8-6 12 0s8 6 14-1" className="hmi__wave" />
          <path d="M5 23h22" className="hmi__line" />
        </>
      ) : kind === 'moonrise' ? (
        <>
          <circle cx="16" cy="16" r="11" className="hmi__moon" />
          <circle cx="12" cy="12.5" r="2.6" className="hmi__mare" />
          <circle cx="19.5" cy="18.5" r="3.4" className="hmi__mare" />
          <circle cx="13.5" cy="20.5" r="1.6" className="hmi__mare" />
        </>
      ) : kind === 'sky' ? (
        <>
          <path d="M7 22a9 9 0 0 1 18 0z" className="hmi__sun" />
          <path d="M3 22h26M16 6v3M6.5 10.5l2 2M25.5 10.5l-2 2" className="hmi__line" />
        </>
      ) : kind === 'rain' ? (
        <>
          <path d="M9 18h14a5 5 0 0 0 .5-10 7 7 0 0 0-13.5 1.6A4.3 4.3 0 0 0 9 18z" className="hmi__cloud" />
          <path d="M11 21l-1.5 4M16 21l-1.5 4M21 21l-1.5 4" className="hmi__drop" />
        </>
      ) : kind === 'fog' ? (
        <path d="M5 11h22M3 16h26M6 21h20" className="hmi__line" />
      ) : kind === 'warning' ? (
        <path d="M16 4 29 27H3zM16 12v7M16 22.5v1" className="hmi__line" />
      ) : (
        <path d="M5 16c5-6 13-6 18 0-5 6-13 6-18 0zM23 16l5-4v8z" className="hmi__fish" />
      )}
    </svg>
  )
}
