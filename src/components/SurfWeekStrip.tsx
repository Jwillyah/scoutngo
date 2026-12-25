import type { WeekStrip } from '../core/surfWeekStrip.ts'
import { stepWord } from '../core/surfWeekRows.ts'
import '../styles/surf-quality.css'
import '../styles/surf-week-strip.css'

const PART_NAMES = ['morning', 'midday', 'afternoon']

/**
 * The home's "This week" strip (SIMPLE-8d-2, 3; src/core/surfWeekStrip.ts
 * works every word and number). A tap on a day opens the Surf page on it;
 * the tap never reaches the tile under it.
 */
export function SurfWeekStrip({ strip, onDay, picked = null }: { strip: WeekStrip; onDay: (date: string) => void; picked?: string | null }) {
  return (
    <span className="hweek" data-week-strip>
      <span className="hweek__days">
        {strip.days.map((d) => (
          <button
            key={d.date}
            type="button"
            className="hweek__day"
            data-strip-day={d.date}
            data-today={d.today ? 'true' : undefined}
            data-best={d.best ? 'true' : undefined}
            data-picked={d.date === picked ? 'true' : undefined}
            aria-pressed={picked === null ? undefined : d.date === picked}
            data-sq={d.best ? (d.step ?? undefined) : undefined}
            aria-label={`${d.name}: ${d.size === '—' ? 'the forecast did not say' : `${d.size}${/\d/.test(d.size) ? ' ft' : ''}, ${d.word}`}${d.parts.some((p) => p !== null) ? `; ${d.parts.map((p, i) => `${PART_NAMES[i]} ${p === null ? 'not said' : stepWord(p)}`).join(', ')}` : ''}${d.wind === null ? '' : `; wind ${d.wind.words}`}${d.today ? '; today' : ''}${d.best ? '; the best day' : ''}${d.advisories.length > 0 ? `; NWS: ${d.advisories.join(', ')}` : ''}. ${picked === null ? 'Open the Surf page on this day' : 'Show this day'}`}
            onClick={(e) => {
              e.stopPropagation()
              onDay(d.date)
            }}
          >
            {/* POLISH-3 2: today says "Today", underlined, no box; the best day a soft fill in its colour and a "Best" chip. */}
            <span className="hweek__name">{d.today ? 'Today' : d.name}</span>
            <span className="hweek__size num" data-sq={d.step ?? undefined}>
              {d.size}
            </span>
            <span className="hweek__parts" aria-hidden="true">
              {d.parts.map((p, i) => (
                <i key={i} className="hweek__part" data-sq={p ?? undefined} />
              ))}
            </span>
            {/* POLISH-3 2: the day's wind, an arrow where it blows, tinted by its side of the beach (src/core/surfWeekStrip.ts stripWind). The rating word went: "Poor–fair" did not fit a column on one line, the size and the dashes carry the colour. */}
            <span className="hweek__wind" aria-hidden="true" data-wind-side={d.wind?.side}>
              {d.wind === null ? null : (
                <svg viewBox="0 0 10 10" className="hweek__arrow" data-arrow-deg={Math.round(d.wind.towardDeg)}>
                  <path d="M5 1 L8 8 L5 6.5 L2 8 Z" transform={`rotate(${Math.round(d.wind.towardDeg)} 5 5)`} />
                </svg>
              )}
            </span>
            {d.best ? (
              <span className="hweek__best" data-sq={d.step ?? undefined} aria-hidden="true">
                Best
              </span>
            ) : null}
          </button>
        ))}
      </span>
      {strip.bestLine === null ? null : (
        <span className="hweek__bestline" data-best-line>
          {strip.bestLine}
        </span>
      )}
    </span>
  )
}
