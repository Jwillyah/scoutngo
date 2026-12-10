/*
 * "OUR RECORD", THE PUBLIC PAGE'S FILE (SIMPLE-8, 4.2; docs/our-record.md B).
 * The schema a daily job on our side will write per region, and the rules the
 * page reads it by. THE JOB IS NOT BUILT: where it runs is Jwilly's decision
 * (docs/our-record.md, open question 1). Until a file is published the page
 * says "No record yet", never a rate.
 *
 * Honest by construction: a section with fewer than its `need` samples shows
 * the count ("12 of 30 days scored"), not a rate; a section the file leaves
 * out says it is not scored yet; every rate carries its sample size.
 */

export const OUR_RECORD_SCHEMA = 'scoutngo.our-record/1'

/** The sections, in the page's order (docs/our-record.md B). */
export const RECORD_SECTIONS = ['now', 'rain', 'surf', 'tide', 'color', 'fog', 'drone'] as const
export type RecordSectionId = (typeof RECORD_SECTIONS)[number]

export const SECTION_TITLE: Record<RecordSectionId, string> = {
  now: 'Temperature, wind and sky now',
  rain: 'Rain',
  surf: 'Surf size',
  tide: 'Tide',
  color: 'Sky color',
  fog: 'Fog',
  drone: 'Wind at 400 ft',
}

/** One day's mark in the 30-day strip: called right, within one step, missed, or not scored. */
export type DayMark = 'hit' | 'near' | 'miss' | null

export interface RecordSection {
  id: RecordSectionId
  /** Called right (the same step, or within the stated tolerance). */
  exact: { hits: number; of: number }
  /** Within one step. */
  oneStep: { hits: number; of: number }
  /** Samples a rate needs; fewer, the count is shown instead. */
  need: number
  /** What a sample is: "days", "hours", "tides". */
  unit: string
  /** The last 30 days, oldest first. */
  days: DayMark[]
  /** The latest misses, newest first: "8 Dec · Fair called · Surfline Poor · buoy 1.6 ft". */
  misses: string[]
}

export interface OurRecordFile {
  schema: typeof OUR_RECORD_SCHEMA
  region: string
  /** ISO instant it was made. */
  generated: string
  window: { from: string; to: string; days: number }
  /** The curated spots it covers, by name. */
  spots: string[]
  sections: RecordSection[]
}

const isCount = (x: unknown): x is { hits: number; of: number } => {
  const c = x as { hits?: unknown; of?: unknown } | null
  return c !== null && typeof c === 'object' && Number.isInteger(c.hits) && Number.isInteger(c.of) && (c.hits as number) >= 0 && (c.of as number) >= (c.hits as number)
}

/** The file, checked; anything malformed is no file at all (the page then says "No record yet"). */
export function validateOurRecord(raw: unknown): OurRecordFile | null {
  const f = raw as Partial<OurRecordFile> | null
  if (f === null || typeof f !== 'object' || f.schema !== OUR_RECORD_SCHEMA || typeof f.region !== 'string' || typeof f.generated !== 'string' || Number.isNaN(Date.parse(f.generated))) return null
  if (f.window === undefined || typeof f.window.from !== 'string' || typeof f.window.to !== 'string' || !Number.isInteger(f.window.days)) return null
  if (!Array.isArray(f.spots) || !f.spots.every((s) => typeof s === 'string') || !Array.isArray(f.sections)) return null
  const sections: RecordSection[] = []
  for (const s of f.sections as unknown[]) {
    const x = s as Partial<RecordSection>
    if (!RECORD_SECTIONS.includes(x.id as RecordSectionId) || !isCount(x.exact) || !isCount(x.oneStep) || !Number.isInteger(x.need) || typeof x.unit !== 'string') return null
    if (!Array.isArray(x.days) || !x.days.every((d) => d === null || d === 'hit' || d === 'near' || d === 'miss')) return null
    if (!Array.isArray(x.misses) || !x.misses.every((m) => typeof m === 'string')) return null
    sections.push({ id: x.id as RecordSectionId, exact: x.exact, oneStep: x.oneStep, need: x.need as number, unit: x.unit, days: x.days.slice(-30), misses: x.misses.slice(0, 5) })
  }
  return { schema: OUR_RECORD_SCHEMA, region: f.region, generated: f.generated, window: f.window, spots: f.spots, sections }
}

export interface SectionView {
  id: RecordSectionId
  title: string
  /** "83% exact · 96% within one step · 30 days", "12 of 30 days scored", or "Not scored yet". */
  line: string
  rated: boolean
  days: DayMark[]
  misses: string[]
}

const pct = (c: { hits: number; of: number }) => `${Math.round((100 * c.hits) / c.of)}%`

/** Every section in the page's order, whether the file has it or not. */
export function recordView(file: OurRecordFile | null): SectionView[] {
  return RECORD_SECTIONS.map((id) => {
    const s = file?.sections.find((x) => x.id === id)
    if (s === undefined || s.exact.of === 0) return { id, title: SECTION_TITLE[id], line: 'Not scored yet', rated: false, days: [], misses: [] }
    if (s.exact.of < s.need) return { id, title: SECTION_TITLE[id], line: `${s.exact.of} of ${s.need} ${s.unit} scored`, rated: false, days: s.days, misses: s.misses }
    return { id, title: SECTION_TITLE[id], line: `${pct(s.exact)} exact · ${pct(s.oneStep)} within one step · ${s.exact.of} ${s.unit}`, rated: true, days: s.days, misses: s.misses }
  })
}
