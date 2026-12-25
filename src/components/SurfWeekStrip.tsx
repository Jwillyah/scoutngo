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
            data-nws={d.advisories.length > 0 ? 'true' : undefined}
            aria-label={`${d.name}: ${d.size === '—' ? 'the forecast did not say' : `${d.size}${/\d/.test(d.size) ? ' ft' : ''}, ${d.word}`}${d.parts.some((p) => p !== null) ? `; ${d.parts.map((p, i) => `${PART_NAMES[i]} ${p === null ? 'not said' : stepWord(p)}`).join(', ')}` : ''}${d.today ? '; today' : ''}${d.best ? '; the best day' : ''}${d.advisories.length > 0 ? `; NWS: ${d.advisories.join(', ')}` : ''}. ${picked === null ? 'Open the Surf page on this day' : 'Show this day'}`}
            onClick={(e) => {
              e.stopPropagation()
              onDay(d.date)
            }}
          >
            <span className="hweek__name">{d.name}</span>
            <span className="hweek__size num" data-sq={d.step ?? undefined}>
              {d.size}
            </span>
            <span className="hweek__parts" aria-hidden="true">
              {d.parts.map((p, i) => (
                <i key={i} className="hweek__part" data-sq={p ?? undefined} />
              ))}
            </span>
            <span className="hweek__word" data-sq={d.step ?? undefined}>
              {d.word}
            </span>
            {d.advisories.length > 0 ? (
              <span className="hweek__nws" aria-hidden="true">
                NWS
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
