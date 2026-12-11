import { bestWeekDay, qualityWord, surfQualityStep, surfQualityTone, weekScale } from '../core/surfWeekRows.ts'
import '../styles/surf-quality.css'
import type { SurfDay } from '../lib/useSurfNow.ts'

/**
 * Seven days, each its biggest hour's range (Batch SIMPLE-2: lifted out of
 * SurfPageV2.tsx so the tap-in Week tab and the detail page draw the same
 * bars). Addendum 5, F3: each bar in its day's quality colour (the Surf
 * page pill's), a light 0 / 2 / 4 ft axis on the week's own scale, each day
 * its size and its quality word, and the best day marked. Every number here
 * is src/core/surfWeekRows.ts's (weekScale, bestWeekDay, surfQualityTone).
 */
export function WeekBars({ week }: { week: SurfDay[] }) {
  const scale = weekScale(week.map((d) => d.call?.highFt ?? null))
  const best = bestWeekDay(week.map((d) => ({ quality: d.call?.quality ?? null, centerFt: d.hour?.centerFt ?? null })))
  return (
    <div
      className="dsurf__week"
      role="img"
      aria-label={`Seven days, each day's biggest hour and its likely range, coloured by its best part's quality, with three marks under each bar for the morning, midday and afternoon: red Very poor, orange Poor, yellow Poor–fair, green Fair, blue Good; the scale to ${scale.topFt} ft.${best === null ? '' : ' The best day, the best quality then the biggest, is marked Best.'}`}
      data-week-top={scale.topFt}
    >
      <div className="dsurf__axiscol" aria-hidden="true">
        <span className="dsurf__dname">&nbsp;</span>
        <div className="dsurf__barbox dsurf__yaxis">
          {scale.ticks.map((t) => (
            <span key={t.ft} className="dsurf__ytick" data-ft={t.ft} style={{ bottom: `${(t.share * 100).toFixed(1)}%` }}>
              {t.text}
            </span>
          ))}
        </div>
      </div>
      {week.map((d, i) => {
        const isBest = i === best
        return (
          <div key={d.date} className={`dsurf__day${i >= 3 ? ' dsurf__day--later' : ''}`} data-best={isBest ? 'true' : undefined}>
            <span className="dsurf__dname">
              {new Intl.DateTimeFormat('en-US', {
                weekday: 'short',
                timeZone: 'UTC',
              }).format(new Date(`${d.date}T12:00:00Z`))}
            </span>
            <div className="dsurf__barbox">
              {d.call === null || d.hour === null ? null : (
                <span
                  className={`dsurf__bar dsurf__bar--${surfQualityTone(d.call.quality)}`}
                  data-quality={d.call.quality}
                  data-sq={surfQualityStep(d.call.quality) ?? undefined}
                  style={{
                    height: `${Math.max(8, Math.min(100, (d.hour.centerFt / scale.topFt) * 100))}%`,
                  }}
                />
              )}
            </div>
            {/* SIMPLE-8c, 6: the day's three parts, AM / midday / PM, each its own quality colour (src/core/surfDayParts.ts). */}
            {d.call === null || d.parts === undefined ? null : (
              <span className="dsurf__parts" aria-hidden="true" data-parts={d.date}>
                {d.parts.map((pt) => (
                  <i key={pt.name} className="dsurf__part" data-part={pt.name} data-sq={pt.step ?? undefined} />
                ))}
              </span>
            )}
            <span className="dsurf__drange" data-day={d.date}>{d.call === null ? '—' : d.call.words.replace(/ ft$/, '')}</span>
            <span className={`dsurf__dq${d.call === null ? '' : ` dsurf__dq--${surfQualityTone(d.call.quality)}`}`} data-sq={d.call === null ? undefined : (surfQualityStep(d.call.quality) ?? undefined)}>{d.call === null ? '' : qualityWord(d.call.quality)}</span>
            {isBest ? <span className="dsurf__best">Best</span> : null}
          </div>
        )
      })}
    </div>
  )
}
