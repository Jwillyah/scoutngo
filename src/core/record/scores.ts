/*
 * THE SCORES (LEDGER-0, 4): public/record/scores.json and scores.csv, from
 * the frozen calls, the machine truth, the published by-eye grades and the
 * backfill. Pure: the files are read and written by scripts/record/score.ts.
 *
 * The backfilled rows (11-22 Dec, never frozen, replayed) are scored on their
 * own and never mixed into the frozen scores.
 */
import { causeTag, gradeRain, type SkyCauseIn, gradeSky, gradeSurf, gradeTemp, gradeTide, gradeWind, surfSkill, type Cause, type Range, type SurfGrade } from './grade.ts'
import { LEADS_H, type CallFile, type Lead, type RecordEvent, type SkyCallRec, type TideTurn, type WindCallRec } from './calls.ts'

export interface TruthFile {
  v: 1
  spot: string
  event: RecordEvent
  date: string
  at: string
  wind: (WindCallRec & { station: string; km: number; inland: boolean }) | null
  tempF: number | null
  rained: boolean | null
  tide: { station: string; inland: boolean; high: TideTurn | null; low: TideTurn | null; unobserved?: string } | null
  /** NDBC buoy through the app's buoy-to-beach transform: "buoy-derived", never "observed at the beach". */
  surf: { buoy: string; faceFt: number; label: 'buoy-derived' } | null
  moon: 'pending'
  sky: 'manual'
}

/** A published by-eye grade (public/record/grades/manual.json). Nothing else: no name, no photo, no clock time. */
export interface ManualGrade {
  date: string
  spot: string
  event: RecordEvent
  what: 'sky' | 'surf'
  /** Sky: 1-5, or a range [lo, hi]. Surf: the size range in ft, [lo, hi]. */
  grade: number | [number, number]
  note?: string
  source: 'by eye'
}

/** A backfilled sky row (scripts/record/backfill.ts): never frozen, the call replayed from the archived forecast. */
export interface BackfillRow {
  date: string
  spot: string
  event: RecordEvent
  what: 'sky'
  backfilled: true
  call: Range
  truth: Range
  evidence: SkyCauseIn & { missing: boolean }
  /** Where the call and the truth come from: the measurement file and the truth log. */
  callFrom: string
  truthFrom: string
}

export type Category = 'sky' | 'surf' | 'surf by eye' | 'wind' | 'temp' | 'rain' | 'tide'

export interface Row {
  date: string
  spot: string
  event: RecordEvent
  category: Category
  /** Lead hours; null for a backfilled row. */
  lead: number | null
  backfilled: boolean
  call: string
  truth: string
  /** Called right by the category's rule. */
  hit: boolean
  /** Sky: hit, near or miss. */
  grade?: string
  /** Signed error in the category's unit (sky steps, ft, kt, F, minutes); null where it has none. */
  error: number | null
  extra?: Record<string, number | boolean | null>
  cause: Cause | null
}

export const rangeOf = (g: number | [number, number]): Range => (typeof g === 'number' ? { lo: g, hi: g } : { lo: g[0], hi: g[1] })
const shown = (r: Range): string => (r.hi > r.lo ? `${r.lo}-${r.hi}` : `${r.lo}`)

function skyRow(base: Omit<Row, 'category' | 'call' | 'truth' | 'hit' | 'error' | 'cause'>, said: Range, truth: Range, ev: BackfillRow['evidence'] | (SkyCallRec & { missing?: boolean })): Row {
  const g = gradeSky(said, truth)
  return {
    ...base,
    category: 'sky',
    call: shown(said),
    truth: shown(truth),
    hit: g.withinOne,
    grade: g.grade,
    error: g.signed,
    extra: { exact: g.exact, goCall: g.goCall, goTruth: g.goTruth, goRight: g.goRight },
    cause: causeTag({ category: 'sky', hit: g.exact, signed: g.signed, sky: ev, missing: ev.missing === true }),
  }
}

/** Every graded row of one call file, against its truth and the published grades. */
export function rowsOf(file: CallFile, truth: TruthFile | null, manual: readonly ManualGrade[]): Row[] {
  const rows: Row[] = []
  const mine = manual.filter((m) => m.date === file.date && m.spot === file.spot && m.event === file.event)
  for (const l of LEADS_H) {
    const lead: Lead | undefined = file.leads[`${l}`]
    if (lead === undefined) continue
    const base = { date: file.date, spot: file.spot, event: file.event, lead: l, backfilled: false }
    const sky = mine.find((m) => m.what === 'sky')
    if (lead.sky != null && sky !== undefined) rows.push(skyRow(base, { lo: lead.sky.lo, hi: lead.sky.hi }, rangeOf(sky.grade), lead.sky))
    /* SIMPLE-8d-2i, 3: the call read the inland airport's wind, by the source the freeze kept (none on a lead frozen before it: not known, never guessed). */
    const callWindInland = lead.wind?.source?.kind === 'inland'
    const surfRow = (category: Category, t: Range, label: string): Row | null => {
      if (lead.surf == null) return null
      const g: SurfGrade = gradeSurf(lead.surf, t)
      return { ...base, category, call: `${lead.surf.lowFt}-${lead.surf.highFt} ft`, truth: label, hit: g.withinStep, error: g.errorFt, extra: { rawErrorFt: g.rawErrorFt }, cause: causeTag({ category: 'surf', hit: g.withinStep, signed: g.errorFt, callWindInland }) }
    }
    if (truth?.surf != null) {
      const r = surfRow('surf', { lo: truth.surf.faceFt, hi: truth.surf.faceFt }, `${truth.surf.faceFt} ft buoy-derived`)
      if (r !== null) rows.push(r)
    }
    const eye = mine.find((m) => m.what === 'surf')
    if (eye !== undefined) {
      const t = rangeOf(eye.grade)
      const r = surfRow('surf by eye', t, `${shown(t)} ft by eye`)
      if (r !== null) rows.push(r)
    }
    if (lead.wind != null && truth?.wind != null) {
      const g = gradeWind(lead.wind, truth.wind)
      if (g.hit !== null) rows.push({ ...base, category: 'wind', call: `${lead.wind.kt} kt ${lead.wind.cls}`, truth: `${truth.wind.kt} kt ${truth.wind.cls} (${truth.wind.station})`, hit: g.hit, error: g.errorKt, extra: { clsRight: g.clsRight }, cause: causeTag({ category: 'wind', hit: g.hit, signed: g.errorKt ?? 0, inlandStation: truth.wind.inland, callWindInland }) })
    }
    if (lead.tempF != null && truth?.tempF != null) {
      const g = gradeTemp(lead.tempF, truth.tempF)
      rows.push({ ...base, category: 'temp', call: `${lead.tempF} F`, truth: `${truth.tempF} F`, hit: g.within3, error: g.errorF, cause: causeTag({ category: 'temp', hit: g.within3, signed: g.errorF, inlandStation: truth.wind?.inland }) })
    }
    if (lead.rainPct != null && truth?.rained != null) {
      const g = gradeRain(lead.rainPct, truth.rained)
      rows.push({ ...base, category: 'rain', call: `${lead.rainPct}%`, truth: truth.rained ? 'rain' : 'dry', hit: g.hit, error: null, extra: { brier: g.brier }, cause: causeTag({ category: 'rain', hit: g.hit, signed: 0, inlandStation: truth.wind?.inland }) })
    }
    if (lead.tide != null && truth?.tide != null) {
      for (const k of ['high', 'low'] as const) {
        const c = lead.tide[k]
        const s = truth.tide[k]
        if (c == null || s == null) continue
        const g = gradeTide(c, s)
        rows.push({ ...base, category: 'tide', call: `${k} ${c.at} ${c.ft} ft`, truth: `${k} ${s.at} ${s.ft} ft`, hit: g.hit, error: g.timeErrorMin, extra: { heightErrorFt: g.heightErrorFt }, cause: causeTag({ category: 'tide', hit: g.hit, signed: g.timeErrorMin, timing: Math.abs(g.timeErrorMin) > 30, inlandStation: truth.tide.inland }) })
      }
    }
  }
  return rows
}

export function backfillRows(rows: readonly BackfillRow[]): Row[] {
  return rows.map((b) => skyRow({ date: b.date, spot: b.spot, event: b.event, lead: null, backfilled: true }, b.call, b.truth, b.evidence))
}

export interface Agg {
  n: number
  /** Share called right, %, by the category's rule; null with no rows. */
  hitPct: number | null
  /** Mean signed error in the category's unit; null where it has none. */
  bias: number | null
  meanAbsError?: number | null
  [k: string]: number | null | undefined
}

const pct = (k: number, n: number): number | null => (n === 0 ? null : Math.round((1000 * k) / n) / 10)
const mean = (xs: readonly number[]): number | null => (xs.length === 0 ? null : Math.round((100 * xs.reduce((a, b) => a + b, 0)) / xs.length) / 100)

export function aggregate(rows: readonly Row[]): Agg {
  const errs = rows.map((r) => r.error).filter((e): e is number => e !== null)
  const a: Agg = { n: rows.length, hitPct: pct(rows.filter((r) => r.hit).length, rows.length), bias: mean(errs), meanAbsError: mean(errs.map(Math.abs)) }
  const cat = rows[0]?.category
  if (cat === 'sky') {
    a.exactPct = pct(rows.filter((r) => r.extra?.exact === true).length, rows.length)
    a.worthGoingPct = pct(rows.filter((r) => r.extra?.goRight === true).length, rows.length)
  }
  if (cat === 'surf' || cat === 'surf by eye') {
    a.skill = surfSkill(rows.map((r) => ({ errorFt: r.error ?? 0, withinStep: r.hit, rawErrorFt: (r.extra?.rawErrorFt as number | null | undefined) ?? null })))
  }
  if (cat === 'wind') a.classRightPct = pct(rows.filter((r) => r.extra?.clsRight === true).length, rows.length)
  if (cat === 'rain') {
    const b = rows.map((r) => (r.extra?.brier as number | undefined) ?? 0)
    a.brier = b.length === 0 ? null : Math.round((10_000 * b.reduce((x, y) => x + y, 0)) / b.length) / 10_000
  }
  if (cat === 'tide') a.meanHeightErrorFt = mean(rows.map((r) => (r.extra?.heightErrorFt as number | undefined) ?? 0))
  return a
}

export const WINDOW_DAYS = 30
const CATEGORIES: readonly Category[] = ['sky', 'surf', 'surf by eye', 'wind', 'temp', 'rain', 'tide']

export interface Scores {
  v: 1
  /** The local date the scores are for; the window is the 30 days ending on it. */
  date: string
  window: { from: string; to: string }
  frozen: Partial<Record<Category, { all: Agg; byLead: Record<string, Agg> }>>
  /** Never frozen: replayed from the archived forecasts, scored apart. */
  backfilled: Partial<Record<Category, Agg>>
  causes: Partial<Record<Cause, number>>
}

export const daysBefore = (iso: string, n: number): string => new Date(Date.parse(`${iso}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)

export function scores(rows: readonly Row[], today: string): Scores {
  const from = daysBefore(today, WINDOW_DAYS - 1)
  const inWindow = rows.filter((r) => r.date >= from && r.date <= today)
  const frozen: Scores['frozen'] = {}
  const backfilled: Scores['backfilled'] = {}
  for (const c of CATEGORIES) {
    const f = inWindow.filter((r) => r.category === c && !r.backfilled)
    if (f.length > 0) frozen[c] = { all: aggregate(f), byLead: Object.fromEntries(LEADS_H.map((l) => [String(l), aggregate(f.filter((r) => r.lead === l))])) }
    const b = rows.filter((r) => r.category === c && r.backfilled)
    if (b.length > 0) backfilled[c] = aggregate(b)
  }
  const causes: Scores['causes'] = {}
  for (const r of inWindow) if (r.cause !== null && !r.backfilled) causes[r.cause] = (causes[r.cause] ?? 0) + 1
  return { v: 1, date: today, window: { from, to: today }, frozen, backfilled, causes }
}

const CSV_HEAD = ['date', 'spot', 'event', 'category', 'lead_h', 'backfilled', 'call', 'truth', 'grade', 'hit', 'error', 'cause'] as const
const cell = (v: unknown): string => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function rowsCsv(rows: readonly Row[]): string {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.spot.localeCompare(b.spot) || a.event.localeCompare(b.event) || a.category.localeCompare(b.category) || (b.lead ?? 0) - (a.lead ?? 0))
  return [CSV_HEAD.join(','), ...sorted.map((r) => [r.date, r.spot, r.event, r.category, r.lead, r.backfilled, r.call, r.truth, r.grade ?? (r.hit ? 'hit' : 'miss'), r.hit, r.error, r.cause].map(cell).join(','))].join('\n') + '\n'
}
