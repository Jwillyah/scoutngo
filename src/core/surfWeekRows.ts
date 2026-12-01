/*
 * SURF › WEEK, ONE ROW A DAY (Batch SIMPLE-4, Section 5.4). The Week tab drew
 * the seven bars and nothing under them: half the phone empty, and no wind
 * and no quality for any day. Under the bars now, a row for each day, from
 * the same day read the bars draw (src/lib/useSurfNow.ts SurfDay: the day's
 * biggest hour and its call):
 *
 *   Tue   1–2 ft · Fair        8 kt offshore
 *
 * The size and the quality are the call's (src/core/surfCall.ts), the wind
 * that hour's, on the water. A day with no forecast is a dash and says so,
 * never a zero. Days past SURF_SURE_DAYS say "rough guess", as the call is.
 */

export interface WeekDayIn {
  /** yyyy-mm-dd, the spot's day. */
  date: string
  /** The wind at the day's biggest hour, knots on the water; null when the forecast gave none. */
  windKt: number | null
  /** "offshore", "cross-shore", …; null when not known. */
  side: string | null
  call: { words: string; quality: string; confidence: 'firm' | 'guess' } | null
}

export interface WeekRow {
  label: string
  value: string
  detail: string
}

const weekday = (date: string) => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))

/** One row a day, in order; `wind` says a speed in the user's unit ("8 kt"). */
export function surfWeekRows(days: readonly WeekDayIn[], wind: (kt: number) => string): WeekRow[] {
  return days.map((d) => {
    if (d.call === null) return { label: weekday(d.date), value: '—', detail: 'the forecast did not say' }
    const windWords = d.windKt === null ? 'wind not forecast' : [wind(d.windKt), d.side].filter((x) => x !== null && x !== '').join(' ')
    return {
      label: weekday(d.date),
      value: `${d.call.words} · ${d.call.quality}`,
      detail: d.call.confidence === 'guess' ? `${windWords} · rough guess` : windWords,
    }
  })
}
