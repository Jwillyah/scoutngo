/*
 * ONE SURF CALL (Batch TRUTH, Section 1). On 12 Nov the same day read 0–2 on
 * the home card, 1–2 in the week list and 0–3 on the Surf page's week strip:
 * three screens, three sums. Now one: the hour the day is called by (the
 * hour now for today, the day's biggest hour 5 AM to 8 PM for the rest;
 * src/lib/useSurfNow.ts) goes through this, and every screen prints what it
 * returns.
 *
 *   range   one foot wide under 4 ft, from the face's centre: 0–1, 1–2,
 *           2–3, 3–4; from 4 ft up, two: 4–6, 5–7. Never 0–2, 1–4 or 2–4.
 *   size    the tag from the same centre (src/core/surf.ts surfTag):
 *           Flat under 0.6 ft, Small to 2.5, then Fun and Firing.
 *   wind    the water's shape and the wind to the beach, "clean, offshore".
 *   sure    firm for the first WEEK_SURE_DAYS days, a guess after.
 */
import { angleApart, windSide, type WindSide } from './coastFacing.ts'
import { surfTag, type SurfShape, type SurfTag } from './surf.ts'

/** Days from today this sure; after, the models drift apart (src/core/homeDay.ts WEEK_SURE_DAYS). */
export const SURF_SURE_DAYS = 3

/** The band's ends, whole feet, from the face's centre. */
export function surfBand(centerFt: number): [number, number] {
  const c = Number.isFinite(centerFt) ? Math.max(0, centerFt) : 0
  if (c < 4) {
    const lo = Math.floor(c)
    return [lo, lo + 1]
  }
  const lo = Math.floor(c)
  return [lo, lo + 2]
}

export interface SurfHourIn {
  centerFt: number
  shape: SurfShape | null
  /** The wind to the beach in words, "offshore", "cross-offshore"; null when not known. */
  side: string | null
  /** Whether the wind chops the water this hour (surfChop); absent: not known, no quality words. */
  chop?: boolean
  /** The swell's period, seconds; absent: not known, and it moves nothing. */
  periodS?: number | null
  /** The wind at the beach, knots; absent or null: not known, and no "calm". */
  windKt?: number | null
  /** SIMPLE-8, 1.2: the period of the part that drives the call (swellOf), seconds; absent: not known, no cap. */
  drivingS?: number | null
}

/*
 * THE QUALITY WORDS (Batch DRONE, Section 1.4; CORE 8.1 addendum, 16 Nov:
 * "2-3 ft RIDEABLE" and a "clean" band while the cams showed small and
 * wind-chopped). With the wind at CHOP_WIND_KT or more from cross-shore round
 * to onshore, the water is choppy: no "clean", no "Rideable"; the call says
 * how it is instead, "Poor · choppy" at Small and under, "Fair · textured"
 * for a size worth riding. 10 kt: the addendum's line, the same as Messy
 * onshore (src/core/surf.ts MESSY_ONSHORE_MPS).
 */
export const CHOP_WIND_KT = 10
export type SurfQuality = 'Very poor' | 'Poor' | 'Poor-Fair' | 'Fair' | 'Good' | 'Poor · choppy' | 'Fair · textured'
const CHOP_SIDES: ReadonlySet<WindSide> = new Set<WindSide>(['onshore', 'cross-onshore', 'cross-shore'])

/** Whether a wind chops the water at this beach: CHOP_WIND_KT or more, from cross-shore round to onshore. */
export function surfChop(windKt: number | null, side: WindSide | null): boolean {
  return windKt !== null && side !== null && windKt >= CHOP_WIND_KT && CHOP_SIDES.has(side)
}

/*
 * THE CHOP ITSELF (Batch FIX, Section 3.1). 16 Nov 10:50 AM the beach was
 * wind-chopped by a N wind sea while the model's NNW counted as
 * cross-offshore, so the rule above never fired (fixtures/truth/
 * 2026-11-16-vb-surf.json); on 17 Nov a "clean" stretch was shaded 6-7 PM
 * under N 13 kt. Now also: when the wind sea dominates the swell at the beach
 * (src/core/surfTransform.ts windSeaDominates: its energy after the transform
 * twice the swell's or more) and the wind is CHOP_WIND_KT or more from
 * anywhere but straight offshore, within OFFSHORE_HALF_DEG of it, the water
 * is choppy: "Poor · choppy", and no "clean".
 */
export const OFFSHORE_HALF_DEG = 30

/** Whether a wind blows from within OFFSHORE_HALF_DEG of straight offshore (the facing's opposite). */
export function nearOffshore(fromDeg: number, facing: number, halfDeg: number = OFFSHORE_HALF_DEG): boolean {
  return angleApart(fromDeg, (facing + 180) % 360) <= halfDeg
}

/** Whether a dominant wind sea chops the water: CHOP_WIND_KT or more from anywhere but near offshore. Unknown wind, direction or facing: no. */
export function seaChop(windKt: number | null, fromDeg: number | null, facing: number | null, windSeaDominant: boolean | null): boolean {
  if (windSeaDominant !== true || windKt === null || fromDeg === null || facing === null) return false
  return windKt >= CHOP_WIND_KT && !nearOffshore(fromDeg, facing)
}

/*
 * OFFSHORE IS NEVER CHOPPY UNDER 15 KT (SIMPLE-7, S2.5; 7 Dec, Sandbridge:
 * an 11 kt SW wind, offshore on the home, read "Poor · choppy" on the Surf
 * page). seaChop's own "near offshore" was within OFFSHORE_HALF_DEG, 30°, of
 * straight offshore while the side every screen says (src/core/coastFacing.ts
 * windSide) is offshore within 45°: the same wind was offshore and choppy at
 * once. A wind the side calls offshore at OFFSHORE_NO_CHOP_KT or less never
 * chops the water, whatever the sea; over it, the rules above as before.
 */
export const OFFSHORE_NO_CHOP_KT = 15

/** The one chop rule every screen reads: surfChop or seaChop, never for an offshore wind of OFFSHORE_NO_CHOP_KT or less. */
export function chopAt(windKt: number | null, fromDeg: number | null, facing: number | null, windSeaDominant: boolean | null): boolean {
  const side = fromDeg === null || facing === null ? null : windSide(fromDeg, facing)
  if (side === 'offshore' && windKt !== null && windKt <= OFFSHORE_NO_CHOP_KT) return false
  return surfChop(windKt, side) || seaChop(windKt, fromDeg, facing, windSeaDominant)
}

/*
 * SIZE AND QUALITY ARE TWO THINGS (Batch SIMPLE-3, Section 5.1; 23 Nov: 2-3 ft
 * clean, 10 s, light offshore read "Small" on the pill, Surfline said "Fair",
 * Jwilly: "def a go all day"). The number beside the pill is the size; the
 * pill is how good the water is for riding it: Poor, Poor-Fair, Fair, Good.
 *
 *   by size   under 2 ft Poor (SIMPLE-8b, POOR_FAIR_MIN_FT; it was 1 to 2 Poor-Fair), 2 to 4 Fair, 4 and up Good
 *             (the face's centre, the same one the number comes from)
 *   the wind  on the water: Bumpy drops a step, Messy two, no wind forecast one
 *             (the same drops as the size tag, src/core/surf.ts surfTag)
 *   the period under 6 s drops a step (wind chop's own period); not known: no change
 *   chop      the wind chops the water (surfChop, seaChop): "Poor · choppy"
 *             at Small and under, "Fair · textured" for a size worth riding
 *
 * The size tag (Flat, Small, Fun, Firing) stays for the filters that ask
 * "is it worth going" (surfOn); it is no longer what the pill says.
 */
export const QUALITY_SCALE = ['Poor', 'Poor-Fair', 'Fair', 'Good'] as const
export const QUALITY_SHORT_PERIOD_S = 6
const QUALITY_SIZE_FT = [1, 2, 4] as const

/*
 * HARD WIND (Batch SIMPLE-4, Section 4.2). 24 Nov 2026 at Virginia Beach
 * the pill said Fair with "Rideable" while the wind blew the water out. The
 * archived forecast for Atlantic Park that afternoon
 * (tests/data/wx-2026-11-21-24-vb/open-meteo-beach.json) has N to NNE at
 * 13-14 kt, gusts 21-27: cross-shore on a beach facing 100°, so the chop rule
 * fired, and at a size worth riding the chop rule's own words were
 * "Fair · textured". Now:
 *
 *   chop at HARD_CHOP_KT or more          "Poor · choppy", whatever the size
 *   offshore at HARD_OFFSHORE_KT or more  one step down (27 Nov field report)
 *
 * The wind is the one the chop rule saw (after a jetty's lee); not known: no change.
 */
export const HARD_CHOP_KT = 14
export const HARD_OFFSHORE_KT = 20

export interface QualityWind {
  /** Knots at the beach; null: not known. */
  kt: number | null
  /** The side in words ("offshore", "cross-shore"); null: not known. */
  side: string | null
}

/*
 * A SHORT SEA IS NEVER FAIR (SIMPLE-8, 1.2; 8 Dec, Virginia Beach: 1st St
 * Jetty 3:42 PM ours "Fair", Surfline "Poor", 2–3 ft on a 7 kt NNW
 * cross-shore wind; Sandbridge 5:45 PM "Fair" on a 6 s ENE wind sea). The
 * period the pill read was the forecast's swell partition's (13 s, a minor
 * part), not the part that breaks: so a wind sea of a size worth riding was
 * Fair. Now, when the part that drives the call (src/core/surfReads.ts
 * swellOf, `drivingS`) is SHORT_DRIVE_CAP_S or shorter, as the page prints it
 * (whole seconds), the pill is at most Poor-Fair, the chop words' Fair
 * included. The batch's "unless the wind is offshore or under 4 kt AND the
 * period is 9 s or more" can never hold at 7 s or less, so the cap has no
 * exception. Not known: no cap.
 */
export const SHORT_DRIVE_CAP_S = 7
const CAP_STEP = QUALITY_SCALE.indexOf('Poor-Fair')
export const shortDrive = (drivingS: number | null | undefined): boolean => drivingS != null && Number.isFinite(drivingS) && drivingS > 0 && Math.round(drivingS) <= SHORT_DRIVE_CAP_S

/*
 * UNDER 2 FT IS POOR AT BEST (SIMPLE-8b, 1.12; 10 Dec 8:47-9:02 AM, Virginia
 * Beach, a flat day: Surfline 1–2 ft knee to thigh, Very poor, the cams near
 * flat and glassy; ours "Poor–fair", two steps kind). By size alone 1 to 2 ft
 * of clean face was Poor-Fair; the 9 Dec morning (1.62 ft at 13 s, Surfline
 * Flat; tests/surfVb9Dec.test.ts) said the same. Now a face under
 * POOR_FAIR_MIN_FT is Poor at best, whatever the period: both mornings had a
 * long period (13 s, 10 s) and both were poor, so a long period does not lift
 * a small sea. Poor-Fair and up need the 2 ft.
 */
export const POOR_FAIR_MIN_FT = 2
const POOR_STEP = QUALITY_SCALE.indexOf('Poor')

/*
 * UNDER A FOOT IS VERY POOR (SIMPLE-8c, 6 and 8; 10 Dec, Long Beach Island:
 * ours "0–1 · Poor", Surfline "0–1 · Very poor"; 11 Dec 7:30 AM, Virginia
 * Beach: ours "Flat" over a "Poor" badge, the word and the badge at odds).
 * A face under VERY_POOR_UNDER_FT is "Very poor" whatever the wind, the
 * period or the chop: the first of the five steps (src/core/surfWeekRows.ts
 * SURF_QUALITY_STEPS), the one "Flat" (under 0.5 ft, src/core/surf.ts
 * SURF_SMALL_FT) always carries.
 */
export const VERY_POOR_UNDER_FT = 1

/*
 * DROPPED (SIMPLE-8d-1, 1.7's cap: "below about waist high at 10 s or less,
 * Poor-Fair at most unless 12 s or more"). It would make 23 Nov Poor-Fair:
 * 2-3 ft clean at 10 s, light offshore, Surfline "Fair", Jwilly "def a go
 * all day" (tests/surfSizeQuality.test.ts). Jwilly kept the 23 Nov row and
 * dropped the cap (SIMPLE-8d-1c); the short-drive cap (7 s, above) and the
 * 2 ft line stand.
 */
export function surfQuality(centerFt: number, chop: boolean, shape: SurfShape | null = 'Clean', periodS: number | null = null, wind: QualityWind | null = null, drivingS: number | null = null): SurfQuality {
  if (Number.isFinite(centerFt) && centerFt < VERY_POOR_UNDER_FT) return 'Very poor'
  const kt = wind?.kt ?? null
  const capped = shortDrive(drivingS)
  if (chop) {
    if (kt !== null && kt >= HARD_CHOP_KT) return 'Poor · choppy'
    const size = surfTag(centerFt, 'Clean')
    return size === 'Flat' || size === 'Small' ? 'Poor · choppy' : capped ? 'Poor-Fair' : 'Fair · textured'
  }
  const bySize = QUALITY_SIZE_FT.filter((ft) => centerFt >= ft).length
  const hardOffshore = kt !== null && kt >= HARD_OFFSHORE_KT && wind?.side === 'offshore'
  const drop = (shape === 'Clean' ? 0 : shape === 'Messy' ? 2 : 1) + (periodS !== null && periodS > 0 && periodS < QUALITY_SHORT_PERIOD_S ? 1 : 0) + (hardOffshore ? 1 : 0)
  const step = Math.max(0, bySize - drop)
  const small = Number.isFinite(centerFt) && centerFt < POOR_FAIR_MIN_FT
  return QUALITY_SCALE[Math.min(step, capped ? CAP_STEP : step, small ? POOR_STEP : step)]
}

/** Under this wind the water is glassy and the side of the beach it blows from means nothing: 5 kt (src/core/coastFacing.ts GLASSY_MPS). */
export const CALM_GLASSY_KT = 5
export const CALM_GLASSY_WORDS = 'Calm · glassy'
export const isCalmGlassy = (windKt: number | null | undefined): boolean => windKt !== null && windKt !== undefined && windKt < CALM_GLASSY_KT

export interface SurfCall {
  lowFt: number
  highFt: number
  /** "1–2 ft". */
  words: string
  size: SurfTag
  /** "clean, offshore"; "wind not forecast" when no wind came. */
  wind: string
  confidence: 'firm' | 'guess'
  /** The pill: Poor, Poor-Fair, Fair, Good (or the chop words); the size is `words`. */
  quality: SurfQuality
  /** Whether the wind chops the water this hour. */
  choppy: boolean
}

/*
 * FUN OR BETTER IS THE RATING'S (SIMPLE-8d-1, 1.7): "Fun or better" and
 * "Surf picks up" come from the pill (size, period and wind together), never
 * the size alone: Fair or Good, and never on a choppy hour, so they never
 * stand beside "choppy" or "blown out".
 */
export function surfFun(call: Pick<SurfCall, 'quality' | 'choppy'> | null): boolean {
  return call !== null && !call.choppy && (call.quality === 'Fair' || call.quality === 'Good')
}

export const SHAPE_WORD: Record<SurfShape, string> = { Clean: 'clean', Bumpy: 'bumpy', Messy: 'messy' }

export function surfCall(h: SurfHourIn | null, dayIndex: number): SurfCall | null {
  if (h === null || !Number.isFinite(h.centerFt)) return null
  const [lowFt, highFt] = surfBand(h.centerFt)
  const calm = h.chop !== true && isCalmGlassy(h.windKt)
  return {
    lowFt,
    highFt,
    words: `${lowFt}–${highFt} ft`,
    size: surfTag(h.centerFt, h.shape),
    wind: calm ? CALM_GLASSY_WORDS : [h.shape === null ? 'wind not forecast' : SHAPE_WORD[h.shape], h.side].filter((x) => x !== null).join(', '),
    confidence: dayIndex < SURF_SURE_DAYS ? 'firm' : 'guess',
    quality: surfQuality(h.centerFt, h.chop === true, h.shape, h.periodS ?? null, { kt: h.windKt ?? null, side: h.side }, h.drivingS ?? null),
    choppy: h.chop === true,
  }
}
