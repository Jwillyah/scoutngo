/*
 * "DRAMATIC SKY NOW" (Batch SIMPLE-6, H9; 6 Dec, 4:24 PM near Norfolk: a
 * dark, low-hanging deck with a sharp edge and a bright yellow gap under it
 * toward the sun, moving fast. "Crazy… you don't see these often." The app
 * had no way to say so).
 *
 * One more plain label on the rare-light row (Sky › Now, the home Sky tile):
 * "Dramatic sky now · dark deck, bright gap WSW". It fires only on computed
 * evidence, ALL of it at once; no model is asked whether the sky is dramatic:
 *
 *   a deck      a station within NEAR_KM reports broken or overcast at or
 *               under CEILING_FT, the report no older than NOW_STATION_MS
 *               (H13's rule for what may say the sky now)
 *   the gap     the satellite's line toward the sun reads open
 *               (src/core/gapWatch.ts fromSatellite), the line within
 *               GAP_TOWARD_SUN_DEG of the sun's azimuth now, the frame no
 *               older than NOW_SAT_MS
 *   motion      the forecast wind at the deck's layers (each broken or
 *               overcast group under CEILING_FT; the fastest; the models'
 *               pressure levels, src/core/deckMotion.ts windAtHeight, the
 *               hour nearest now) at DRAMA_DECK_KT or more
 *   low sun     the sun under SUN_UNDER_DEG
 *
 * "Shelf-like edge" needs a gust-front or outflow signal. The app has none,
 * so it never says it (`outflow` stays false until one exists). The cloud's
 * name (stratocumulus, altocumulus: by the deck's height) is in the why,
 * never on the face.
 */
import { GAP_TOWARD_SUN_DEG } from './briefing.ts'
import { windAtHeight, type LevelWind } from './deckMotion.ts'
import { compassPoint } from './field.ts'
import { fromSatellite } from './gapWatch.ts'
import type { SatRead } from './goesNowcast.ts'
import { LOW_TOP_FT } from './layerTruth.ts'
import type { MetarSky } from './metar.ts'
import { NOW_SAT_MS, NOW_STATION_MS } from './skyFace.ts'
import { skyStation } from './stationNames.ts'

export const CEILING_FT = 8000
/** "Nearby": the gap watch's own corridor (src/core/gapWatch.ts GAP_CORRIDOR_KM). */
export const NEAR_KM = 25
export const SUN_UNDER_DEG = 15
/*
 * And not under civil dusk (SIMPLE-7, Section 0.2): past −6° there is no sunlight left on a deck to make a bright
 * gap, so the line would claim what the sky cannot show. With 15 kt the 6 Dec fixture fired until 5:44 PM, the sun
 * 10.5° down; the 5 PM hour's winds had hidden it at 20 kt.
 */
export const SUN_OVER_DEG = -6
/*
 * The deck's motion that counts as "moving fast" here: 15 kt (SIMPLE-7, Section 0.2; the batch's
 * first 20 kt was arbitrary, and on 6 Dec the 4 PM hour's 18.7 kt at the deck kept it quiet until
 * 4:31). Its own number, not deckMotion.ts FAST_CLOUD_KT: that one is the stale-report rule's
 * (a report carried off by the wind), a different question, and stays 20.
 */
export const DRAMA_DECK_KT = 15
const KT_PER_MPS = 3600 / 1852
const FT_PER_M = 1 / 0.3048

export interface DramaStation {
  sky: MetarSky
  at: Date
  /** From the spot, km; null when not known (then it does not count). */
  km: number | null
  /** From the spot, degrees; for the why only. */
  bearingDeg?: number | null
}

export interface DramaIn {
  now: Date
  stations: readonly DramaStation[]
  /** The satellite's read of the line toward the sun, and that line's azimuth. */
  sat: { read: SatRead; azimuthDeg: number } | null
  /** The forecast winds by height for the hour nearest now (deckMotion.ts windsNear); null: not known, nothing fires. */
  winds: readonly LevelWind[] | null
  sunAltDeg: number
  sunAzDeg: number
  /** A gust-front or outflow signal: none in the app, so false. */
  outflow?: boolean
}

export interface Drama {
  /** "Dramatic sky now". */
  head: string
  /** "dark deck, bright gap WSW". */
  line: string
  /** The evidence, cloud names included: what "why" shows. */
  why: string
}

const apart = (a: number, b: number): number => Math.abs(((((a - b) % 360) + 540) % 360) - 180)
const ftWords = (n: number) => `${(Math.round(n / 100) * 100).toLocaleString('en-US')} ft`
/** The deck's name by its base: a low deck under LOW_TOP_FT is stratocumulus, a mid one altocumulus. */
export const deckName = (baseFt: number): string => (baseFt < LOW_TOP_FT ? 'stratocumulus' : 'altocumulus')

export function dramaticSky(i: DramaIn): Drama | null {
  if (!(i.sunAltDeg < SUN_UNDER_DEG) || !(i.sunAltDeg >= SUN_OVER_DEG)) return null
  const n = i.now.getTime()
  /* The deck: the lowest broken or overcast base at or under CEILING_FT, from the nearest fresh report that has one. */
  const decks = i.stations
    .filter((s) => s.km !== null && s.km <= NEAR_KM && n - s.at.getTime() <= NOW_STATION_MS && s.at.getTime() <= n + 5 * 60_000)
    .flatMap((s) => {
      const g = s.sky.groups.find((x) => (x.amount === 'BKN' || x.amount === 'OVC') && x.baseFt <= CEILING_FT)
      return g === undefined ? [] : [{ s, g }]
    })
    .sort((a, b) => (a.s.km as number) - (b.s.km as number))
  const deck = decks[0]
  if (deck === undefined) return null
  /* The gap toward the sun, from the satellite. */
  if (i.sat === null || n - i.sat.read.at.getTime() > NOW_SAT_MS || apart(i.sat.azimuthDeg, i.sunAzDeg) > GAP_TOWARD_SUN_DEG) return null
  const gap = fromSatellite(i.sat.read.samples, i.sat.read.groundC)
  if (gap.says !== 'open') return null
  /*
   * The deck's motion: the forecast wind at its layers, the fastest of them. A deck reported in layers
   * (6 Dec, KCPK 4:15 PM: BKN040 BKN046 BKN070) moves with all of them; its base alone read 19 kt
   * when the 7,000 ft layer ran 22 kt.
   */
  const layers = deck.s.sky.groups.filter((x) => (x.amount === 'BKN' || x.amount === 'OVC') && x.baseFt <= CEILING_FT)
  const winds = i.winds
  const speeds = winds === null ? [] : layers.flatMap((x) => { const w = windAtHeight(winds, x.baseFt / FT_PER_M); return w === null ? [] : [{ mps: w.mps, ft: x.baseFt }] })
  if (speeds.length === 0) return null
  const w = speeds.reduce((a, b) => (b.mps > a.mps ? b : a))
  const kt = w.mps * KT_PER_MPS
  if (kt < DRAMA_DECK_KT) return null
  const toward = compassPoint(i.sunAzDeg)
  const amount = deck.g.amount === 'BKN' ? 'Broken' : 'Overcast'
  const where = `${skyStation(deck.s.sky)}${deck.s.km === null ? '' : `, ${Math.round(deck.s.km)} km${deck.s.bearingDeg == null ? '' : ` ${compassPoint(deck.s.bearingDeg)}`}`}, ${Math.max(0, Math.round((n - deck.s.at.getTime()) / 60_000))} min old`
  const why = [
    `${amount} ${ftWords(deck.g.baseFt)} (${deckName(deck.g.baseFt)}) at ${where}`,
    `the satellite sees the way to the ${toward} clear past ${Math.round(gap.edgeKm ?? 0)} km`,
    `the deck moving ${Math.round(kt)} kt (the forecast wind at ${ftWords(w.ft)})`,
    `the sun ${Math.max(0, Math.round(i.sunAltDeg))}° up`,
  ].join(' · ')
  return { head: 'Dramatic sky now', line: `${i.outflow === true ? 'shelf-like edge' : 'dark deck'}, bright gap ${toward}`, why }
}
