import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { eventCall } from '../src/core/briefing.ts'
import { fireVerdict } from '../src/core/fireOutlook.ts'
import { parseMetarSky, type MetarSky } from '../src/core/metar.ts'
import { NO_CLOUD_NOTE } from '../src/core/skyFloor.ts'
import { callGrade, confidenceLine, GRADE_WORD, recordSteps, skyStep, stepRecorded, stepsShown, type CallGrade, type SkyStep } from '../src/core/skyStep.ts'
import { parseFirePaths, pathsAt } from '../src/lib/skyFireData.ts'

/*
 * THE SKY REPLAY, 9-14 DEC (SIMPLE-8d-1b, 3.3). The real sky call
 * (fireVerdict -> eventCall -> skyStep, the path every page reads through
 * oneSkyCall) fed the forecast as it was issued for each sunset, near Norfolk
 * and at Lynnhaven Inlet.
 *
 * THE INPUTS (measurements/replay/, the run in measurements/2026-12-19-sky-replay.md):
 *   - sky-<date>-<venue>-sunset.json: Open-Meteo's Historical Forecast API
 *     (historical-forecast-api.open-meteo.com, the runs as issued, stitched
 *     from each run's first hours; not the reanalysis archive), the app's own
 *     query (src/lib/skyFireData.ts firePathsUrl) with the host swapped.
 *   - korf-sunset-metars-2026-12-09-14.txt: KORF's METARs from the IEM ASOS
 *     archive, the station the page reads near Norfolk.
 * NOT KEPT, and nothing can rebuild them now: the GOES frame toward the sun
 * and the line stations' reports the gap read uses. So the replay is the
 * page with no satellite and no gap read: what the forecast and the airport
 * alone make of each evening.
 *
 * THE PAGE: 90 minutes before sunset (an afternoon check), the airport's
 * latest report before it.
 */
const METARS = ['korf-sunset-metars-2026-12-09-14.txt', 'korf-metars-2026-12-21-22.txt', 'korf-metars-2026-12-22-sunset.txt']
  .flatMap((f) => readFileSync(`measurements/replay/${f}`, 'utf8').split('\n'))
  .filter((l) => l.startsWith('ORF,'))
  .map((l) => {
    const [, t, m] = l.split(',')
    return { at: new Date(`${t.replace(' ', 'T')}:00Z`), sky: parseMetarSky(m), raw: m }
  })
  .filter((m): m is { at: Date; sky: MetarSky; raw: string } => m.sky !== null)

const LEAD_MIN = 90

function replay(date: string, venueId: 'norfolk' | 'lynnhaven' | 'fortstory', kind: 'sunrise' | 'sunset' = 'sunset') {
  const fx = JSON.parse(readFileSync(`measurements/replay/sky-${date}-${venueId}-${kind}.json`, 'utf8')) as { payload: unknown; hour: string; event: string; venue: { lat: number; lon: number } }
  const paths = pathsAt(parseFirePaths(fx.payload)!, fx.hour)
  const event = new Date(fx.event)
  const now = new Date(event.getTime() - LEAD_MIN * 60_000)
  const report = METARS.filter((m) => m.at.getTime() <= now.getTime()).sort((a, b) => b.at.getTime() - a.at.getTime())[0] ?? null
  const station = report === null ? null : { sky: report.sky, at: report.at }
  const verdict = fireVerdict(paths, { event, kind, venue: fx.venue, aod: null, station })
  const read = eventCall(verdict, kind, event, now, null, { venue: fx.venue, sky: station })
  return { paths, verdict, read, report, step: skyStep(read) }
}

const evidence = (r: ReturnType<typeof replay>) =>
  `step ${r.step} ${r.read.call} · ${r.verdict?.line} ${r.verdict?.agree}/${r.verdict?.of} · line low+mid ${JSON.stringify(r.verdict?.lineCover?.map((x) => (x === null ? null : Math.round(x))))} · ${r.report?.raw.split(' ').slice(0, 6).join(' ') ?? 'no report'} · ${r.read.why}`

const within = (step: SkyStep | null, lo: number, hi: number) => step !== null && step >= lo && step <= hi

/** The record's grade (src/core/skyStep.ts recordSteps, callGrade) of the call against what the sky did: hit, within one step (near), miss. */
const grade = (r: ReturnType<typeof replay>, t: readonly [number, number]): CallGrade => callGrade(recordSteps(r.read)!, { lo: t[0], hi: t[1] })
/** The record's grade of the call within one step of what the sky did (SIMPLE-8d-2f 2). */
const oneStep = (r: ReturnType<typeof replay>, truth: readonly [number, number]) => grade(r, truth) !== 'miss'

describe('the sky replay, 9-14 Dec, sunset', () => {
  for (const venue of ['norfolk', 'lynnhaven'] as const) {
    /*
     * 9 Dec, expect 1-2 (solid overcast by about 5:10, no colour). GOT 3. The
     * forecast as issued put low+mid at 85-95% along the whole line but 2 of 5
     * models (GEM: low 0, mid 35-78) still lit high cloud, so the models say
     * Maybe. The cap needs something SEEN overcast, and nothing was in time:
     * KORF said CLR at 19:51Z and FEW120 at 20:51Z (ASOS sees only to
     * 12,000 ft); the OVC110 deck was reported at 21:51Z, three minutes after
     * sunset. The satellite, which
     * would have seen it, was not kept. Not tuned: the rule needs an
     * observation, and the replay has none.
     */
    /* SIMPLE-8d-2f 2: not exact (3 for 1-2), within one step; the it.fails on the exact step is gone with the record's one-step grade. */
    it(`9 Dec ${venue}: 1-2, called 3, within one step`, () => {
      const r = replay('2026-12-09', venue)
      expect(r.step, evidence(r)).toBe(3)
      expect(within(r.step, 1, 2), evidence(r)).toBe(false)
      expect(oneStep(r, [1, 2]), evidence(r)).toBe(true)
    })
    /*
     * 11 Dec, expect 4+ (fire). GOT 3. The forecast had the line clear of
     * low and mid (34% overhead falling to 0) under KORF's BKN080 (19:51Z),
     * OVC100 (20:51Z): the lit-from-under shape. But only 0-1 of 5 models lit anything, and a Go
     * needs the gap toward the sun seen open (briefing.ts A1.1), which only
     * the line stations or the satellite can say. Neither was kept. Not
     * tuned: raising a 1-of-5 forecast to Good with nothing seen is the
     * 4 Dec miss.
     */
    it(`11 Dec ${venue}: 4+, called 3, within one step`, () => {
      const r = replay('2026-12-11', venue)
      expect(r.step, evidence(r)).toBe(3)
      expect(oneStep(r, [4, 5]), evidence(r)).toBe(true)
    })
  }
  it('12 Dec norfolk: 3', () => {
    const r = replay('2026-12-12', 'norfolk')
    expect(r.step, evidence(r)).toBe(3)
  })
  /*
   * 12 Dec Lynnhaven, expect 3. GOT 1, "no clouds to catch the light": the
   * forecast's high cloud on Lynnhaven's line (15 km east of Norfolk's) is
   * 0-7% over the first 50 km in every model but ECMWF (29%), where
   * Norfolk's is 0-66%. A forecast difference, not the rule's.
   *
   * SIMPLE-8d-2g 2 (Jwilly, 23 Dec): logged in the record as a miss, and not
   * tuned for. It was an it.fails on "within one step"; now it passes on the
   * grade the record gives it.
   */
  it('12 Dec lynnhaven: 3, called 1, graded a miss (two steps off)', () => {
    const r = replay('2026-12-12', 'lynnhaven')
    expect(r.step, evidence(r)).toBe(1)
    expect(recordSteps(r.read), evidence(r)).toEqual({ lo: 1, hi: 1 })
    expect(grade(r, [3, 3]), evidence(r)).toBe('miss')
  })
  for (const venue of ['norfolk', 'lynnhaven'] as const) {
    /*
     * 13 Dec, expect 1-2 (overcast). GOT 3. KORF reported BKN050 at 19:51Z
     * and CLR (nothing under 12,000 ft) at 20:51Z and 21:51Z, and the forecast's low+mid along the line
     * was 54-91%, broken, not a full deck: 1-3 of 5 models lit cloud. Only
     * a deck above the airport's reach could have been the overcast, and
     * only the satellite would have seen it. Not kept.
     */
    it(`13 Dec ${venue}: 1-2, called 3, within one step`, () => {
      const r = replay('2026-12-13', venue)
      expect(r.step, evidence(r)).toBe(3)
      expect(oneStep(r, [1, 2]), evidence(r)).toBe(true)
    })
    it(`14 Dec ${venue}: 1 (rain, the lid of cloud)`, () => {
      const r = replay('2026-12-14', venue)
      expect(r.step, evidence(r)).toBe(1)
    })
  }
  /*
   * 21 DEC SUNSET AND 22 DEC SUNRISE (SIMPLE-8d-2c 2.6; docs/design/truth-2026-12-21.md).
   * The forecast as issued (measurements/2026-12-22-sky-replay-21-22.md) had no
   * low or mid cloud anywhere on either line, and high cloud only in ECMWF
   * (0% at 22Z on the 21st; 6-9% at 12Z on the 22nd, 25-35% at 11Z); KORF said
   * CLR all through. Before the floor: Skip, "No clouds to catch the light",
   * step 1 at every venue. With it: 2, "a pastel glow".
   */
  /*
   * SIMPLE-8d-2e 3: the floor no longer lifts a sky with no cloud in it (no
   * thin high or mid, no haze: 1, "Clean gradient"), so both are 1 again: the
   * thin high streaks of the 21st and the layered cloud of the 22nd's sunrise
   * were in no model's forecast (ECMWF's high 0-2% at 22Z, 6-9% at 12Z, under
   * the 10% a thin layer needs). Not tuned: the 22 Dec sunset, completely
   * clear, had the same forecast, and lifting one lifts the other.
   */
  /*
   * SIMPLE-8d-2f 2 (Jwilly, 22 Dec: a data miss, not a rule miss): the no-cloud
   * 1 says "Could be 2 if thin high cloud shows up · look at the sky" and the
   * record grades it 1-2, so both land within one step. Before (cd05f16 + the
   * 8d-2e patch): 1, graded 1, the 22nd's sunrise at Norfolk and Lynnhaven
   * still within one step of 2-3 but the 21st and Ft Story's 3 judged on 1.
   */
  for (const venue of ['norfolk', 'lynnhaven'] as const) {
    it(`21 Dec ${venue} sunset: 2-2.5, called 1 "could be 2", graded 1-2`, () => {
      const r = replay('2026-12-21', venue)
      expect(r.step, evidence(r)).toBe(1)
      expect(recordSteps(r.read), evidence(r)).toEqual({ lo: 1, hi: 2 })
      expect(confidenceLine(r.read), evidence(r)).toBe(NO_CLOUD_NOTE)
      expect(stepRecorded(r.read)).toBe('Flat · 1–2/5')
      expect(oneStep(r, [2, 2.5]), evidence(r)).toBe(true)
    })
    it(`22 Dec ${venue} sunrise: 2-3, called 1 "could be 2", graded 1-2`, () => {
      const r = replay('2026-12-22', venue, 'sunrise')
      expect(r.step, evidence(r)).toBe(1)
      expect(recordSteps(r.read), evidence(r)).toEqual({ lo: 1, hi: 2 })
      expect(oneStep(r, [2, 3]), evidence(r)).toBe(true)
    })
  }
  /*
   * 22 Dec at Ft Story, expect 3 (the Croatan cam's strong pink at 6:32). GOT
   * 2. The models had nothing there to light: low and mid 0-4% along the
   * line, high 0-8% at 12Z (ECMWF only). The layered cloud on the cam was not
   * in any model's forecast; no satellite or grid answer was kept to rebuild
   * Color tonight's own score there. Not tuned.
   */
  it('22 Dec fortstory sunrise: 3, called 1 "could be 2", graded 1-2: within one step', () => {
    const r = replay('2026-12-22', 'fortstory', 'sunrise')
    expect(r.step, evidence(r)).toBe(1)
    expect(recordSteps(r.read), evidence(r)).toEqual({ lo: 1, hi: 2 })
    expect(oneStep(r, [3, 3]), evidence(r)).toBe(true)
  })
  /*
   * 22 DEC SUNSET (SIMPLE-8d-2e 3; measurements/2026-12-22-sky-replay-22-sunset.md).
   * Completely clear, a clean gradient: 1. It was called "A little" 2 with
   * "Only a thin cloud band low on the horizon". The forecast as issued had no
   * mid or high cloud on the line in any model; ICON's cloud_cover_low at the
   * spot's own point (26% Norfolk, 44% Lynnhaven at 22 GMT) and ECMWF's 1-6%
   * low 70-110 km out were the only cloud, and KORF said CLR in every report
   * 16:51-22:51 GMT. Before: the floor's clear line (2, "a pastel glow").
   * After: no thin high or mid cloud and no haze, no floor: 1, the Skip's own
   * "No clouds to catch the light" (a model lit the opposite sky's low cloud,
   * so not the floor's "clean gradient" words), and the scene's thin band
   * answered by the airport's clear report ("No cloud to light").
   */
  for (const venue of ['norfolk', 'lynnhaven', 'fortstory'] as const) {
    it(`22 Dec ${venue} sunset: 1 (a clean gradient)`, () => {
      const r = replay('2026-12-22', venue)
      expect(r.step, evidence(r)).toBe(1)
      expect(r.read.floor?.lo ?? 1, evidence(r)).toBe(1)
      expect(r.read.why, evidence(r)).not.toMatch(/pastel/)
      /* A model lit the opposite sky's low cloud: the models split, "could go 1–2", graded by the step alone. */
      expect(recordSteps(r.read), evidence(r)).toEqual({ lo: 1, hi: 1 })
      expect(oneStep(r, [1, 1]), evidence(r)).toBe(true)
    })
  }
  it('the inputs are the forecast as issued, from the historical forecast API, and carry no personal identifier', () => {
    for (const f of ['2026-12-22-norfolk-sunset', '2026-12-22-lynnhaven-sunset', '2026-12-22-fortstory-sunset', '2026-12-21-norfolk-sunset', '2026-12-21-lynnhaven-sunset', '2026-12-21-fortstory-sunset', '2026-12-22-norfolk-sunrise', '2026-12-22-lynnhaven-sunrise', '2026-12-22-fortstory-sunrise']) {
      const fx = JSON.parse(readFileSync(`measurements/replay/sky-${f}.json`, 'utf8')) as { url: string }
      expect(fx.url.startsWith('https://historical-forecast-api.open-meteo.com/v1/forecast?')).toBe(true)
      expect(fx.url).not.toMatch(/email|user|name=/i)
    }
    for (const d of ['09', '11', '12', '13', '14']) {
      for (const v of ['norfolk', 'lynnhaven']) {
        const fx = JSON.parse(readFileSync(`measurements/replay/sky-2026-12-${d}-${v}-sunset.json`, 'utf8')) as { url: string; source: string }
        expect(fx.url.startsWith('https://historical-forecast-api.open-meteo.com/v1/forecast?')).toBe(true)
        expect(fx.url).not.toMatch(/email|user|name=/i)
      }
    }
  })
})

/*
 * THE RECORD'S GRADE (SIMPLE-8d-2f 2; Jwilly, 22 Dec). With no cloud in any
 * model the call is 1 with "Could be 2 if thin high cloud shows up · look at
 * the sky", and the record grades it 1-2 (src/core/skyStep.ts recordSteps):
 * the cirrus of 21 Dec and the 22nd's sunrise was a data miss, not a rule
 * miss. SIMPLE-8d-2g 2 (Jwilly, 23 Dec): a hit when the truth is inside the
 * range, within one step when it is one outside, else a miss
 * (src/core/skyStep.ts callGrade); the range shown as it is.
 * Each row: the day, the event, the venue, what the sky did, the step called,
 * what the record grades it as, and the grade.
 */
type Row = { date: string; kind: 'sunrise' | 'sunset'; venue: 'norfolk' | 'lynnhaven' | 'fortstory'; truth: [number, number]; label: string; want: CallGrade }
const ROWS: Row[] = [
  ...(['norfolk', 'lynnhaven'] as const).map((venue) => ({ date: '2026-12-21', kind: 'sunset' as const, venue, truth: [2, 2.5] as [number, number], label: '2-2.5', want: 'hit' as const })),
  ...(['norfolk', 'lynnhaven'] as const).map((venue) => ({ date: '2026-12-22', kind: 'sunrise' as const, venue, truth: [2, 3] as [number, number], label: '2-3', want: 'hit' as const })),
  { date: '2026-12-22', kind: 'sunrise', venue: 'fortstory', truth: [3, 3], label: '3', want: 'near' },
  ...(['norfolk', 'lynnhaven', 'fortstory'] as const).map((venue) => ({ date: '2026-12-22', kind: 'sunset' as const, venue, truth: [1, 1] as [number, number], label: '1', want: 'hit' as const })),
  ...(['norfolk', 'lynnhaven'] as const).map((venue) => ({ date: '2026-12-11', kind: 'sunset' as const, venue, truth: [4, 5] as [number, number], label: '4+', want: 'near' as const })),
  { date: '2026-12-12', kind: 'sunset', venue: 'norfolk', truth: [3, 3], label: '3', want: 'hit' },
  { date: '2026-12-12', kind: 'sunset', venue: 'lynnhaven', truth: [3, 3], label: '3', want: 'miss' },
  ...(['norfolk', 'lynnhaven'] as const).map((venue) => ({ date: '2026-12-13', kind: 'sunset' as const, venue, truth: [1, 2] as [number, number], label: '1-2', want: 'near' as const })),
]

describe('the record grades each call (SIMPLE-8d-2f 2, 8d-2g 2)', () => {
  const table = ROWS.map((row) => {
    const r = replay(row.date, row.venue, row.kind)
    const g = recordSteps(r.read)!
    return { row, r, g, got: grade(r, row.truth), line: `${row.date.slice(5)} ${row.kind.padEnd(7)} ${row.venue.padEnd(9)} expect ${row.label.padEnd(5)} call ${r.step} graded ${stepsShown(g).padEnd(3)} ${GRADE_WORD[grade(r, row.truth)]} · ${confidenceLine(r.read) ?? ''}` }
  })
  it('prints the replay table; the one miss is 12 Dec Lynnhaven', () => {
    if (process.env.SKY_REPLAY_TABLE === '1') process.stderr.write(`${table.map((t) => t.line).join('\n')}\n`)
    expect(table.filter((t) => t.got === 'miss').map((t) => `${t.row.date} ${t.row.venue}`)).toEqual(['2026-12-12 lynnhaven'])
  })
  for (const t of table) {
    it(`${t.row.date} ${t.row.kind} ${t.row.venue}: expect ${t.row.label}, ${GRADE_WORD[t.row.want]}`, () => {
      expect(t.got, t.line).toBe(t.row.want)
    })
  }
  it('a ranged call is shown as its range on the record, never one number', () => {
    const r = replay('2026-12-21', 'norfolk')
    expect(stepsShown(recordSteps(r.read)!)).toBe('1–2')
    expect(stepRecorded(r.read)).toBe('Flat · 1–2/5')
  })
})
