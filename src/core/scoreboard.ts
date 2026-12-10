/*
 * THE PHONE'S SCOREBOARD (SIMPLE-8, 4.2; docs/our-record.md, section A).
 * Every hour the app is open, the phone keeps, for the spot on screen, what
 * we said the next hours would be, and later what the station said they
 * were. Arithmetic only: src/lib/scoreboardStore.ts keeps it on the phone and
 * nothing of it is ever sent.
 *
 * WHAT A FORECAST "MADE 1, 6, 24 H EARLIER" IS. The phone keeps one copy of
 * each forecast, the newest (src/lib/weatherStore.ts), so an old forecast is
 * not on the phone later to be read back. What is kept instead is the call
 * itself, when it was on screen: at an hour the app is open, the forecast in
 * hand says what the hour 1, 6 and 24 h on will be, and that number is kept
 * against that hour. Hours the app was not open have no call: a lead with
 * nothing kept is skipped, never filled.
 *
 *   ours    what the screens say for that hour (the briefing's forecast,
 *           the wind by windAt, src/lib/windNow.ts)
 *   blend   the six-model blend (src/core/modelSkill.ts), when the Weather
 *           page has it
 *   models  each of the six, corrected as the blend uses it
 *
 * THE TRUTH is the station the "now" rules read (SIMPLE-8, 4.1): the airport
 * temperature under 60 min old (src/core/tempNow.ts), the wind report under
 * an hour old (src/core/nowcast.ts obsFresh), the sky from a report under
 * 45 min old. Each kept against the hour it was made in.
 *
 * THE SKY STEP is the station's own ladder: 0 none, 1 FEW, 2 SCT, 3 BKN,
 * 4 OVC; a forecast's cover in % goes on it by the oktas those words mean.
 * Scored only when the station reports a layer: CLR means nothing below
 * 12,000 ft and says nothing above (the shared skill's rule, docs/model-skill.md).
 *
 * THE LOCAL WEIGHTS. The blend weights each model 1 / max(FLOOR, s)²
 * (modelSkill.ts). Here the same shape from this phone's record: a model
 * closer this week counts more. As a factor on the shared weight, against
 * the models' mean, held within 1/LOCAL_CAP to LOCAL_CAP so one bad week
 * cannot zero a model, and nothing at all (the shared weights, unchanged)
 * under MIN_WEIGHT_HOURS scored hours.
 */
import type { MetarSky } from './metar.ts'
import { BLEND_MODELS, FLOOR, type ModelId } from './modelSkill.ts'

/** How far ahead a kept call was made, hours. */
export const RECORD_LEADS = [1, 6, 24] as const
export type Lead = (typeof RECORD_LEADS)[number]
/** Hours older than this are dropped. */
export const RECORD_DAYS = 14
/** Settings › How accurate are we? reads this many days. */
export const SHOW_DAYS = 7
/** Fewer scored hours than this: "Not enough yet". */
export const MIN_SHOW_HOURS = 24
/** Fewer than this, the blend keeps the shared weights. */
export const MIN_WEIGHT_HOURS = 48
/** The most a week here may move a model's weight, either way. */
export const LOCAL_CAP = 2

export const RECORD_VARS = ['temp', 'wind', 'sky'] as const
export type RecordVar = (typeof RECORD_VARS)[number]

export type Source = 'ours' | 'blend' | ModelId
export const SOURCES: readonly Source[] = ['ours', 'blend', ...BLEND_MODELS]

/** Temperature °C, wind m/s, sky step 0-4; null where the forecast did not say. */
export type Triple = [number | null, number | null, number | null]

/** One hour of the record: the station's truth and the calls made for it, by source and lead. */
export interface RecordHour {
  /** The hour's start, ms. */
  t: number
  /** What the station said in that hour. */
  o: Triple
  f: Partial<Record<Source, Partial<Record<Lead, Triple>>>>
}

export interface Board {
  hours: RecordHour[]
}

const HOUR = 3_600_000
const VAR_INDEX: Record<RecordVar, 0 | 1 | 2> = { temp: 0, wind: 1, sky: 2 }

export const hourStart = (ms: number): number => Math.floor(ms / HOUR) * HOUR

const r1 = (x: number | null): number | null => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10)

/** A forecast's cover, %, on the station's ladder: FEW 1-2 oktas, SCT 3-4, BKN 5-7, OVC 8. */
export function skyStepFromCover(pct: number | null): number | null {
  if (pct === null || !Number.isFinite(pct)) return null
  if (pct < 6.25) return 0
  if (pct <= 25) return 1
  if (pct <= 50) return 2
  if (pct < 93.75) return 3
  return 4
}

const AMOUNT_STEP: Record<string, number> = { FEW: 1, SCT: 2, BKN: 3, OVC: 4, VV: 4 }

/** A report's most-covering layer as a step; null when it reports none (CLR says nothing above 12,000 ft). */
export function skyStepFromMetar(sky: MetarSky | null): number | null {
  if (sky === null || sky.groups.length === 0) return null
  return Math.max(...sky.groups.map((g) => AMOUNT_STEP[g.amount] ?? 0))
}

function hourOf(b: Board, t: number): { board: Board; hour: RecordHour } {
  const found = b.hours.find((h) => h.t === t)
  if (found !== undefined) return { board: b, hour: found }
  const hour: RecordHour = { t, o: [null, null, null], f: {} }
  return { board: { hours: [...b.hours, hour].sort((a, c) => a.t - c.t) }, hour }
}

/**
 * The calls one source makes at `made` for the hours 1, 6 and 24 h on.
 * `at(t)` is the forecast at `t` (the hour's half past). A call already kept
 * for an hour and lead stays: the first one made is the one that far ahead.
 */
export function addCalls(b: Board, made: Date, src: Source, at: (t: Date) => Triple | null): Board {
  let board: Board = { hours: b.hours.map((h) => ({ ...h, f: { ...h.f } })) }
  const base = hourStart(made.getTime())
  for (const lead of RECORD_LEADS) {
    const t = base + lead * HOUR
    const v = at(new Date(t + HOUR / 2))
    if (v === null || v.every((x) => x === null || !Number.isFinite(x))) continue
    const got = hourOf(board, t)
    board = got.board
    const per = { ...(got.hour.f[src] ?? {}) }
    if (per[lead] !== undefined) continue
    per[lead] = [r1(v[0]), r1(v[1]), v[2] === null ? null : Math.round(v[2])]
    got.hour.f = { ...got.hour.f, [src]: per }
  }
  return board
}

/** The station's reading of one thing, kept against the hour it was made in; the first one in an hour stays. */
export function addTruth(b: Board, v: RecordVar, at: Date, value: number | null): Board {
  if (value === null || !Number.isFinite(value)) return b
  const board: Board = { hours: b.hours.map((h) => ({ ...h, o: [...h.o] as Triple })) }
  const got = hourOf(board, hourStart(at.getTime()))
  const i = VAR_INDEX[v]
  if (got.hour.o[i] === null) got.hour.o[i] = v === 'sky' ? Math.round(value) : r1(value)
  return got.board
}

/** Hours older than RECORD_DAYS go, and calls for hours more than a day and a bit ahead (a clock gone wrong). */
export function pruneBoard(b: Board, now: Date): Board {
  const from = now.getTime() - RECORD_DAYS * 24 * HOUR
  const to = now.getTime() + 26 * HOUR
  return { hours: b.hours.filter((h) => h.t >= from && h.t <= to) }
}

/* ------------------------------------------------------------ the misses */

export interface Miss {
  /** Mean of |forecast − station|: °C, m/s or steps; null with nothing scored. */
  miss: number | null
  /** Hours scored. */
  n: number
}

/** Each pair of call and truth in the window, for one source (and lead, or every lead) and one thing. */
function pairs(b: Board, now: Date, days: number, src: Source, v: RecordVar, lead: Lead | null): number[] {
  const from = now.getTime() - days * 24 * HOUR
  const i = VAR_INDEX[v]
  const out: number[] = []
  for (const h of b.hours) {
    if (h.t < from || h.t > now.getTime()) continue
    const seen = h.o[i]
    if (seen === null) continue
    const per = h.f[src]
    if (per === undefined) continue
    /* Every lead pooled: the hour counts once, at its shortest lead. */
    const leads = lead === null ? RECORD_LEADS : [lead]
    const call = leads.map((l) => per[l]?.[i] ?? null).find((x): x is number => x !== null)
    if (call !== undefined) out.push(call - seen)
  }
  return out
}

export function missOf(b: Board, now: Date, src: Source, v: RecordVar, lead: Lead | null = null, days = SHOW_DAYS): Miss {
  const xs = pairs(b, now, days, src, v, lead)
  return { miss: xs.length === 0 ? null : xs.reduce((a, x) => a + Math.abs(x), 0) / xs.length, n: xs.length }
}

/** Hours in the window with a station reading and at least one call to score against it. */
export function scoredHours(b: Board, now: Date, days = SHOW_DAYS, among: readonly Source[] = SOURCES): number {
  const from = now.getTime() - days * 24 * HOUR
  return b.hours.filter((h) => h.t >= from && h.t <= now.getTime() && RECORD_VARS.some((v) => h.o[VAR_INDEX[v]] !== null && among.some((s) => RECORD_LEADS.some((l) => (h.f[s]?.[l]?.[VAR_INDEX[v]] ?? null) !== null)))).length
}

export interface MissRow {
  src: Source
  /** The lead, for our own rows; null where every lead is pooled. */
  lead: Lead | null
  temp: Miss
  wind: Miss
  sky: Miss
}

/** The page's rows: ours at each lead, then the blend and each model (every lead pooled), the ones with nothing scored left out. */
export function missRows(b: Board, now: Date, days = SHOW_DAYS): MissRow[] {
  const row = (src: Source, lead: Lead | null): MissRow => ({ src, lead, temp: missOf(b, now, src, 'temp', lead, days), wind: missOf(b, now, src, 'wind', lead, days), sky: missOf(b, now, src, 'sky', lead, days) })
  const ours = RECORD_LEADS.map((l) => row('ours', l))
  const rest = (['blend', ...BLEND_MODELS] as const).map((s) => row(s, null))
  return [...ours, ...rest].filter((r) => r.temp.n + r.wind.n + r.sky.n > 0)
}

/* ---------------------------------------------------- the local weights */

/** Per variable, each model's factor on the shared weight. */
export type LocalFactors = Partial<Record<'temp' | 'wind', ReadonlyMap<ModelId, number>>>

/**
 * The phone's own adjustment to the blend's weights, from the last
 * SHOW_DAYS days here. Null (the shared weights stand) under
 * MIN_WEIGHT_HOURS hours scored against the models. Per model: its weight in
 * the blend's shape, 1 / max(FLOOR, s)² with s the root mean square miss,
 * over the mean of the models' weights, held within 1/LOCAL_CAP..LOCAL_CAP.
 * A model with fewer than MIN_WEIGHT_HOURS of its own keeps 1.
 */
export function localFactors(b: Board, now: Date, days = SHOW_DAYS): LocalFactors | null {
  if (scoredHours(b, now, days, BLEND_MODELS) < MIN_WEIGHT_HOURS) return null
  const out: LocalFactors = {}
  for (const v of ['temp', 'wind'] as const) {
    const w = new Map<ModelId, number>()
    for (const m of BLEND_MODELS) {
      const xs = pairs(b, now, days, m, v, null)
      if (xs.length < MIN_WEIGHT_HOURS) continue
      const s = Math.sqrt(xs.reduce((a, x) => a + x * x, 0) / xs.length)
      w.set(m, 1 / Math.max(FLOOR[v], s) ** 2)
    }
    if (w.size < 2) continue
    const mean = [...w.values()].reduce((a, x) => a + x, 0) / w.size
    out[v] = new Map(BLEND_MODELS.map((m) => [m, w.has(m) ? Math.min(LOCAL_CAP, Math.max(1 / LOCAL_CAP, (w.get(m) as number) / mean)) : 1]))
  }
  return out.temp === undefined && out.wind === undefined ? null : out
}
