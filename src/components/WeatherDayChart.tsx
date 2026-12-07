import { forwardRef, useMemo } from 'react'
import type { FogHour } from '../core/fogRisk.ts'
import { CHART_H, CHART_W, dayChart, type ChartWord, type DayChartHour } from '../core/weatherDayChart.ts'
import '../styles/tapin.css'

/*
 * THE WEATHER PAGE'S ONE CHART (Addendum 5, F5): the next 24 hours, the
 * temperature as a line with its start, high, low and end said; rain chance
 * as bars with their % on a 0 / 50 / 100 scale; the fog window shaded and
 * named; a tick every 3 hours and "now". Every position is
 * src/core/weatherDayChart.ts; this draws it.
 */
const Word = ({ w, className, roles }: { w: ChartWord; className: string; roles?: readonly string[] }) => (
  <text className={className} data-roles={roles === undefined ? undefined : roles.join(' ')} x={w.x.toFixed(1)} y={w.y.toFixed(1)} textAnchor={w.anchor}>
    {w.text}
  </text>
)

export const WeatherDayChart = forwardRef<HTMLDivElement, { hours: readonly DayChartHour[]; now: Date; timeZone: string; temp: (c: number) => string; fog: readonly FogHour[]; focus?: boolean }>(function WeatherDayChart({ hours, now, timeZone, temp, fog, focus = false }, ref) {
  const c = useMemo(() => dayChart({ hours, now, timeZone, temp, fog }), [hours, now, timeZone, temp, fog])
  const fogSaid = c.fog.map((f) => f.word?.text).filter((x) => x !== undefined)
  const label = [
    'The next 24 hours.',
    c.temps.length === 0 ? 'The forecast did not give the temperatures.' : `Temperature ${c.temps.map((t) => `${t.roles.join(' and ')} ${t.text}`).join(', ')}.`,
    c.bars.length === 0 ? (c.rainNote?.text ?? '') : `Rain chance up to ${Math.round(Math.max(...c.bars.map((b) => b.chance)) * 100)}%.`,
    fogSaid.length === 0 ? '' : `${fogSaid[0]}, shaded.`,
  ].join(' ')
  return (
    <section ref={ref} className="tipage__card wdchart" data-wdchart data-focus={focus ? 'fog' : undefined} data-fog-bands={c.fog.length}>
      <p className="wchart__title">Next 24 h</p>
      <svg className="wdchart__svg" viewBox={`0 0 ${CHART_W} ${CHART_H}`} role="img" aria-label={label}>
        {c.fog.map((f) => (
          <rect key={`f${f.from.getTime()}`} className="wdchart__fog" data-fog-band={f.say} x={f.x.toFixed(1)} y={0} width={Math.max(2, f.w).toFixed(1)} height={c.rows.barBottom} rx={3} />
        ))}
        {c.scale.map((s) => (
          <line key={`g${s.pct}`} className="wdchart__grid" x1={c.plot.x} x2={c.plot.x + c.plot.w} y1={s.lineY} y2={s.lineY} />
        ))}
        {c.bars.map((b) => (
          <rect key={`b${b.at.getTime()}`} className="wdchart__bar" x={b.x.toFixed(1)} y={b.y.toFixed(1)} width={b.w.toFixed(1)} height={b.h.toFixed(1)} rx={1.5} />
        ))}
        {c.ticks.map((t) => (
          <line key={`t${t.at.getTime()}`} className="wdchart__tickmark" x1={t.x} x2={t.x} y1={c.rows.barBottom} y2={c.rows.barBottom + 5} />
        ))}
        {c.now === null ? null : <line className="wdchart__now" data-now x1={c.now.x} x2={c.now.x} y1={14} y2={c.rows.barBottom + 5} />}
        {c.lines.map((d) => (
          <path key={d} className="wdchart__line" d={d} />
        ))}
        {c.temps.map((t) => (
          <circle key={`p${t.at.getTime()}`} className="wdchart__dot" cx={t.px.toFixed(1)} cy={t.py.toFixed(1)} r={3} />
        ))}
        {/* The words last, over everything drawn. */}
        {c.fog.map((f) => (f.word === null ? null : <Word key={`fw${f.from.getTime()}`} w={f.word} className="wdchart__fogword" />))}
        {c.temps.map((t) => (
          <Word key={`tw${t.at.getTime()}`} w={t} className="wdchart__temp" roles={t.roles} />
        ))}
        {c.scale.map((s) => (
          <Word key={`sw${s.pct}`} w={s} className="wdchart__scale" />
        ))}
        {c.barWords.map((w) => (
          <Word key={`bw${w.at.getTime()}`} w={w} className="wdchart__barword" />
        ))}
        {c.rainNote === null ? null : <Word w={c.rainNote} className="wdchart__scale" />}
        {c.ticks.map((t) => (t.word === null ? null : <Word key={`tt${t.at.getTime()}`} w={t.word} className="wdchart__tick" />))}
        {c.now === null ? null : <Word w={c.now.word} className="wdchart__nowword" />}
      </svg>
      {c.temps.length === 0 ? <p className="tcurve__none">The forecast did not give the temperatures.</p> : null}
    </section>
  )
})
