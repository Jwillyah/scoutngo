/*
 * THE SURF PAGE'S WORDS AND PARTS (Batch MAP2, Section 1; field check 9 Nov
 * 12:46 PM, Virginia Beach). Three things the page said wrong:
 *
 *   size     "2–4 ft" read "knee to waist": the words came from the band's
 *            centre, not from the ends the headline shows. Now both ends,
 *            the same rounded numbers (rangeEnds), each on the body ruler.
 *   period   "9 s" was the forecast's MEAN swell period; 44099's dominant
 *            (spectral peak) period read 13 s. Now the buoy's dominant
 *            period when a reading is fresh, else the forecast's peak period
 *            when it gives one, else its mean, said as a mean.
 *   parts    the sea in its own swells (board LOOKS · Surf, S7): the
 *            forecast's swells and wind waves, the top two on the headline;
 *            a buoy's own parts are what its .spec file has, never invented.
 */
import { rangeEnds } from './surfRange.ts'
import { saneAzimuth, sanePeriod } from './sanity.ts'
import { angleApart } from './coastFacing.ts'
import { partShare, periodShare, seaKind, SWELL_FROM_S, WIND_SEA_MAX_S, type SeaKind } from './surfTransform.ts'

/** The body ruler, by whole feet of face (board LOOKS · Surf, S6). */
const PART = ['flat', 'ankle', 'knee', 'waist', 'chest', 'shoulder', 'head', 'head', 'overhead'] as const
export const bodyPart = (ft: number): string => (ft >= 10 ? 'well overhead' : ft >= 8 ? 'overhead' : PART[Math.max(0, Math.min(PART.length - 1, Math.round(ft)))])

/** The size words for a band, from the same ends the headline prints: "2–4 ft" is "knee to chest". */
export function rangeSizeWords(lowFt: number, highFt: number): string {
  const [lo, hi] = rangeEnds(lowFt, highFt)
  const a = bodyPart(lo)
  const b = bodyPart(hi)
  if (a === b) return a === 'flat' ? 'flat' : `${a} high`
  return `${a} to ${b}`
}

/** A forecast period under WIND_SEA_MAX_S, in plain words (SIMPLE-5 F6; the line moved down from SWELL_FROM_S in SIMPLE-7, S2.2). */
export const WIND_CHOP = 'short-period wind chop'

export interface PeriodRead {
  s: number
  /** "13 s at 44099" / "11 s peak" / "9 s average" / "short-period wind chop" (a forecast period under WIND_SEA_MAX_S). */
  words: string
  from: 'buoy' | 'forecast-peak' | 'forecast-mean'
}

/** The period to show: the buoy's dominant period when fresh, else the forecast's peak, else its mean, said as such. */
export function periodRead(buoyDominantS0: number | null, buoyFresh: boolean, forecastPeakS0: number | null, forecastMeanS0: number | null, buoyId: string | null = null): PeriodRead | null {
  /* Sanity (Batch QA, Section 4): a period outside 2-25 s is not said. */
  const buoyDominantS = sanePeriod(buoyDominantS0)
  const forecastPeakS = sanePeriod(forecastPeakS0)
  const forecastMeanS = sanePeriod(forecastMeanS0)
  if (buoyFresh && buoyDominantS !== null && buoyDominantS > 0) return { s: Math.round(buoyDominantS), words: `${Math.round(buoyDominantS)} s${buoyId === null ? '' : ` at ${buoyId}`}`, from: 'buoy' }
  /*
   * Plain words (SIMPLE-5 F6, 6 Dec 8:59 AM Sandbridge: the tile read
   * "flat to ankle · 4 s mean"). A forecast period under WIND_SEA_MAX_S is the
   * wind's own sea by surfTransform's one rule (seaKind), so it is named as that,
   * "short-period wind chop", and the jargon word "mean" is never printed:
   * a longer mean period says "average".
   */
  if (forecastPeakS !== null && forecastPeakS > 0) return { s: Math.round(forecastPeakS), words: forecastPeakS < WIND_SEA_MAX_S ? WIND_CHOP : `${Math.round(forecastPeakS)} s peak`, from: 'forecast-peak' }
  if (forecastMeanS !== null && forecastMeanS > 0) return { s: Math.round(forecastMeanS), words: forecastMeanS < WIND_SEA_MAX_S ? WIND_CHOP : `${Math.round(forecastMeanS)} s average`, from: 'forecast-mean' }
  return null
}

export interface SwellPart {
  name: string
  /** Open-water height of this part, feet (not faces at the beach). */
  ft: number
  periodS: number | null
  /** Where it comes FROM, degrees; null when not given. */
  fromDeg: number | null
}

const FT = 3.28084

/*
 * NAMED BY THE ONE PERIOD RULE (Batch FIX, Section 3.3; 17 Nov 7:05 AM the
 * map said "swell 1.0 ft 3 s NE", the forecast's part it calls a swell,
 * while the Surf page said 44099's "swell 0.3 ft 11 s" beside "wind waves
 * 3.0 ft 4 s"). A part is wind waves or swell by src/core/surfTransform.ts
 * seaKind, from the forecast and from a buoy alike; two wind-wave parts are
 * one sea, joined by energy (root-sum-square) with the bigger one's period
 * and direction.
 */
/*
 * SHORT-PERIOD SWELL (SIMPLE-7, S2.2; 7 Dec, Sandbridge: the page said "swell
 * 0.3 ft 11 s E" beside "wind waves 4.9 ft 8 s SE", and the 8 s sea was the
 * surf). A swell part under SWELL_FROM_S (WIND_SEA_MAX_S or longer, by
 * seaKind) is named "Short-period swell", never "Wind waves"; the others
 * Swell, Second swell, Third swell by height. The swell the headline reads
 * (swellOf) is the biggest of them all, short-period or not.
 */
export const WIND_WAVES = 'Wind waves'
export const SHORT_SWELL = 'Short-period swell'
const SWELL_NAMES = ['Swell', 'Second swell', 'Third swell'] as const
type Kinded = SwellPart & { kind: SeaKind }
const named = (parts: readonly Kinded[]): SwellPart[] => {
  const winds = parts.filter((p) => p.kind === 'wind').sort((a, b) => b.ft - a.ft)
  const wind: SwellPart[] = winds.length === 0 ? [] : [{ name: WIND_WAVES, ft: Math.sqrt(winds.reduce((m, p) => m + p.ft * p.ft, 0)), periodS: winds[0].periodS, fromDeg: winds[0].fromDeg }]
  let shortNamed = false
  let ordinal = 0
  const swells = parts
    .filter((p) => p.kind === 'swell')
    .sort((a, b) => b.ft - a.ft)
    .map((p) => {
      const short = !shortNamed && p.periodS !== null && p.periodS < SWELL_FROM_S
      if (short) shortNamed = true
      const name = short ? SHORT_SWELL : (SWELL_NAMES[Math.min(ordinal++, SWELL_NAMES.length - 1)] as string)
      return { name, ft: p.ft, periodS: p.periodS, fromDeg: p.fromDeg }
    })
  return [...swells, ...wind]
}

/** The forecast's parts at an hour: swells and wind waves, named by period (seaKind); biggest first; only those the forecast gives. */
export function forecastParts(read: (name: string) => number | null): SwellPart[] {
  const part = (kind: SeaKind, k: string): Kinded | null => {
    const m = read(`${k}_height`)
    if (m === null || !(m > 0.03)) return null
    const periodS = sanePeriod(read(`${k}_period`))
    return { name: '', kind: seaKind(periodS, kind), ft: m * FT, periodS, fromDeg: saneAzimuth(read(`${k}_direction`)) }
  }
  return named([part('swell', 'swell_wave'), part('swell', 'secondary_swell_wave'), part('swell', 'tertiary_swell_wave'), part('wind', 'wind_wave')].filter((p): p is Kinded => p !== null)).sort((a, b) => b.ft - a.ft)
}

const POINTS: Record<string, number> = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 }

/**
 * NDBC's "wind waves" this long or longer are swell (Batch TRUTH, Section 2):
 * on 12 Nov 44099 split 1.3 ft · 9 s SE as wind waves beside a 0.3 ft swell,
 * and the beach had small clean lines, not chop. The split is by frequency
 * against the local wind; 8 s and up has travelled. Since Batch FIX, Section
 * 3, the line lives with the transform (src/core/surfTransform.ts seaKind).
 */
export { SWELL_FROM_S }

/** A buoy's own parts from its spectral summary: the swell and the wind waves, those it reported; never a third. Named by period (seaKind): wind waves of SWELL_FROM_S or longer are swell, the bigger swell first. */
export function buoyParts(split: { swellM: number | null; swellS: number | null; swellFrom: string | null; windWaveM: number | null; windWaveS: number | null; windWaveFrom: string | null } | null): SwellPart[] {
  if (split === null) return []
  const out: Kinded[] = []
  if (split.swellM !== null && split.swellM > 0) {
    const periodS = sanePeriod(split.swellS)
    out.push({ name: '', kind: seaKind(periodS, 'swell'), ft: split.swellM * FT, periodS, fromDeg: split.swellFrom === null ? null : (POINTS[split.swellFrom] ?? null) })
  }
  if (split.windWaveM !== null && split.windWaveM > 0) {
    const periodS = sanePeriod(split.windWaveS)
    out.push({ name: '', kind: seaKind(periodS, 'wind'), ft: split.windWaveM * FT, periodS, fromDeg: split.windWaveFrom === null ? null : (POINTS[split.windWaveFrom] ?? null) })
  }
  return named(out)
}

/** "2.1 ft · 9 s": a part's height and period, no direction (the arrow says that). */
export const partWords = (p: SwellPart): string => `${p.ft.toFixed(1)} ft${p.periodS === null ? '' : ` · ${Math.round(p.periodS)} s`}`

/*
 * THE SWELL, ONE READING (Batch DRONE, Section 1.6; 16 Nov 11:02 the map's
 * crosshair said "swell 1.6 ft 4 s" while the Surf page said "Swell 0.7 ft ·
 * 12 s" for the same beach and hour: the map read the forecast's primary
 * swell at the crosshair, the page 44099's own split, fresh). Both now read
 * the sea's parts from one place (src/lib/useSurfNow.ts seaNow: the fresh
 * buoy's split, else the forecast's parts) and the swell from them here.
 */
/*
 * THE PART THAT DRIVES THE CALL (SIMPLE-7b, 8 Dec 7:56 AM, Virginia Beach:
 * the call was the 5-6 s NE windswell 44099 split as wind waves, 1.6 m, and
 * the swell line said "1.0 ft 13 s ENE", its 0.3 m long-period swell). The
 * line shows the part that breaks biggest at this beach: each part's height
 * through the same transform the call uses (src/core/surfTransform.ts
 * periodShare, partShare at `facing`), wind waves included. No facing (the
 * map's crosshair off a beach): by height and period. A part with no period
 * is weighed by its height alone (its break cannot be worked out).
 */
const drive = (p: SwellPart, facing: number | null): number =>
  p.ft * (p.periodS === null ? 1 : periodShare(p.periodS)) * (facing === null || p.fromDeg === null ? 1 : Math.sqrt(partShare(angleApart(p.fromDeg, facing))))
export const swellOf = (parts: readonly SwellPart[], facing: number | null = null): SwellPart | null =>
  [...parts].sort((a, b) => drive(b, facing) - drive(a, facing) || b.ft - a.ft)[0] ?? null

/*
 * THE SWELL THAT MATTERS (POLISH-3 3; 25 Dec 11:15, Sandbridge: the wind chop
 * blowing OUT to sea in an offshore WNW wind was the biggest number on the
 * page, the 12 s ESE swell that was breaking a line under it). The Swell tile
 * leads with the forecast's biggest part moving toward the beach: from within
 * TOWARD_BEACH_DEG of its facing, its height as forecast. No facing (the map's
 * crosshair off a beach), or no part known to head for the beach: the part
 * that drives the call (swellOf), as before, and its row says when it blows
 * out to sea (partRowWords).
 */
export const TOWARD_BEACH_DEG = 90
export const towardBeach = (p: Pick<SwellPart, 'fromDeg'>, facing: number | null): boolean => p.fromDeg !== null && facing !== null && angleApart(p.fromDeg, facing) <= TOWARD_BEACH_DEG
export function leadSwell(parts: readonly SwellPart[], facing: number | null = null): SwellPart | null {
  const toward = facing === null ? [] : parts.filter((p) => p.ft > 0 && towardBeach(p, facing))
  if (toward.length === 0) return swellOf(parts, facing)
  return [...toward].sort((a, b) => b.ft - a.ft || drive(b, facing) - drive(a, facing))[0] ?? null
}

/** SIMPLE-8, 1.2: a transform part (metres) as a swell row (feet), unnamed, for swellOf. */
export const asSwellPart = (p: { heightM: number | null; periodS: number | null; fromDeg: number | null }): SwellPart => ({ name: '', ft: (p.heightM ?? 0) * FT, periodS: sanePeriod(p.periodS), fromDeg: saneAzimuth(p.fromDeg) })

/** SIMPLE-8, 1.2: the period of the part that drives the call (swellOf), seconds; null when it has none. The quality's short-sea cap reads it (src/core/surfCall.ts SHORT_DRIVE_CAP_S). */
export const drivingPeriodS = (parts: readonly SwellPart[], facing: number | null = null): number | null => swellOf(parts.filter((p) => p.ft > 0), facing)?.periodS ?? null

/** The row's name for the part that drives the call (SIMPLE-7b): a wind sea is never called a swell. */
export const drivingPartLabel = (p: SwellPart | null): 'Swell' | 'Wind sea' => (p !== null && p.name === WIND_WAVES ? 'Wind sea' : 'Swell')

/*
 * WHICH PART IS WHICH, SAID ON THE ROW (SIMPLE-8c, 6; the Surf page's Swell
 * tile read "0.7 ft · 12 s ESE" big over "2.3 ft · 4 s NE" small, and the
 * small row looked like the bigger sea). Each row now says what kind of sea
 * it is, by the one period rule (src/core/surfTransform.ts seaKind):
 *
 *   under WIND_SEA_MAX_S (6 s), or named wind waves   "wind chop"
 *   GROUNDSWELL_FROM_S (12 s) and up                  "groundswell"
 *   between                                           "swell"
 *
 * No period: the part's own name decides, wind waves "wind chop", else
 * "swell". The tile says which one drives the forecast (swellOf).
 */
export const GROUNDSWELL_FROM_S = 12
export type PartKindWord = 'groundswell' | 'swell' | 'wind chop'
export function partKindWord(p: Pick<SwellPart, 'name' | 'periodS'>): PartKindWord {
  if (p.periodS === null || !(p.periodS > 0)) return p.name === WIND_WAVES ? 'wind chop' : 'swell'
  if (p.periodS < WIND_SEA_MAX_S) return 'wind chop'
  return p.periodS >= GROUNDSWELL_FROM_S ? 'groundswell' : 'swell'
}

/*
 * WIND SEA BLOWING OUT TO SEA, SAID (SIMPLE-8d-1, 1.9; the LBI Swell tile
 * listed an offshore wind chop as if it came in). A part coming from the
 * land side of the beach, more than 90° off its facing (src/core/buoyHeadline.ts
 * blowingOut, the Buoys page's own line), never reaches the sand: its row
 * says so, "wind chop · blowing out to sea". The size step already gives it
 * nothing (src/core/surfTransform.ts partShare). Facing not known: not said.
 */
export const OUT_TO_SEA = 'blowing out to sea'
export function partRowWords(p: Pick<SwellPart, 'name' | 'periodS' | 'fromDeg'>, facing: number | null): string {
  const away = p.fromDeg !== null && facing !== null && angleApart(p.fromDeg, facing) > 90
  return away ? `${partKindWord(p)} · ${OUT_TO_SEA}` : partKindWord(p)
}
