/*
 * SETTINGS › HOW ACCURATE ARE WE? (SIMPLE-8, 4.2), SAID. The numbers are
 * src/core/scoreboard.ts's; this puts them in the user's units and the
 * house's words (docs/words.md). A miss with nothing scored is a dash, never
 * a zero; fewer than MIN_SHOW_HOURS scored hours, no table at all.
 */
import { localFactors, MIN_SHOW_HOURS, MIN_WEIGHT_HOURS, missRows, RECORD_DAYS, scoredHours, SHOW_DAYS, type Board, type Miss } from '../core/scoreboard.ts'
import { BLEND_MODELS, MODEL_LABEL, type ModelId } from '../core/modelSkill.ts'
import { windIn, windUnitLabel, type Units } from './units.ts'

export interface AccuracyCell {
  /** "1.8", or "—" with nothing scored. */
  miss: string
  /** "42 h", or "" with nothing scored. */
  n: string
}

export interface AccuracyRow {
  label: string
  temp: AccuracyCell
  wind: AccuracyCell
  sky: AccuracyCell
}

export interface AccuracyView {
  /** Hours scored here over the last SHOW_DAYS days. */
  hours: number
  enough: boolean
  /** "Not enough yet · 9 hours scored", or "142 hours scored · last 7 days". */
  headline: string
  /** The table's heads: "Temp °F", "Wind kt", "Sky step". */
  heads: { temp: string; wind: string; sky: string }
  rows: AccuracyRow[]
  /** How the blend uses this record. */
  blendLine: string
}

const DASH = '—'
const hoursWord = (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'}`

function cell(m: Miss, f: (x: number) => number | null): AccuracyCell {
  const v = m.miss === null ? null : f(m.miss)
  return v === null ? { miss: DASH, n: '' } : { miss: v.toFixed(1), n: `${m.n} h` }
}

export function accuracyView(b: Board, now: Date, units: Units): AccuracyView {
  const hours = scoredHours(b, now)
  const enough = hours >= MIN_SHOW_HOURS
  /* A miss is a difference: °F is 1.8 of a °C, with no 32 to add. */
  const deg = (c: number) => (units.temperature === 'F' ? c * 1.8 : c)
  const wind = (mps: number) => windIn(mps, units.wind)
  const label = (src: string, lead: number | null) => (src === 'ours' ? `Ours, ${lead} h ahead` : src === 'blend' ? 'Blend' : MODEL_LABEL[src as ModelId])
  const rows = enough ? missRows(b, now).map((r) => ({ label: label(r.src, r.lead), temp: cell(r.temp, deg), wind: cell(r.wind, wind), sky: cell(r.sky, (x) => x) })) : []
  const models = scoredHours(b, now, SHOW_DAYS, BLEND_MODELS)
  const blendLine =
    localFactors(b, now) === null
      ? `The blend keeps its usual weights until ${MIN_WEIGHT_HOURS} hours are scored against the models here (${models} so far).`
      : 'The blend leans on this week here: a model that has been closer counts more, at most twice as much or half as much.'
  return {
    hours,
    enough,
    headline: enough ? `${hoursWord(hours)} scored · last ${SHOW_DAYS} days` : `Not enough yet · ${hoursWord(hours)} scored`,
    heads: { temp: `Temp °${units.temperature}`, wind: `Wind ${windUnitLabel(units.wind)}`, sky: 'Sky step' },
    rows,
    blendLine,
  }
}

/** Under "Not enough yet": what fills it. */
export const ACCURACY_EMPTY = 'It fills in as you use the app here: each hour it is open, our forecast for the hours ahead is kept, and checked when the station reports them.'

/** The page's foot: what is scored against what, and where it is kept. */
export const ACCURACY_HOW =
  `Each hour the app is open, what we said 1, 6 and 24 hours before, against the nearest station’s report under an hour old. The miss is the mean difference, either way. Sky is in steps from clear to overcast, scored when the station reports a cloud layer. Kept on this phone for ${RECORD_DAYS} days; nothing is sent.`
