/*
 * THE TODAY BRIEFING, AS ARITHMETIC (Batch H, Section 2).
 *
 * Open the app and know in three seconds what is worth shooting today,
 * tonight and this week. Every number here comes from code: the Sky fire
 * verdict (src/core/fireOutlook.ts), suncalc, NOAA's tide extremes, Open-
 * Meteo's sea and wind. Nothing is the model's; the mockup's numbers were
 * samples.
 *
 * THE CALL. Go, Maybe or Skip, from the Sky fire verdict, with an accuracy
 * bar (item 4): no Go without a lit canvas (the colour clock has a glow) AND
 * a nowcast within CONFIRM_WITHIN_MS of the event that does not close the
 * gap. A station sees only straight up, so what it can confirm depends on
 * the lit layer: under lit mid or high cloud, no overcast low deck over you
 * (a low lid under the canvas); when the lit canvas IS the low deck, as on
 * 29 Oct (KORF OVC034 and it fired), no deck under LOW_LID_M (scud or fog
 * under it, as on 11 Oct's OVC008). The satellite look toward the sun
 * (GOES) is not in yet: Batch H's report says so. A
 * forecast that says "likely" a day out is a Maybe until then, said so.
 * Unlikely is Skip, with its reason. No verdict at all is no call: a dash and
 * "the forecast did not say", never a guess.
 *
 * THE 3-STEP SCALES, less to more, left to right: Flat · Some color · Big
 * color; Flat · Fun · Firing; Offshore · Cross · Onshore (how much the wind
 * works against the water); Low · Mid · High; Light wind · Breezy · Too
 * windy. Never "safe", never "clear".
 */
import { getMoonIllumination, getPosition, getTimes } from 'suncalc'
import { windSide, type WindSide } from './coastFacing.ts'
import { antiSolar } from './afterglow.ts'
import { compassPoint } from './field.ts'
import { lookWindow, type FireVerdict } from './fireOutlook.ts'
import { skyFloor, STATION_CLEAR_MS, type SkyFloor } from './skyFloor.ts'
import { widenWindow, windowEdge } from './colorWindow.ts'
import type { SatRead } from './goesNowcast.ts'
import { layerWords, type DeckTruth } from './layerTruth.ts'
import type { MetarSky } from './metar.ts'
import { fromSatellite, type GapRead } from './gapWatch.ts'
import { underLitWindow } from './underLight.ts'
import { LAYER_WORD } from './skyColour.ts'
import { rangeSizeWords } from './surfReads.ts'
import { rangeEnds } from './surfRange.ts'
import { civilDawn, civilDusk } from './lastLight.ts'
import { staleFastDeck, type LevelWind, type StaleFastDeck } from './deckMotion.ts'
import type { SurfShape } from './surf.ts'
import { curveFromExtremes, levelAt, type TideExtreme } from './tide.ts'
import { airportName, skyStation } from './stationNames.ts'
import { capCall } from './overcastCap.ts'

export type Call = 'Go' | 'Maybe' | 'Skip'
export type Kind = 'sunrise' | 'sunset'

export const CONFIRM_WITHIN_MS = 60 * 60_000
/** A station's low deck at this cover or more over you is overcast: the gap is not confirmed. */
export const OVERCAST_PCT = 88
/** Under the lit low deck, a station's deck below this is a lid (about 2,000 ft). */
export const LOW_LID_M = 600
/** Be set up this long before the colour starts. */
export const SET_UP_BEFORE_MS = 10 * 60_000
const MS_TO_KT = 3600 / 1852

export interface CallRead {
  kind: Kind
  event: Date
  /** Null: no verdict, so no call. */
  call: Call | null
  /** One line why, in words. */
  why: string
  /** The nowcast confirmed the gap within the hour (the only way to a Go). */
  confirmed: boolean
  colorFrom: Date | null
  colorTo: Date | null
  setUp: Date | null
  /** The station whose report made the call, when the stations made it (Batch J, Section 6). */
  by?: string | null
  /** The deepest colour, when the reported deck's under-lighting sets it (Batch J, Section 3). */
  peak?: Date | null
  /** "Gap to the WSW: open · Henderson scattered, Roxboro clear", when the gap watch spoke (Batch J). */
  gapLine?: string | null
  /** The best spot near when it beats here (Batch BEST SKY, Section 6): "Lynnhaven Inlet 6 mi NW". */
  bestNear?: string | null
  /**
   * When the gap toward the sun was last seen open (Batch SIMPLE-5, A1): the
   * stations and satellite along the sun's line (src/core/gapWatch.ts), else
   * the satellite's own line. Null: not seen open. There is no "look"
   * field: where to look is the sun's azimuth at the event, always (A2), so
   * no call can carry another direction there.
   */
  gapAt?: Date | null
  /** Models agreeing that it fires, for the week's certainty dots. */
  agree: number
  of: number
  /**
   * Batch SIMPLE-6, H12: the rest of what picks a Skip's step, 1 or 2
   * (src/core/skyStep.ts): how many named models see the opposite sky's
   * pink, and whether the models' mean sky lights a layer. Left out (an
   * older read, a test): none.
   */
  glowAgree?: number
  meanLit?: boolean
  /** SIMPLE-8d-1, 3.2: why the overcast cap (or the last hour's override down) made this a Skip (src/core/overcastCap.ts); left out: not capped. */
  capped?: string | null
  /** SIMPLE-8d-2c 2.6: the sky floor under a Skip that was not capped (src/core/skyFloor.ts); left out: none. */
  floor?: SkyFloor | null
}

const firing = (v: FireVerdict) => [...v.perLayer].sort((a, b) => b.agree - a.agree)[0]

/**
 * The call for one sunrise or sunset. `now` decides whether the nowcast can
 * count; `sat` is the satellite's look toward the sun in the nowcast window
 * (src/core/goesNowcast.ts), which overrides the models where infrared can
 * speak: deep cloud all the way to the sun is a Skip; a high or mid canvas
 * the satellite does not see is no Go; and a canvas the satellite sees, with
 * a station clear underneath within the hour, is a Go even when the models
 * had a lid (2 Nov). Low cloud is the stations' alone: infrared does not see
 * it at night.
 */
/** What was measured before the event (Batch J): the deck over you, named by its real height. */
export interface CallObs {
  /** Where the sun is worked out from. */
  venue: { lat: number; lon: number }
  truth?: DeckTruth | null
  /** The gap toward the sun (src/core/gapWatch.ts). */
  gap?: GapRead | null
  /** The nearest station's report and its time (Batch CORE, Section 1.2: a scattered deck counts too). */
  sky?: { sky: MetarSky; at: Date } | null
  /** The wind by height over you at an instant (src/lib/skyObsData.ts profile): how fast a reported deck moves on (src/core/deckMotion.ts). Null: not known, no speed assumed. */
  winds?: ((at: Date) => readonly LevelWind[] | null) | null
  /** When `gap` was read. Left out: read now (a test, or a caller handing what it has this minute). */
  gapAt?: Date | null
}

/*
 * A GAP TOWARD THE SUN (Batch SIMPLE-5, A1; 4 Dec sunset near Norfolk). The
 * app went Possible to Likely and then "Color on now" under a solid mid and
 * low deck to the WSW and overhead, moving fast, with the only clearing to
 * the ENE, behind the viewer. No colour. The same miss as 30 Nov.
 *
 *   LIKELY NEEDS IT. A Go needs low-angle clearing computed toward the sun:
 *   the gap read along the sun's line (stations and satellite, within
 *   GAP_TOWARD_SUN_DEG of the sun's azimuth at the event), else the
 *   satellite's own line, carried to the event, saying open, read no more
 *   than GAP_CONFIRMED_MS ago. Clearing on the opposite side never counts:
 *   the opposite sky's pink is a Maybe at most.
 *
 * Code, never a model: the azimuth is suncalc's, the gap is gapWatch's.
 */
export const GAP_TOWARD_SUN_DEG = 30
export const GAP_CONFIRMED_MS = 30 * 60_000

export interface SunGap {
  /** Seen open toward the sun. */
  open: boolean
  /** When it was read; null when nothing could say. */
  at: Date | null
  /** "Gap to the WSW: shut · ...", or why nothing could say. */
  line: string
}

const apart = (a: number, b: number): number => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

/** The gap toward the sun at the event, from what was read (src/core/gapWatch.ts). */
export function gapTowardSun(obs: CallObs | null, sat: SatRead | null, sunAzDeg: number | null, now: Date): SunGap {
  const g = obs?.gap ?? null
  /* No venue given (a replay with the satellite alone): the satellite's line is the sun's by construction, but no compass word is made up. */
  const toward = sunAzDeg === null ? 'toward the sun' : `to the ${compassPoint(sunAzDeg)}`
  if (g !== null && g.state !== null && sunAzDeg !== null && (g.azimuthDeg == null || apart(g.azimuthDeg, sunAzDeg) <= GAP_TOWARD_SUN_DEG)) {
    return { open: g.state === 'open', at: obs?.gapAt ?? now, line: g.line }
  }
  if (sat !== null) {
    const s = fromSatellite(sat.samples, sat.groundC)
    if (s.says !== null) return { open: s.says === 'open', at: sat.at, line: `Gap ${toward}: ${s.says === 'open' ? `open · satellite clear past ${Math.round(s.edgeKm ?? 0)} km` : 'shut · satellite cloud to the end'}` }
  }
  return { open: false, at: null, line: `Gap ${toward}: no station or satellite can say` }
}

/**
 * Seen open toward the sun within GAP_CONFIRMED_MS of `now`; once the event
 * has passed, within GAP_CONFIRMED_MS before it, because the observations
 * stop at the event (src/lib/useSkyObs.ts OBS_AFTER_MS) and the gap that
 * matters is the one the sun set through.
 */
export function gapConfirmed(gapAt: Date | null | undefined, now: Date, event: Date): boolean {
  if (gapAt == null) return false
  const anchor = Math.min(now.getTime(), event.getTime())
  return anchor - gapAt.getTime() <= GAP_CONFIRMED_MS && gapAt.getTime() <= now.getTime() + 10 * 60_000
}

/*
 * OBSERVED CLOUD BEATS THE MODELS INSIDE T-90 (Batch CORE, Section 1.2; 14 and
 * 15 Nov, inland VB). On 15 Nov KNTU reported BKN065 then BKN060 over a whole
 * sky that lit red-pink, the satellite saw the way to the sun 3-19% cold, and
 * the models said Possible at T-60. From OBSERVED_WITHIN_MS before the event
 * until its colour is over, a station report no older than OBSERVED_FRESH_MS
 * of a low or mid deck over you (base under 20,000 ft) and the satellite
 * seeing the way to the sun open (at most GAP_OPEN_SHARE of 100-400 km cold,
 * nothing deep) rescore the sun's side: a broken or overcast deck is a Go, a
 * scattered one at least a Maybe, looking toward the sun. The satellite read
 * the app takes is carried upwind to the event (src/lib/goesNowcast.ts).
 */
export const OBSERVED_WITHIN_MS = 90 * 60_000
export const OBSERVED_FRESH_MS = 75 * 60_000
export const GAP_OPEN_SHARE = 0.3
const OBSERVED_TOP_FT = 20_000

export function observedDeck(obs: CallObs | null, sat: SatRead | null, event: Date, now: Date, kind: Kind = 'sunset'): { amount: 'SCT' | 'BKN' | 'OVC'; baseFt: number; station: string; line: string } | null {
  const lead = event.getTime() - now.getTime()
  if (lead > OBSERVED_WITHIN_MS || lead < -20 * 60_000) return null
  const st = obs?.sky ?? null
  if (st === null || now.getTime() - st.at.getTime() > OBSERVED_FRESH_MS || now.getTime() < st.at.getTime() - 10 * 60_000) return null
  if (sat === null || sat.blocked || sat.farCold > GAP_OPEN_SHARE) return null
  const rank = { SCT: 1, BKN: 2, OVC: 3 } as const
  const deck = st.sky.groups
    .filter((g): g is typeof g & { amount: 'SCT' | 'BKN' | 'OVC' } => (g.amount === 'SCT' || g.amount === 'BKN' || g.amount === 'OVC') && g.baseFt < OBSERVED_TOP_FT)
    .sort((a, b) => rank[b.amount] - rank[a.amount] || a.baseFt - b.baseFt)[0]
  if (deck === undefined) return null
  const word = deck.amount === 'SCT' ? 'scattered cloud' : deck.amount === 'BKN' ? 'a broken deck' : 'an overcast deck'
  const line = `${skyStation(st.sky)} reports ${word} at ${deck.baseFt.toLocaleString('en-US')} ft over you, and the satellite sees the way to the sun ${Math.round(sat.farCold * 100)}% cold`
  /*
   * Batch SIMPLE-4, 3.2: an old report under fast cloud is where the deck was.
   * Unless the satellite carried to the event still has it over you, it is
   * no more than scattered cloud for the call (src/core/deckMotion.ts).
   */
  const moved = deck.amount === 'SCT' ? null : staleFastDeck({ station: st.sky.station, at: st.at, baseFt: deck.baseFt }, obs?.winds ?? null, sat, kind, event, now)
  if (moved !== null && moved.gone) return { amount: 'SCT', baseFt: deck.baseFt, station: st.sky.station, line: `${line}; but ${moved.line}` }
  return { amount: deck.amount, baseFt: deck.baseFt, station: st.sky.station, line }
}

/** The station's report, old and under fast cloud, with nothing to say its deck is still over you at the event (src/core/deckMotion.ts); null otherwise. */
function reportMovedOn(obs: CallObs | null, sat: SatRead | null, kind: Kind, event: Date, now: Date): StaleFastDeck | null {
  const st = obs?.sky ?? null
  if (st === null) return null
  const base = st.sky.groups.filter((g) => g.amount === 'BKN' || g.amount === 'OVC' || g.amount === 'SCT').sort((a, b) => a.baseFt - b.baseFt)[0]?.baseFt ?? null
  const moved = staleFastDeck({ station: st.sky.station, at: st.at, baseFt: base }, obs?.winds ?? null, sat, kind, event, now)
  return moved !== null && moved.gone ? moved : null
}

const venueOf = (o: CallObs | null) => o?.venue ?? { lat: 0, lon: 0 }

/** The airport said clear (CLR, SKC) in a report no older than STATION_CLEAR_MS and not from the future. */
export function stationSaysClear(sky: { sky: MetarSky; at: Date } | null | undefined, now: Date): boolean {
  if (sky == null || !sky.sky.clear || sky.sky.groups.length > 0) return false
  const age = now.getTime() - sky.at.getTime()
  return age >= 0 && age <= STATION_CLEAR_MS
}

export function eventCall(v: FireVerdict | null, kind: Kind, event: Date, now: Date, sat: SatRead | null = null, obs: CallObs | null = null): CallRead {
  /* SIMPLE-8d-1, 3.2 and 3.3: the overcast cap and the last hour's override down (src/core/overcastCap.ts). */
  const r0 = capCall(rawCall(v, kind, event, now, sat, obs), { lineCover: v?.lineCover, sat, station: obs?.sky, lineOpen: obs?.gap?.state === 'open', event, now })
  /* SIMPLE-8d-2c 2.6: the floor under a Skip the cap left alone; its why is the floor's, so the word never says more light than its why. */
  /* SIMPLE-8d-2e 3: the airport's clear report in the last 2 h wins over a model's mid cloud (src/core/skyFloor.ts). */
  const floor0 = r0.call === 'Skip' && r0.capped == null && sat?.blocked !== true ? skyFloor(v, stationSaysClear(obs?.sky ?? null, now)) : null
  /* "Clean gradient" (1) only says what a Skip with nothing lit already is: a model lighting cloud keeps its own why. */
  const floor = floor0 !== null && floor0.lo === 1 && (r0.agree > 0 || (r0.glowAgree ?? 0) > 0 || r0.meanLit === true) ? null : floor0
  const r1 = floor === null ? r0 : { ...r0, floor, why: floor.why }
  /* SIMPLE-8d-2c 2.4: with high or mid cloud present, the window opens (closes) with the sun at −8°. */
  const r = obs?.venue == null ? r1 : widenWindow(r1, windowEdge(kind, event, obs.venue, v?.windowUpper), SET_UP_BEFORE_MS)
  const sun = obs?.venue == null ? null : getPosition(event, obs.venue.lat, obs.venue.lon).azimuth
  const g = gapTowardSun(obs, sat, sun, now)
  const seen = g.open && gapConfirmed(g.at, now, event) ? g.at : null
  if (r.call !== 'Go') return { ...r, gapAt: seen }
  /* A1.1: no Go without the gap toward the sun seen open at the call. */
  /* The Go's own why, without its promise of light ("Lit from underneath, look WSW."), which the gap has just taken back. */
  const facts = r.why.replace(/ Lit from underneath, look [A-Z]+\.$/, '')
  if (seen === null) return { ...r, call: 'Maybe', confirmed: false, gapAt: null, why: `Not Likely: ${g.open ? `${g.line}, but not read in the last ${GAP_CONFIRMED_MS / 60_000} min` : g.line}. ${facts}` }
  return { ...r, gapAt: seen }
}

function rawCall(v: FireVerdict | null, kind: Kind, event: Date, now: Date, sat: SatRead | null, obs: CallObs | null): CallRead {
  const base = { kind, event, confirmed: false, colorFrom: null, colorTo: null, setUp: null, agree: 0, of: 0, gapLine: obs?.gap?.state == null ? null : obs.gap.line, glowAgree: v?.afterglow?.agree ?? 0, meanLit: v?.sky.layers.some((l) => l.fires) ?? false }
  const near = Math.abs(event.getTime() - now.getTime()) <= CONFIRM_WITHIN_MS
  if (sat !== null && sat.blocked) return { ...base, agree: v?.agree ?? 0, of: v?.of ?? 0, call: 'Skip', why: `${sat.line}.` }
  if (sat !== null && near && sat.canvas && v?.station?.lowClear === true && (v === null || v.word === 'unlikely')) {
    return { ...base, agree: v?.agree ?? 0, of: v?.of ?? 0, confirmed: true, call: 'Go', why: `Nowcast over the models: ${sat.line.replace(/^The /, 'the ')}, and ${airportName(v.station.station)} reports nothing under 6,500 ft.` }
  }
  /*
   * OBSERVED OVER MODELLED (Batch J, Section 2: 2 Nov sunset). Within the
   * hour, a deck a station reports over you and the gap toward the sun open
   * by the stations along the line (or the satellite) is a Go, whatever the
   * models placed: the models had that deck wrong, the stations did not. A
   * shut gap under a reported deck is a Skip: nothing gets under it.
   */
  const gap = obs?.gap ?? null
  const truth = obs?.truth ?? null
  const w0 = v === null ? null : lookWindow(v)
  const timing0 = { colorFrom: w0?.from ?? null, colorTo: w0?.to ?? null, setUp: w0 === null ? null : new Date(w0.from.getTime() - SET_UP_BEFORE_MS), agree: v?.agree ?? 0, of: v?.of ?? 0 }
  /* Batch SIMPLE-4, 3.2: the same old report under fast cloud does not make the stations' Go (src/core/deckMotion.ts). */
  const movedOn = reportMovedOn(obs, sat, kind, event, now)
  const truthStale = movedOn !== null && truth?.station != null && truth.station === obs?.sky?.sky.station
  if (near && truth?.measured === true && gap?.state === 'open' && !truthStale) {
    /* Section 3: lit from underneath through the gap, so earlier than the colour clock's glow. */
    const u = truth.baseFt === null ? null : underLitWindow(kind, event, truth.baseFt * 0.3048, gap.slotEdgeKm, (t) => getPosition(t, venueOf(obs).lat, venueOf(obs).lon).altitude)
    const timing = u === null ? timing0 : { ...timing0, colorFrom: u.from, colorTo: u.to, peak: u.peak, setUp: new Date(u.from.getTime() - SET_UP_BEFORE_MS) }
    return { ...base, ...timing, by: truth.station, confirmed: true, call: 'Go', why: `Stations see a ${truth.words} over you and the gap toward the sun open.` } /* SIMPLE-8, 3.4: the words, "mid deck (12,000 ft or higher)", never the chip's "≥12k". */
  }
  /* Batch CORE, Section 1.2: an observed deck over you and the way to the sun open beat the models inside T-90. */
  const seen = gap?.state === 'shut' ? null : observedDeck(obs, sat, event, now, kind)
  if (seen !== null) {
    const sunDeg = getPosition(event, venueOf(obs).lat, venueOf(obs).lon).azimuth
    const look = compassPoint(sunDeg)
    if (seen.amount !== 'SCT') return { ...base, ...timing0, by: seen.station, confirmed: true, call: 'Go', why: `Observed over the models: ${seen.line}. Lit from underneath, look ${look}.` }
    if (v === null || v.word === 'unlikely' || (v.word === 'possible' && v.afterglow?.counts === true && lookWindow(v) === null)) return { ...base, ...timing0, by: seen.station, call: 'Maybe', why: `Observed over the models: ${seen.line}. Possible, look ${look}.` }
  }
  if (near && truth?.measured === true && gap?.state === 'shut') {
    return { ...base, ...timing0, by: truth.station, call: 'Skip', why: `A ${truth.words} over you, and the gap toward the sun shut: the light cannot get under it.` }
  }
  if (v === null) return { ...base, call: null, why: 'The forecast did not say.' }
  /*
   * A CANVAS THE MODELS MISSED (Batch TRUTH, Section 0: 12 Nov sunrise). The
   * overnight runs dropped the altocumulus (HRRR 06Z, GFS, ECMWF and GEM 00Z:
   * no mid cloud over the pier) while KNTU reported BKN140 and the satellite
   * saw mid cloud overhead; it fired. When the models' only reason is "no
   * clouds to catch the light" and a station reports a mid or high deck over
   * you with no low deck under it, or the satellite sees one, the cloud is
   * there: Maybe, until the stations and the gap make the call in the hour.
   */
  if (v.word === 'unlikely' && v.why === 'none') {
    const seen = observedCanvas(truth, sat)
    if (seen !== null) return { ...base, ...timing0, by: seen.by, call: 'Maybe', why: `${seen.line}, which the models do not have. Whether the light gets under it is the stations' call within the hour.` }
  }
  const w = lookWindow(v)
  const top = firing(v)
  const lit = top !== undefined && top.agree > 0 ? `${top.agree} of ${top.of} models see lit ${layerWords(top.layer, obs?.truth ?? null, LAYER_WORD)}` : null
  const timing = { colorFrom: w?.from ?? null, colorTo: w?.to ?? null, setUp: w === null ? null : new Date(w.from.getTime() - SET_UP_BEFORE_MS), agree: v.agree, of: v.of }
  if (v.word === 'unlikely') return { ...base, ...timing, call: 'Skip', why: `${v.line.replace(/^Color unlikely: /, '').replace(/^./, (c) => c.toUpperCase())}.` }
  /*
   * Possible by the opposite sky alone (Batch NOW, Section 0): its own
   * minutes, from the sunset (to the sunrise). Batch SIMPLE-5, A2: said in
   * plain words, "to the ENE (behind you)"; never a "look" of its own. On
   * 4 Dec this branch's anti-solar bearing was the call's look, and the
   * home said "sunset 4:47p · look ENE", the opposite side of the sky.
   */
  const glow = v.afterglow
  if (w === null && glow?.counts === true) {
    const behind = compassPoint(antiSolar(glow.sunAzDeg))
    const at = glow.overWater ? `over the ocean to the ${behind} (behind you)` : `to the ${behind} (behind you)`
    return { ...base, ...timing, colorFrom: glow.window.from, colorTo: glow.window.to, setUp: new Date(glow.window.from.getTime() - SET_UP_BEFORE_MS), call: 'Maybe', why: `Possible: pink on the clouds ${at} ${kind === 'sunset' ? 'after the sunset' : 'before the sunrise'} (${glow.agree} of ${glow.of} models).` }
  }
  const st = v.station
  const gapHolds = st === null ? false : w?.layer === 'low' ? st.lowBaseM === null || st.lowBaseM >= LOW_LID_M : st.lowOverhead < OVERCAST_PCT
  /* A high or mid canvas the satellite does not see over you is not confirmed. */
  const satAgrees = sat === null || w?.layer === 'low' || sat.canvas
  const confirmed = near && w !== null && gapHolds && satAgrees
  /* Batch SIMPLE-4, 3.2: "nothing under the light" from a report the cloud has moved on from is not a confirmation. */
  if (v.word === 'likely' && confirmed && movedOn !== null && v.station?.station === obs?.sky?.sky.station) return { ...base, ...timing, call: 'Maybe', why: `Likely: ${lit ?? 'the models see a lit layer'}. Not confirmed: ${movedOn.line}.` }
  if (v.word === 'likely' && confirmed) return { ...base, ...timing, by: v.station?.station ?? null, confirmed, call: 'Go', why: `${lit ?? 'The models see a lit layer'}; ${v.station == null ? 'the station' : airportName(v.station.station)} shows nothing under the light${sat !== null && sat.canvas ? '; the satellite sees the high cloud' : ''}.` }
  if (v.word === 'likely' && !satAgrees) return { ...base, ...timing, call: 'Maybe', why: `The models see color, but ${sat?.line.replace(/^The /, 'the ') ?? ''}.` }
  if (v.word === 'likely') return { ...base, ...timing, call: 'Maybe', why: `Likely: ${lit ?? 'the models see a lit layer'}. Final call within the hour, from the stations.` }
  return { ...base, ...timing, call: 'Maybe', why: `Possible: ${lit ?? 'some models see a lit layer'}.` }
}

/** A mid or high deck over you that was observed, not forecast: the station's report, else the satellite's. */
export function observedCanvas(truth: DeckTruth | null, sat: SatRead | null): { line: string; by: string | null } | null {
  if (truth?.measured === true && truth.layer !== 'low') return { line: `${truth.station == null ? 'The station' : airportName(truth.station)} reports a ${truth.words} over you`, by: truth.station }
  if (sat !== null && sat.canvas && !sat.blocked) return { line: 'The satellite sees high or mid cloud over you', by: null }
  return null
}

/** The day's call: the better of its sunrise and sunset still to come (Go over Maybe over Skip), else the first. */
const RANK: Record<Call, number> = { Go: 3, Maybe: 2, Skip: 1 }
export function dayCall(reads: readonly CallRead[]): CallRead | null {
  if (reads.length === 0) return null
  return [...reads].sort((a, b) => (RANK[b.call ?? 'Skip'] ?? 0) - (RANK[a.call ?? 'Skip'] ?? 0) || (b.call === null ? -1 : 0) - (a.call === null ? -1 : 0) || a.event.getTime() - b.event.getTime())[0]
}

/* ------------------------------------------------------------------ light */

export type StepName = 'Clear' | 'Golden' | 'Color' | 'Peak' | 'Last light' | 'First light'
export interface LightStep {
  name: StepName
  at: Date | null
}
export type ColorTag = 'Flat' | 'Some color' | 'Big color'

/**
 * The five steps of the light round one event, in the order they happen:
 * at sunset Clear (an hour before golden), Golden (sun 6° up), Color (the
 * glow starts, else sunset), Peak (the deepest glow; none when nothing
 * glows), Last light (civil dusk, 6° down, src/core/lastLight.ts); at
 * sunrise the same five backwards in time, First light first. SIMPLE-8d-1e
 * 4: there were six, Glow at civil dusk then Dark at nautical dusk (12°
 * down, 5:50 PM at Virginia Beach on 14 Dec); the one dusk the app says is
 * civil dusk, "last light", so Glow, which was that same minute, is gone.
 */
export function lightSteps(kind: Kind, event: Date, lat: number, lon: number, v: FireVerdict | null, under: { from: Date; to: Date; peak: Date } | null = null): LightStep[] {
  const t = getTimes(event, lat, lon)
  const ok = (d: Date | null | undefined) => (d instanceof Date && !Number.isNaN(d.getTime()) ? d : null)
  /* A reported deck lit from under through the gap (Batch J) times the colour; else the colour clock's glow. */
  const w = under ?? (v === null ? null : lookWindow(v))
  const lead = v?.sky.layers.find((l) => l.fires && l.times?.deepest != null)
  const peak = under?.peak ?? lead?.times?.deepest ?? null
  if (kind === 'sunset') {
    const golden = ok(t.goldenHour)
    return [
      { name: 'Clear', at: golden === null ? null : new Date(golden.getTime() - 3_600_000) },
      { name: 'Golden', at: golden },
      { name: 'Color', at: w?.from ?? ok(t.sunset) },
      { name: 'Peak', at: peak },
      { name: 'Last light', at: civilDusk(event, lat, lon) },
    ]
  }
  const golden = ok(t.goldenHourEnd)
  return [
    { name: 'First light', at: civilDawn(event, lat, lon) },
    { name: 'Peak', at: peak },
    { name: 'Color', at: w?.to ?? ok(t.sunrise) },
    { name: 'Golden', at: golden },
    { name: 'Clear', at: golden === null ? null : new Date(golden.getTime() + 3_600_000) },
  ]
}

export function colorTag(v: FireVerdict | null): ColorTag | null {
  if (v === null) return null
  return v.word === 'likely' ? 'Big color' : v.word === 'possible' ? 'Some color' : 'Flat'
}

/* ------------------------------------------------------------------- surf */

export { surfTag, surfOn, SURF_TAGS, SURF_SMALL_FT, SURF_FUN_FT, SURF_FIRING_FT, type SurfTag } from './surf.ts'
export interface SurfBar {
  at: Date
  faceFt: number
  /** Offshore or light wind at that hour (shape 'Clean'): drawn bright. */
  clean: boolean
  /** The wind's shape on the water at that hour (src/core/surf.ts surfShape); null with no wind forecast. */
  shape: SurfShape | null
  /** Batch Polish, Section 4: the hour's swell and wind waves, feet (null where the forecast did not say), so a day can say which made its range. */
  swellFt?: number | null
  windWaveFt?: number | null
}


/**
 * "2–3 ft, knee to waist, 9 s": the day's faces low to high, the size words
 * from the same two ends (Batch Pages, Section 1: one size function, Batch
 * MAP2's rangeSizeWords; the old one said "waist to chest" from the biggest
 * face alone, so "1–4 ft" read "waist to chest").
 */
export function surfLine(bars: readonly SurfBar[], periodAtMax: number | null): string | null {
  if (bars.length === 0) return null
  const lo = Math.min(...bars.map((b) => b.faceFt))
  const hi = Math.max(...bars.map((b) => b.faceFt))
  const [a, b] = rangeEnds(lo, hi)
  return `${a}–${b} ft, ${rangeSizeWords(lo, hi)}${periodAtMax === null ? '' : `, ${Math.round(periodAtMax)} s`}`
}

/* ------------------------------------------------------------------- wind */

export interface WindHourIn {
  at: Date
  mps: number | null
  gustMps: number | null
  fromDeg: number | null
  /** At 120 m, about 400 ft, for the drone. */
  highMps: number | null
}
/* Five bands since Batch TRUTH, Section 2 (src/core/coastFacing.ts windSide): "Cross" is cross-shore. */
export type WindTag = 'Offshore' | 'Cross-offshore' | 'Cross' | 'Cross-onshore' | 'Onshore'
export const WIND_TAG: Record<WindSide, WindTag> = { offshore: 'Offshore', 'cross-offshore': 'Cross-offshore', 'cross-shore': 'Cross', 'cross-onshore': 'Cross-onshore', onshore: 'Onshore' }

export const kt = (mps: number | null): number | null => (mps === null ? null : mps * MS_TO_KT)

/** Amber at 12 kt, orange at 18 (the week grid); never red. */
export function windLevel(knots: number | null): 'calm' | 'amber' | 'orange' {
  if (knots === null || knots < 12) return 'calm'
  return knots < 18 ? 'amber' : 'orange'
}

export function windTag(fromDeg: number | null, facing: number | null): WindTag | null {
  if (fromDeg === null || facing === null) return null
  return WIND_TAG[windSide(fromDeg, facing)]
}

/* ------------------------------------------------------------------- tide */

export type TideLevel = 'Low' | 'Mid' | 'High'
export interface TideDay {
  curve: { at: Date; feet: number }[]
  marks: TideExtreme[]
  /** Now, on Today only. */
  nowFeet: number | null
  rising: boolean | null
  level: TideLevel | null
  /** "Low 5:05": the next low still to come in the day, else the next high. */
  next: TideExtreme | null
}

/** One day's tide, hourly, from the extremes (src/core/tide.ts derives the curve and lands on each one). */
export function tideDay(extremes: readonly TideExtreme[], from: Date, to: Date, now: Date | null): TideDay {
  const sorted = [...extremes].sort((a, b) => a.at.getTime() - b.at.getTime())
  const curve = curveFromExtremes(sorted, 60).filter((s) => s.at >= from && s.at <= to)
  const marks = sorted.filter((e) => e.at >= from && e.at <= to)
  const nowFeet = now === null ? null : levelAt(curveFromExtremes(sorted, 6), now)
  const after = sorted.filter((e) => e.at > (now ?? from))
  const rising = now === null || after.length === 0 ? null : after[0].kind === 'high'
  const feet = marks.map((m) => m.feet)
  const lo = feet.length === 0 ? null : Math.min(...feet)
  const hi = feet.length === 0 ? null : Math.max(...feet)
  const level = nowFeet === null || lo === null || hi === null || hi - lo < 0.1 ? null : nowFeet < lo + (hi - lo) / 3 ? 'Low' : nowFeet > hi - (hi - lo) / 3 ? 'High' : 'Mid'
  const ahead = marks.filter((m) => m.at > (now ?? from))
  return { curve, marks, nowFeet, rising, level, next: ahead.find((m) => m.kind === 'low') ?? ahead[0] ?? null }
}

/* ------------------------------------------------------------------ drone */

export type DroneTag = 'Light wind' | 'Breezy' | 'Too windy'
/** Against the aircraft's own rating: under half is light, under 85% breezy, past that too windy. */
export const DRONE_LIGHT_RATIO = 0.5
export const DRONE_BREEZY_RATIO = 0.85
export function droneTag(highMps: number | null, limitMps: number | null): DroneTag | null {
  if (highMps === null || limitMps === null || limitMps <= 0) return null
  const r = highMps / limitMps
  return r < DRONE_LIGHT_RATIO ? 'Light wind' : r < DRONE_BREEZY_RATIO ? 'Breezy' : 'Too windy'
}

/** Which way to fly for the light: toward the sun's side of the sky at the event, in compass words. */
export function sunSide(event: Date, lat: number, lon: number, compass: (deg: number) => string): string {
  /* suncalc 2 gives degrees from north, clockwise (as the Sky fire page reads it). */
  return compass((getPosition(event, lat, lon).azimuth + 360) % 360)
}

/* ------------------------------------------------------------------- week */

/** 1-3: how sure, from how far apart the models are and how far ahead the day is. */
export function certainty(read: CallRead | null, dayIndex: number): 1 | 2 | 3 {
  if (read === null || read.of === 0) return 1
  const split = Math.abs(read.agree / read.of - 0.5) * 2
  const byModels = split >= 0.6 ? 3 : split >= 0.2 ? 2 : 1
  const cap = dayIndex <= 1 ? 3 : dayIndex <= 3 ? 2 : 1
  return Math.min(byModels, cap) as 1 | 2 | 3
}

export interface MoonDay {
  phase: number
  fraction: number
  full: boolean
}
export function moonOn(noon: Date): MoonDay {
  const m = getMoonIllumination(noon)
  return { phase: m.phase, fraction: m.fraction, full: m.fraction >= 0.97 }
}

/** The best of the week: the best call, then the most models, then the soonest. */
export function bestOfWeek(reads: readonly CallRead[]): CallRead | null {
  const scored = reads.filter((r) => r.call !== null && r.call !== 'Skip')
  if (scored.length === 0) return null
  return [...scored].sort((a, b) => RANK[b.call as Call] - RANK[a.call as Call] || b.agree / Math.max(1, b.of) - a.agree / Math.max(1, a.of) || a.event.getTime() - b.event.getTime())[0]
}
