/*
 * SKY › SUNSET / SUNRISE, "MORE DETAILS" (Batch SIMPLE-4, Section 5.8; Jwilly,
 * 30 Nov 4:02 PM: fewer taps). One short section on the same page, not a
 * second page: the best window and the deepest time, then three plain "why"
 * lines, each from a value the page already holds:
 *
 *   Deck     its height and where it is (over you, or its lit edge so far
 *            toward the sun), the station's when it reported one
 *   Gap      toward the sun: yes · partly · no
 *   Station  what the nearest station reports now, and how old it is
 *
 * Never a value that was not given: a dash and "the forecast did not say".
 * Nothing here says the sky is clear of anything.
 */
import { compassPoint } from './field.ts'
import { cloudHeightWords, cloudLayerName, distanceWords, M_PER_FT } from './cloudLayerName.ts'
import { airportName } from './stationNames.ts'

export interface EventDetailsIn {
  /** The colour's window and its deepest minute, from the one sky call; null where it has none. */
  colorFrom: Date | null
  colorTo: Date | null
  deepest: Date | null
  /** False while there is no forecast read for the event at all: every line then says so. */
  forecast: boolean
  /** The deck the call speaks for; null when the forecast has none over you to light. */
  deck: { baseFt: number; measured: boolean; by: string | null; coverPct: number | null; reachKm: number | null } | null
  /** The sun's bearing at the event, for "lit edge 9 mi WSW". */
  sunDeg: number | null
  gap: 'open' | 'partial' | 'closed' | null
  /**
   * The station that answered ("KNTU"), its report's time, what it reports ("broken 3,000 ft") and its age; null
   * with none fresh. SIMPLE-8d-0, 2: the line names the source used, "KNTU 4:51 PM", or "model · no station report".
   */
  station: { name: string; at: Date; words: string; ageMin: number } | null
  /** Whether the station has been asked yet: until it answers, it is being asked, not missing. */
  stationAsked: boolean
  miles: boolean
  clock: (d: Date) => string
}

export interface EventDetails {
  /** "Best 4:52–5:14 PM · deepest 5:03 PM". */
  window: string
  why: [deck: string, gap: string, station: string]
}

const NOT_SAID = '— the forecast did not say'
/** SIMPLE-8d-0, 2: no station near answered, so what the page shows is the model's. */
export const NO_STATION_SOURCE = 'model · no station report'

export function eventDetails(i: EventDetailsIn): EventDetails {
  const window =
    i.colorFrom !== null && i.colorTo !== null
      ? `Best ${i.clock(i.colorFrom)}–${i.clock(i.colorTo)}${i.deepest === null ? '' : ` · deepest ${i.clock(i.deepest)}`}`
      : i.forecast
        ? 'No color window in the forecast'
        : `Best window ${NOT_SAID}`
  const d = i.deck
  const where =
    d === null
      ? ''
      : d.by !== null
        ? ` over you (${airportName(d.by)})`
        : `, ${d.coverPct === null ? '' : `${Math.round(d.coverPct)}% `}over you${d.reachKm === null || d.reachKm < 1 || i.sunDeg === null ? '' : `, lit edge ${distanceWords(d.reachKm, i.miles)} ${compassPoint(i.sunDeg)}`}`
  const deck =
    d !== null
      ? `Deck: ${cloudLayerName(d.baseFt)} ${d.measured ? '' : 'about '}${cloudHeightWords(d.baseFt * M_PER_FT, i.miles)}${where}`
      : i.forecast
        ? 'Deck: none over you to light in the forecast'
        : `Deck ${NOT_SAID}`
  const gap = !i.forecast
    ? `Gap toward the sun ${NOT_SAID}`
    : d === null
      ? 'Gap toward the sun: no deck, so no gap needed'
      : i.gap === null
        ? `Gap toward the sun ${NOT_SAID}`
        : `Gap toward the sun: ${i.gap === 'open' ? 'yes' : i.gap === 'partial' ? 'partly' : 'no'}`
  const station =
    i.station !== null
      ? `Station now: ${i.station.name} ${i.clock(i.station.at)} · ${i.station.words} · ${i.station.ageMin} min ago`
      : i.stationAsked
        ? `Station now: ${NO_STATION_SOURCE}`
        : 'Station now: asking the nearest station…'
  return { window, why: [deck, gap, station] }
}
