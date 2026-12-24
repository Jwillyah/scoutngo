/*
 * What the record's scripts share. HOUSE_UA is the only identification any
 * request carries (CLAUDE.md, Privacy); houseFetch puts it on every request,
 * the app's own fetchers included, and nothing else.
 */
export const HOUSE_UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
export const TZ = 'America/New_York'
/** The by-eye grade queue (gitignored) and the published grades (Addendum A). */
export const QUEUE_PATH = 'docs/private/grade-queue.json'
export const MANUAL_PATH = 'public/record/grades/manual.json'

const plainFetch = globalThis.fetch.bind(globalThis)

/*
 * Open-Meteo counts a many-point question as many calls (the sky's line is 10
 * points by 6 models), and a refusal holds the app's weather store for a
 * minute. So its questions go out at least OPEN_METEO_GAP_MS apart.
 */
export const OPEN_METEO_GAP_MS = 4000
let lastOpenMeteo = 0

export const houseFetch: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers)
  headers.set('user-agent', HOUSE_UA)
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (/open-meteo\.com/.test(new URL(url).host)) {
    const wait = lastOpenMeteo + OPEN_METEO_GAP_MS - Date.now()
    if (wait > 0) await new Promise((res) => setTimeout(res, wait))
    lastOpenMeteo = Date.now()
  }
  return plainFetch(input, { ...init, headers })
}

/** The local date (America/New_York) of an instant. */
export const localDay = (t: Date | number): string => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t)
/** An instant to the minute, UTC: no seconds, so nothing finer than the event is kept. */
export const minute = (t: Date): string => `${t.toISOString().slice(0, 16)}Z`
export const r1 = (x: number): number => Math.round(x * 10) / 10
