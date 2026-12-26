import type { SkillSample } from '../core/spotSkill.ts'
import { chartTopFt, cleanRuns } from '../core/surfRange.ts'
import { formatClock, formatShortHour, zonedTimeToUtc } from '../core/timezone.ts'
import type { BuoyReading } from '../lib/buoy.ts'
import { buoyDots, dotsOutside, FIRST_HOUR, LAST_HOUR, type BuoyDot, type RangeHour } from '../lib/surfPageData.ts'

/*
 * TODAY, RANGE NOT A PROMISE (Batch N, Section 1; moved here whole by
 * POLISH-3 3 so the Surf page draws it with the blue detail page hidden,
 * src/config/flags.ts SURF_DETAIL_PAGE). The day's hours as the forecast's
 * line in its likely range, the clean stretches shaded, now, and the buoy's
 * readings as dots on top. The component and its hours are the detail page's
 * own, unchanged: SurfBody (src/components/SurfPageV2.tsx) and the Surf page
 * (src/components/SurfGlass.tsx) both read src/lib/useTodayHours.ts.
 */

const W = 340
const H = 118
const PAD = { l: 22, r: 6, t: 6, b: 16 }

export function TodayChart({ hours, kept, buoy, facing, factor, now, today, timeZone }: { hours: RangeHour[]; kept: readonly SkillSample[]; buoy: BuoyReading | null; facing: number | null; factor?: number; now: Date; today: string; timeZone: string }) {
  const from = zonedTimeToUtc(today, `${String(FIRST_HOUR).padStart(2, '0')}:00`, timeZone)?.getTime() ?? null
  const to = zonedTimeToUtc(today, `${String(LAST_HOUR + 1).padStart(2, '0')}:00`, timeZone)?.getTime() ?? null
  if (hours.length === 0 || from === null || to === null) return <p className="dsurf__small">The forecast did not say for today's hours.</p>
  const inDay: BuoyDot[] = buoyDots(kept, buoy, facing, from, to, factor)
  const outside = dotsOutside(hours, inDay)
  const top = chartTopFt([...hours.map((h) => h.range.highFt), ...inDay.map((d) => d.faceFt)])
  const x = (t: number) => PAD.l + ((t - from) / (to - from)) * (W - PAD.l - PAD.r)
  const y = (ft: number) => PAD.t + (1 - Math.min(ft, top) / top) * (H - PAD.t - PAD.b)
  const pts = (key: 'lowFt' | 'highFt' | 'centerFt') => hours.map((h) => `${x(h.at.getTime()).toFixed(1)},${y(h.range[key]).toFixed(1)}`)
  const band = `M${pts('highFt').join('L')}L${pts('lowFt').reverse().join('L')}Z`
  const runs = cleanRuns(hours.map((h) => ({ at: h.at.getTime() - 1_800_000, clean: h.clean })))
  const n = now.getTime()
  const ticks = ['05:00', '08:00', '11:00', '14:00', '17:00', '20:00'].map((t) => zonedTimeToUtc(today, t, timeZone)).filter((t): t is Date => t !== null)
  const mid = top / 2
  return (
    <>
      <svg className="dsurf__chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Today's surf, ${hours.length} hours: the forecast line in its likely range; clean hours shaded; buoy readings as dots`}>
        {runs.map((r) => (
          <g key={r.from}>
            <rect className="dsurf__clean" x={x(Math.max(r.from, from))} y={PAD.t} width={Math.max(0, x(Math.min(r.to, to)) - x(Math.max(r.from, from)))} height={H - PAD.t - PAD.b} rx={4} />
            {x(Math.min(r.to, to)) - x(Math.max(r.from, from)) >= 30 ? (
              <text className="dsurf__axis dsurf__axis--clean" x={(x(Math.max(r.from, from)) + x(Math.min(r.to, to))) / 2} y={PAD.t + 10} textAnchor="middle">
                clean
              </text>
            ) : null}
          </g>
        ))}
        {[0, mid, top].map((v) => (
          <g key={v}>
            <line className="dsurf__grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
            <text className="dsurf__axis" x={PAD.l - 4} y={y(v) + 3} textAnchor="end">
              {Number.isInteger(v) ? v : v.toFixed(1)}
            </text>
          </g>
        ))}
        {ticks.map((t) => (
          <text key={t.getTime()} className="dsurf__axis" x={x(t.getTime())} y={H - 3} textAnchor="middle">
            {formatShortHour(t, timeZone)}
          </text>
        ))}
        <path className="dsurf__band" d={band} />
        <polyline className="dsurf__fline" points={pts('centerFt').join(' ')} />
        {n >= from && n <= to ? (
          <g>
            <line className="dsurf__now" x1={x(n)} x2={x(n)} y1={PAD.t} y2={H - PAD.b} />
          </g>
        ) : null}
        {inDay.map((d) => (
          <circle key={d.at.getTime()} className="dsurf__dot" cx={x(d.at.getTime())} cy={y(d.faceFt)} r={4}>
            <title>{`Buoy ${d.faceFt.toFixed(1)} ft`}</title>
          </circle>
        ))}
      </svg>
      {outside.length === 0 ? null : (
        <p className="dsurf__small" data-surf-outside>
          {outside
            .map((o) => `Buoy at ${formatClock(o.dot.at, timeZone)}, ${o.dot.faceFt.toFixed(1)} ft, ${o.side} the likely range (${o.lowFt.toFixed(1)}–${o.highFt.toFixed(1)} ft)`)
            .join(' · ')}
          . The range is the forecast’s; the buoy is what the sea did, and the forecast missed {outside.length === 1 ? 'that hour' : 'those hours'}.
        </p>
      )}
      <p className="dsurf__legend">
        <i className="dsurf__key dsurf__key--line" /> forecast <i className="dsurf__key dsurf__key--band" /> likely range <i className="dsurf__key dsurf__key--dot" /> buoy, as beach faces · ft
      </p>
    </>
  )
}
