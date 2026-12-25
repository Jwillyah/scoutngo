/*
 * THE FROZEN CALLS (LEDGER-0, 1). One file per spot per event,
 * public/record/calls/YYYY-MM-DD/<spot>-<event>.json, holding every lead it
 * has so far. A lead is frozen once, at 72, 24 or 6 hours before the event,
 * and never rewritten: a later run only adds the next lead (mergeLead), and
 * leadsKept fails the run when a lead already in the file would change.
 *
 * Pure: no network, no clock but the `now` it is handed.
 */
import { beachWindFrom, type BeachWindFrom } from '../beachWind.ts'
import type { LatLon } from '../geo.ts'

export type RecordEvent = 'sunrise' | 'sunset' | 'moonrise'
export const LEADS_H = [72, 24, 6] as const
export type LeadH = (typeof LEADS_H)[number]
export interface SkyCallRec {
  /** The step called, 1-5, and the steps the record grades it by (src/core/skyStep.ts recordSteps). */
  step: number
  lo: number
  hi: number
  words: string | null
  confidence: string | null
  call: 'Go' | 'Maybe' | 'Skip'
  agree: number
  of: number
  why: string
  colorFrom: string | null
  colorTo: string | null
  /** The way the spot looks, and the sun's azimuth at the event, degrees. */
  facing: number
  sunAzimuth: number
  /** What the cause rules read (src/core/record/causes.ts). */
  floor: boolean
  capped: boolean
  anyModelCloud: boolean
}

export interface SurfCallRec {
  lowFt: number
  highFt: number
  centerFt: number
  rating: string
  tag: string
  periodS: number
  fromDeg: number
  /** The raw model at the beach cell: Open-Meteo Marine's wave height at the hour, feet, before any transform. */
  rawFt: number | null
}

export interface WindCallRec {
  kt: number | null
  gustKt: number | null
  fromDeg: number | null
  /** Offshore, Cross-offshore, Cross, Cross-onshore, Onshore (src/core/briefing.ts windTag). */
  cls: string | null
}

/*
 * WHICH WIND THE CALL READ (SIMPLE-8d-2i, 3, for the record). The surf's wind
 * is picked by one selector (src/core/beachWind.ts beachWindFrom): a coastal
 * station first, then the model at the beach cell, the inland airport last.
 * A frozen lead keeps which one it read and where: a station's id, or the
 * model's cell as asked ("open-meteo 36.85,-75.98", the spot's public
 * coordinate at the app's 2 decimals). Leads frozen before this have no
 * source, and none is ever added to them (mergeLead): their source is not
 * known, never guessed.
 */
export interface WindSourceRec {
  kind: BeachWindFrom
  id: string
}

/** The frozen call's wind: the forecast, and which wind it read. */
export type FrozenWindRec = WindCallRec & { source?: WindSourceRec | null }

/** The model's beach cell as the freeze asks it (src/lib/tideSheetData.ts briefWindUrl rounds to 2 decimals). */
export const modelCellId = (at: LatLon): string => `open-meteo ${at.lat.toFixed(2)},${at.lon.toFixed(2)}`

export interface WindReadIn {
  id: string
  kt: number | null
}

/** The wind the call read, by the app's own selector; null when none of the three is known. */
export function windSource(i: { coastal: WindReadIn | null; model: WindReadIn | null; inland: WindReadIn | null }): WindSourceRec | null {
  const kind = beachWindFrom({ coastalKt: i.coastal?.kt ?? null, modelKt: i.model?.kt ?? null, inlandKt: i.inland?.kt ?? null })
  const from = kind === null ? null : i[kind]
  return kind === null || from == null ? null : { kind, id: from.id }
}

export interface TideTurn {
  at: string
  ft: number
}

export interface TideCallRec {
  station: { id: string; name: string }
  high: TideTurn | null
  low: TideTurn | null
}

export interface MoonCallRec {
  at: string
  azimuth: number
  litPct: number
  /** Cloud toward the moon at rise (src/core/moonVisible.ts): likely, possible, unlikely; null when the forecast did not say. */
  cloud: string | null
}

export interface Lead {
  /** The run that froze it. */
  frozenAt: string
  hoursAhead: number
  sha: string | null
  /** Model run times as the services report them; a name with null was asked and did not say. */
  runs: Record<string, string | null>
  sky?: SkyCallRec | null
  surf?: SurfCallRec | null
  wind?: FrozenWindRec | null
  tempF?: number | null
  rainPct?: number | null
  tide?: TideCallRec | null
  moon?: MoonCallRec | null
}

export interface CallFile {
  v: 1
  spot: string
  event: RecordEvent
  /** The event's local date (America/New_York). */
  date: string
  /** The event's instant, to the minute. */
  at: string
  leads: Partial<Record<`${LeadH}`, Lead>>
}

/**
 * The lead due now for an event, or null. Each lead is a bucket: 72 is frozen
 * between 72 and 24 h ahead, 24 between 24 and 6, 6 between 6 and the event.
 * The hourly run freezes a bucket the first time it finds the event inside
 * it, so in the normal run a lead is frozen within the hour of its moment; a
 * late or by-hand run still freezes it, and the lead keeps its real
 * `hoursAhead`. Nothing is frozen once the event has come.
 */
export function leadDue(eventAt: Date, now: Date, have: readonly string[]): LeadH | null {
  const ahead = (eventAt.getTime() - now.getTime()) / 3_600_000
  if (ahead <= 0 || ahead > LEADS_H[0]) return null
  const bucket = [...LEADS_H].reverse().find((l) => ahead <= l) ?? null
  return bucket === null || have.includes(String(bucket)) ? null : bucket
}

/** The file with the lead added. A lead already there is kept as it is, whatever the new one says. */
export function mergeLead(file: CallFile, lead: LeadH, value: Lead): CallFile {
  const key = String(lead) as `${LeadH}`
  if (file.leads[key] !== undefined) return file
  return { ...file, leads: { ...file.leads, [key]: value } }
}

const canon = (x: unknown): string => JSON.stringify(x, (_k, v: unknown) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : v))

/** The leads in `before` that `after` dropped or changed; empty when every frozen lead is kept byte for byte (as data). */
export function leadsChanged(before: CallFile, after: CallFile | null): string[] {
  const out: string[] = []
  for (const [k, v] of Object.entries(before.leads)) {
    const now = after?.leads[k as `${LeadH}`]
    if (now === undefined) out.push(`${before.spot}-${before.event} ${before.date}: lead ${k} h removed`)
    else if (canon(now) !== canon(v)) out.push(`${before.spot}-${before.event} ${before.date}: lead ${k} h changed`)
  }
  if (after !== null && (after.at !== before.at || after.spot !== before.spot || after.event !== before.event)) out.push(`${before.spot}-${before.event} ${before.date}: the event itself changed`)
  return out
}

export const callPath = (date: string, spot: string, event: RecordEvent): string => `calls/${date}/${spot}-${event}.json`
