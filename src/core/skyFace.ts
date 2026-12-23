/*
 * THE SKY PAGE SAYS ONE THING (Batch SIMPLE-6, H13; 6 Dec 4:57 PM near
 * Norfolk, sunset 4:47 PM).
 *
 * The Sunset tab said "Color unlikely" over "The mid deck and the high cloud
 * are lit from under through a gap toward the sun.", and "pink ENE behind
 * you" in the headline's subline; Now said "Overcast" over a Clouds row of
 * "Scattered 7,500 ft · KNTU 62 min". Two sources for each fact
 * (docs/failure-modes.md, A):
 *
 *   the headline  the one call (src/core/skyCall.ts): the models' verdict
 *                 after the satellite, the stations, their doubt, the fog
 *                 and the hold
 *   the why       the picture's sentence, from the models' verdict alone
 *                 (its mean sky's layers that fire, its lead layer's gap)
 *   the pink      the mean sky's afterglow read, never the verdict's own
 *                 rule for it (2 of 5 named models, or best match)
 *   Now's word    the worst group of a report up to 75 min old (KNTU 2056Z
 *                 SCT075 BKN200 OVC250: "Overcast"), its row the deck under
 *                 20,000 ft of the same report ("Scattered 7,500 ft")
 *
 * Here each is derived from one state. The picture lights only what the call
 * lights (src/core/skyScene.ts takes the call and its why); the opposite
 * sky's line only when its own rule holds and the call stands, a line of its
 * own; Now's word from a report under NOW_STATION_MS, else the satellite's
 * frame over you, else the forecast, and the station's row says its age.
 */
import type { CallRead } from './briefing.ts'
import { cloudLayerOfFt } from './cloudLayerName.ts'
import { afterglowWords, leadLayer, type FireVerdict } from './fireOutlook.ts'
import { FAST_DECK_FRESH_MS } from './deckMotion.ts'
import { compassPoint } from './field.ts'
import { NOWCAST_FROM_MS } from './goesNowcast.ts'
import type { FogHour } from './fogRisk.ts'
import type { SatRead } from './goesNowcast.ts'
import type { CloudGroup, MetarSky } from './metar.ts'
import { DECK_HEIGHT_M } from './skyFire.ts'
import { plainReason } from './skyPage.ts'
import { skyScene, type SceneLayerIn, type SkySceneOut } from './skyScene.ts'
import type { StationDoubt } from './skyNow.ts'
import { skyCell } from './statStrip.ts'
import { stationWord } from './skyWord.ts'
import { skyStation } from './stationNames.ts'

const FT_PER_M = 3.28084
/** The gap's words when no station along the sun's line and no satellite frame could read it (src/core/briefing.ts gapTowardSun). */
const NO_GAP_EVIDENCE = /no station or satellite can say/
const AMOUNT_RANK: Record<CloudGroup['amount'], number> = { FEW: 1, SCT: 2, BKN: 3, OVC: 4, VV: 4 }

/** The deck a report speaks for, under 20,000 ft: its lowest broken or overcast (the ceiling), else its most covering, the lower of two alike. */
export function deckOf(groups: readonly CloudGroup[]): CloudGroup | null {
  const under = groups.filter((g) => g.baseFt < 20_000)
  const ceiling = under.filter((g) => AMOUNT_RANK[g.amount] >= 3).sort((a, b) => a.baseFt - b.baseFt)[0]
  return ceiling ?? [...under].sort((a, b) => AMOUNT_RANK[b.amount] - AMOUNT_RANK[a.amount] || a.baseFt - b.baseFt)[0] ?? null
}

/* ------------------------------------------------------ the event tabs */

export interface EventFaceIn {
  kind: 'sunrise' | 'sunset'
  event: Date | null
  /** The one call's read (held, doubted, fogged): the headline's. */
  read: CallRead | null
  verdict: FireVerdict | null
  doubt: StationDoubt | null
  fog: { hour: FogHour; dropped: boolean; line: string | null } | null
  sun: { azimuth: number; altitude: number } | null
  /** The station's report when it is the call's (fresh, the event within 3 h), else null. */
  station: { sky: MetarSky } | null
  facingDeg: number | null
  miles: boolean
  loading: boolean
  clock: (d: Date) => string
  /** The page's clock: with it, a gap nothing can read yet is said as when the satellite looks (SIMPLE-8, 4.4). */
  now?: Date
  /** SIMPLE-8d-2e 3: the airport reported clear in the last 2 h (src/core/briefing.ts stationSaysClear); it wins over a model's thin low or mid band. */
  stationClear?: boolean
}

export interface EventFace {
  scene: SkySceneOut | null
  /** The one why line under the headline, from the call's own state; null when there is nothing to say why with (SIMPLE-8, 4.4). */
  why: string | null
  whyFrom: 'fog' | 'gap' | 'doubt' | 'scene'
  /**
   * The opposite sky, a line of its own (never in the headline's subline):
   * only when the verdict's own afterglow rule holds (it counts: 2 of the
   * named models, or best match) and the call it is part of stands (Possible
   * or Likely). Null otherwise.
   */
  behind: string | null
}

export function eventFace(f: EventFaceIn): EventFace {
  const { read, verdict, doubt, fog } = f
  const call = read?.call ?? null
  const lead = verdict === null ? null : leadLayer(verdict)
  const near = f.station === null ? null : deckOf(f.station.sky.groups)
  const stationDeck = near !== null && near.amount !== 'FEW' ? near : null
  const stationLayer = stationDeck === null ? null : cloudLayerOfFt(stationDeck.baseFt)
  /* Every layer of the call's mean sky at its height; a fresh station deck takes the place of the models' layer its height is in. */
  const layers: SceneLayerIn[] = [
    ...(verdict?.sky.layers ?? [])
      .filter((l) => l.layer !== stationLayer)
      .map((l) => ({ layer: l.layer, baseFt: l.heightM * FT_PER_M, cover: l.cover, lit: l.fires, measured: l.heightM !== DECK_HEIGHT_M[l.layer], by: null })),
    ...(stationDeck === null || stationLayer === null
      ? []
      : [{ layer: stationLayer, baseFt: stationDeck.baseFt, cover: null, lit: verdict?.sky.layers.find((l) => l.layer === stationLayer)?.fires === true, measured: true, by: f.station === null ? null : skyStation(f.station.sky) }]),
  ]
  const gap = read?.confirmed === true ? 'open' : (lead?.gap ?? null)
  const fogAtEvent = fog === null ? null : { level: fog.hour.level, kind: fog.hour.kind }
  const callWhy = plainReason(read?.why ?? null)
  const scene = skyScene({ kind: f.kind, sunAzDeg: f.sun?.azimuth ?? null, sunAltDeg: f.sun?.altitude ?? null, call, why: callWhy, layers, gap, fog: fogAtEvent, facingDeg: f.facingDeg, miles: f.miles, stationClear: f.stationClear === true })
  /* ONE why line: the fog's drop, else the gap the call was refused on, else the station's doubt, else the picture's own sentence (the call's). */
  const gapRaw = read !== null && read.why.startsWith('Not Likely: ') ? read.why.slice('Not Likely: '.length).split('. ')[0] : null
  /*
   * SIMPLE-8, 4.4 (9 Dec sunrise): "Gap to the ESE: no station or satellite can say" read as nonsense. A gap with
   * no evidence is no why: before the satellite's window (src/core/goesNowcast.ts, from 3 h before the event) it
   * says when the satellite looks; after it, the station's doubt if there is one, else no why line at all.
   */
  const unread = gapRaw !== null && NO_GAP_EVIDENCE.test(gapRaw)
  const leadMs = f.now === undefined || f.event === null ? null : f.event.getTime() - f.now.getTime()
  const notYet = unread && leadMs !== null && leadMs > NOWCAST_FROM_MS && f.event !== null && f.sun !== null
  const gapWhy = !unread ? gapRaw : notYet && f.event !== null && f.sun !== null ? `Can't see the ${compassPoint(f.sun.azimuth)} horizon yet · the satellite looks from ${f.clock(new Date(f.event.getTime() - NOWCAST_FROM_MS))}` : null
  const whyText = unread
    ? (fog?.line ?? gapWhy ?? doubt?.line ?? null)
    : (fog?.line ?? gapWhy ?? doubt?.line ?? scene?.sentence ?? callWhy ?? (f.loading ? 'Reading the forecast…' : 'The forecast did not say.'))
  const why = whyText === null ? null : /[.…]$/.test(whyText) ? whyText : `${whyText}.`
  const whyFrom = fog?.line != null ? 'fog' : gapWhy !== null || (unread && doubt === null) ? 'gap' : doubt !== null ? 'doubt' : 'scene'
  const glow = verdict?.afterglow ?? null
  const behind = f.event === null || glow === null || !glow.counts || (call !== 'Go' && call !== 'Maybe') ? null : afterglowWords(verdict, f.clock)
  return { scene, why, whyFrom, behind }
}

/* ------------------------------------------------------------------ Now */

/**
 * A report this old does not say the sky NOW (Batch SIMPLE-5, A1; the fast
 * deck's own limit, src/core/deckMotion.ts FAST_DECK_FRESH_MS). Under it the
 * station's word is Now's; over it the report is still shown, with its age.
 */
export const NOW_STATION_MS = FAST_DECK_FRESH_MS
/** The satellite's frame says the sky now within this of now, and only when it was carried to an event this close (a read for the event, src/lib/goesNowcast.ts, is advected to it). */
export const NOW_SAT_MS = 45 * 60_000
/** The satellite's cold share over you (0-50 km) for its words. */
export const SAT_OVER_MOST = 0.85
export const SAT_OVER_SOME = 0.15

export type NowFrom = 'station' | 'satellite' | 'forecast'

export interface NowSky {
  /** Now's word, "Overcast", "Cloud overhead"; null when nothing can say. */
  word: string | null
  from: NowFrom | null
  /** The report that may speak for now (under NOW_STATION_MS), else null. */
  station: { sky: MetarSky; at: Date } | null
  /** The report's age, minutes; null with no report. */
  ageMin: number | null
  /** The Clouds row's detail for a report: "KNTU · 19 min", "KNTU · 62 min old" past NOW_STATION_MS. */
  stationDetail: string | null
}

/** The satellite's words for the cloud over you: infrared sees mid and high cloud, so it never says there is none at all. */
export function satNowWord(sat: SatRead): string {
  return sat.overCold >= SAT_OVER_MOST ? 'Cloud overhead' : sat.overCold >= SAT_OVER_SOME ? 'Some cloud overhead' : 'No mid or high cloud'
}

/**
 * Now's sky. `station`: the latest report (any age up to the page's 75 min);
 * `sat`: the satellite read kept for the current event, and that event;
 * `model`: the forecast's layers now.
 */
export function nowSky(
  station: { sky: MetarSky; at: Date } | null,
  sat: { read: SatRead; event: Date } | null,
  model: { low: number | null; mid: number | null; high: number | null } | null,
  now: Date,
): NowSky {
  const ageMs = station === null ? null : now.getTime() - station.at.getTime()
  const ageMin = ageMs === null ? null : Math.max(0, Math.round(ageMs / 60_000))
  const usable = station !== null && ageMs !== null && ageMs <= NOW_STATION_MS ? station : null
  const stationDetail = station === null ? null : `${skyStation(station.sky)} · ${ageMin} min${usable === null ? ' old' : ''}`
  if (usable !== null) return { word: stationWord(usable.sky), from: 'station', station: usable, ageMin, stationDetail }
  const satNow =
    sat !== null && Math.abs(now.getTime() - sat.read.at.getTime()) <= NOW_SAT_MS && Math.abs(sat.event.getTime() - sat.read.at.getTime()) <= NOW_SAT_MS ? sat.read : null
  if (satNow !== null) return { word: satNowWord(satNow), from: 'satellite', station: null, ageMin, stationDetail }
  const word = skyCell(model)
  return { word, from: word === null ? null : 'forecast', station: null, ageMin, stationDetail }
}
