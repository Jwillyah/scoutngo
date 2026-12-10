import { useMemo } from 'react'
import type { TideExtreme, TideSample } from '../core/tide.ts'
import { nightSpans, tideCurveModel } from '../core/tideCurve.ts'
import { cornerWords, daylightLows, daytimeTurns, type DayMoment, type GoodWindow } from '../core/tideDay.ts'
import { formatClock, formatShortClock, formatShortSpan } from '../core/timezone.ts'
import { LineIcon } from './LineIcons.tsx'
import '../styles/tide-day.css'

/*
 * THE TIDE PAGE'S PARTS (SIMPLE-8, 4.10; boards docs/mockups/tide_C2.png and
 * tide_7day.png): the Good windows card, the high/low list, the Next 7 days
 * button, the source line, and a day's card on the 7-day page with its mini
 * curve. Pure: every word and number comes from src/core/tideDay.ts and the
 * station's table; these only draw them. No emoji: each row's picture is a
 * line icon (src/components/LineIcons.tsx) in its chip.
 */

/** The 30 px rounded chip a row's line icon sits in. */
export function IconChip({ id }: { id: GoodWindow['icon'] }) {
  return (
    <span className="tday__chip" aria-hidden="true">
      <LineIcon id={id} />
    </span>
  )
}

/** GOOD WINDOWS TODAY (or on a day): up to three rows, hidden whole when none applies. */
export function GoodWindowsCard({ windows, timeZone, title }: { windows: readonly GoodWindow[]; timeZone: string; title: string }) {
  if (windows.length === 0) return null
  return (
    <section className="tipage__card tday__card tday__windows" data-tide-windows={windows.length}>
      <p className="tday__eyebrow">{title}</p>
      {windows.map((w) => (
        <div key={w.kind} className="tday__row" data-tide-window={w.kind}>
          <IconChip id={w.icon} />
          <span className="tday__words">
            <b className="tday__head">
              {w.title} · <span className="num">{w.from.getTime() === w.to.getTime() ? formatShortClock(w.from, timeZone) : formatShortSpan(w.from, w.to, timeZone)}</span>
            </b>
            <span className="tday__line">{w.line}</span>
          </span>
        </div>
      ))}
    </section>
  )
}

/** The high/low list: icon chip, Low or High, the time big, the height small. */
export function TurnsList({ turns, timeZone, height }: { turns: readonly TideExtreme[]; timeZone: string; height: (feet: number) => string }) {
  if (turns.length === 0) return null
  return (
    <section className="tipage__card tday__card tday__turns" data-tide-turns={turns.length}>
      {turns.map((e) => (
        <div key={e.at.getTime()} className="tday__row tday__turn" data-tide-turn={e.kind}>
          <IconChip id={e.kind} />
          <span className="tday__kind">{e.kind === 'high' ? 'High' : 'Low'}</span>
          <b className="tday__time num">{formatClock(e.at, timeZone)}</b>
          <span className="tday__feet num">{height(e.feet)}</span>
        </div>
      ))}
    </section>
  )
}

const MINI_W = 330
const MINI_H = 64

/** A day's card on the 7-day page: the day, its daytime turns, the mini curve, its best moment; a tap opens the day. */
export function DayCard(p: {
  date: string
  dayWord: string
  dateWord: string
  extremes: readonly TideExtreme[]
  curve: readonly TideSample[]
  from: Date
  to: Date
  now: Date | null
  moment: DayMoment | null
  lat: number
  lon: number
  timeZone: string
  onOpen: () => void
}) {
  const { date, extremes, curve, from, to, now, moment, lat, lon, timeZone } = p
  const lows = useMemo(() => daylightLows(extremes, date, timeZone, lat, lon), [extremes, date, timeZone, lat, lon])
  const corner = useMemo(() => cornerWords(daytimeTurns(extremes, date, timeZone, lat, lon), timeZone), [extremes, date, timeZone, lat, lon])
  const model = useMemo(
    () => tideCurveModel({ curve, from, to, now, marks: lows, nights: nightSpans(from, to, lat, lon), timeZone, width: MINI_W, height: MINI_H, padTop: 8, padBottom: 8, axisRoom: 0 }),
    [curve, from, to, now, lows, lat, lon, timeZone],
  )
  return (
    <button type="button" className="tipage__card tday__daycard" onClick={p.onOpen} data-tide-day={date} aria-label={`${p.dayWord} ${p.dateWord}: the day's tide`}>
      <span className="tday__dayhead">
        <span>
          <b className="tday__dayword">{p.dayWord}</b> <span className="tday__date">{p.dateWord}</span>
        </span>
        <span className="tday__corner num">{corner}</span>
      </span>
      {model === null ? (
        <span className="tday__none">NOAA’s table does not reach this day.</span>
      ) : (
        <svg className="tday__mini" viewBox={`0 0 ${MINI_W} ${MINI_H}`} aria-hidden="true">
          {model.nights.map((n) => (
            <rect key={n.x0} className="tday__night" x={n.x0} y={0} width={n.x1 - n.x0} height={MINI_H} />
          ))}
          <path className="tday__curve" d={model.path} />
          {model.now === null ? null : <line className="tday__now" x1={model.now.x} x2={model.now.x} y1={0} y2={MINI_H} data-now />}
          {model.marks.map((m) => (
            <circle key={m.at.getTime()} className="tday__lowdot" cx={m.x} cy={m.y} r={4} data-daylight-low />
          ))}
        </svg>
      )}
      {moment === null ? null : (
        <span className="tday__moment" data-tide-moment={moment.kind}>
          <IconChip id={moment.icon} />
          <span className="tday__momentwords">
            {moment.before} <span className="num">{formatShortClock(moment.at, timeZone)}</span>
            {moment.after}
          </span>
          <span className="tday__chev" aria-hidden="true">
            ›
          </span>
        </span>
      )}
    </button>
  )
}
