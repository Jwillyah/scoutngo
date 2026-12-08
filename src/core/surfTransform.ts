/*
 * THE SEA TO THE BEACH, PART BY PART (Batch DRONE, Section 1; the real fix
 * for CORE 8.1). One function turns a sea into faces at a beach, and both
 * sides of every comparison go through it: the forecast's parts
 * (Open-Meteo's swells and wind waves) and a buoy's (its spectral split).
 *
 * WHY. 16 Nov 10:50 AM, Virginia Beach: cams knee to thigh, the app "2-3 ft
 * Rideable" because buoy 44099's 1.2 m, 6 s NE wind sea came out "as faces
 * ~3.3 ft" (fixtures/truth/2026-11-16-vb-surf.json): the old step broke a
 * short wind sea 50-60° off the beach nearly like groundswell. 14 Nov was
 * the mirror (a cut to 0). Same root: no per-part transform.
 *
 * EACH PART, its height H (ft), period T and direction:
 *
 *   direction  the share of its energy that reaches the beach: cos² of its
 *              angle off the beach's normal, spread over ±PART_SPREAD_DEG the
 *              way a real sea is (five directions, each cos² where it faces
 *              in, 0 where it faces out), normalised to 1 head-on: it
 *              tapers from 100° off (14%) to nothing at about 135°
 *   period     the share of its height that breaks as a face: short period
 *              breaks much smaller than its Hs (periodShare): one smooth
 *              curve, about 0.43 at PERIOD_SHORT_S, 1 at PERIOD_LONG_S and
 *              over, and on down under 5 s
 *   the beach  the region's factor (src/core/beachFactor.ts), set against a
 *              12 s swell, where the period share is 1, so the two do not
 *              count the same thing twice
 *
 *   face_i = H_i × factor × periodShare(T_i) × √partShare(off_i)
 *
 * and the parts combine by energy, root-sum-square, never by adding heights.
 * A part with no period, or no direction at a beach with a known facing, is
 * left out: its break cannot be worked out, and a guess would be a number
 * we do not know. No usable part: null.
 */
import { angleApart } from './coastFacing.ts'

const FT = 3.28084

/** One part of a sea: its height in metres, period in seconds, the way it comes FROM in degrees. */
export interface SeaPart {
  heightM: number | null
  periodS: number | null
  fromDeg: number | null
}

/*
 * THE SPREAD. ±50°: a box five directions wide, about the spread of a short
 * wind sea. Fixed by 14 Nov 3:30 PM (tests/data/surf-2026-11-12-14/,
 * measurements/2026-11-16-surf-transform.md): 44100's 1.9 m 6 s sea from due
 * N, 100° off the oceanfront, while the beach had 1-2 ft (2-3 at 1st St
 * Jetty, 3:13 PM). At the old ±30° (src/core/surf.ts SPREAD_DEG) that sea
 * reached the beach with 3% of its energy; at ±45° with 10%, and 3:30 PM
 * read 0-1; at ±50° with 14%, and 1-2.
 */
export const PART_SPREAD_DEG = 50
const STEPS = [-1, -0.5, 0, 0.5, 1]
const spreadCos2 = (offDeg: number) => STEPS.reduce((m, k) => m + Math.max(0, Math.cos(((offDeg + k * PART_SPREAD_DEG) * Math.PI) / 180)) ** 2, 0) / STEPS.length
const HEAD_ON = spreadCos2(0)

/** The share of a part's energy that reaches a beach from `offDeg` off its normal, 0-1: about 0.66 at 50°, 0.14 at 100°, nothing from 140°. */
export function partShare(offDeg: number): number {
  return Math.max(0, Math.min(1, spreadCos2(Math.abs(offDeg)) / HEAD_ON))
}

/*
 * THE PERIOD. CORE 8.1's addendum: about 0.35-0.5 of Hs at 5-6 s, 0.9-1.1 at
 * 11 s and up. The long end is 1 at PERIOD_LONG_S: the beach factor already
 * holds what a 12 s swell does at this beach.
 *
 * ONE SMOOTH CURVE, NO FLOOR (SIMPLE-7b, 8 Dec 7:56 AM, Virginia Beach: the
 * app said 2–3 ft, Surfline and the beach 1–2, knee to thigh, from a 5-6 s
 * N-NE windswell the buoys read at 5.6-6.9 ft; tests/surfVb8Dec.test.ts).
 * Until then the share was a straight line from PERIOD_SHORT_S to
 * PERIOD_LONG_S held flat at 0.5 below 5 s, so the model's 0.8 m 3.3 s wind
 * chop broke as tall as a 5 s sea. Now it is a smoothstep of the period over
 * PERIOD_LONG_S, x = T / PERIOD_LONG_S:
 *
 *   share(T) = 3x² − 2x³   (x < 1), 1 from PERIOD_LONG_S
 *
 * smooth everywhere (its slope is 0 at both ends, no corner, no threshold),
 * and it sits on CORE 8.1's numbers: 0.43 at 5 s, 0.57 at 6 s, 0.78 at
 * 7.7 s, 0.98 at 10 s; 0.22 at 3.3 s. Against the old line it gives a 6 s sea
 * 3% less (14 Nov's 44100 N sea), a 7-8 s swell 5-8% more (7 Dec's SE swell),
 * and a 3-4 s chop half as much. Below PERIOD_SHORT_S the old line had
 * nothing to say; this curve keeps going down.
 */
export const PERIOD_SHORT_S = 5
export const PERIOD_LONG_S = 11

export function periodShare(periodS: number): number {
  if (!(periodS > 0)) return 0
  const x = Math.min(1, periodS / PERIOD_LONG_S)
  return x * x * (3 - 2 * x)
}

const usable = (p: SeaPart, facing: number | null): p is { heightM: number; periodS: number; fromDeg: number | null } =>
  p.heightM !== null && Number.isFinite(p.heightM) && p.heightM > 0 && p.periodS !== null && p.periodS > 0 && (facing === null || p.fromDeg !== null)

/** One part's face at the beach, feet; null when it cannot be worked out. `byPeriod` is the period share (the break's, periodShare; the chop rule's, chopShare). */
export function partFaceFt(p: SeaPart, facing: number | null, factor: number, byPeriod: (periodS: number) => number = periodShare): number | null {
  if (!usable(p, facing)) return null
  const share = facing === null ? 1 : partShare(angleApart(p.fromDeg as number, facing))
  return p.heightM * FT * factor * byPeriod(p.periodS) * Math.sqrt(share)
}

/** The sea's face at the beach, feet: the parts by energy (root-sum-square); null when no part can be worked out. */
export function seaFaceFt(parts: readonly SeaPart[], facing: number | null, factor: number): number | null {
  const faces = parts.map((p) => partFaceFt(p, facing, factor)).filter((f): f is number => f !== null)
  if (faces.length === 0) return null
  return Math.sqrt(faces.reduce((m, f) => m + f * f, 0))
}

/**
 * How much of a sea is heading for this beach, 0-1: the share of its energy
 * (H²) that reaches it. A buoy whose sea is mostly heading away (44099's bay
 * wind sea, 44014's offshore NW sea on 14 Nov) measures little of what
 * reaches this sand, and the nowcast weighs it by this (src/lib/surfPageData.ts
 * buoyLean). Null when no part can be worked out.
 */
export function seaReach(parts: readonly SeaPart[], facing: number | null): number | null {
  const ok = parts.filter((p) => usable(p, facing))
  if (ok.length === 0) return null
  if (facing === null) return 1
  const all = ok.reduce((m, p) => m + (p.heightM as number) ** 2, 0)
  if (!(all > 0)) return null
  return ok.reduce((m, p) => m + (p.heightM as number) ** 2 * partShare(angleApart(p.fromDeg as number, facing)), 0) / all
}

/* ---------------------------------------------------- the parts, from each source */

const POINTS: Record<string, number> = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 }
const point = (s: string | null): number | null => (s === null ? null : (POINTS[s] ?? null))

/** A buoy reading's spectral split, as src/lib/buoy.ts carries it. */
export interface BuoySplitIn {
  swellM: number | null
  swellS: number | null
  swellFrom: string | null
  windWaveM: number | null
  windWaveS: number | null
  windWaveFrom: string | null
}

/** A buoy's parts: its spectral split (swell and wind sea, each its own period and direction) when it sent one, else its whole sea as one part. */
export function buoySeaParts(b: { waveM: number; periodS: number | null; fromDeg: number | null; split?: BuoySplitIn | null }): SeaPart[] {
  const s = b.split ?? null
  if (s !== null && ((s.swellM ?? 0) > 0 || (s.windWaveM ?? 0) > 0)) {
    return [
      { heightM: s.swellM, periodS: s.swellS, fromDeg: point(s.swellFrom) },
      { heightM: s.windWaveM, periodS: s.windWaveS, fromDeg: point(s.windWaveFrom) },
    ].filter((p) => (p.heightM ?? 0) > 0)
  }
  return [{ heightM: b.waveM, periodS: b.periodS, fromDeg: b.fromDeg }]
}

/**
 * The forecast's parts at an hour (Open-Meteo Marine's names): the swells and
 * the wind waves it gives, and whatever of the whole sea (wave_height) they
 * leave out, as one more part at the whole sea's period and direction: the
 * face is the whole sea's energy (Batch Beach, Section 2: swell-only ran
 * 1.5 ft low at Sandbridge), each part broken its own way. The whole sea as
 * one part when no parts are given.
 */
export function forecastSeaParts(read: (name: string) => number | null): SeaPart[] {
  const part = (k: string): SeaPart => ({ heightM: read(`${k}_height`), periodS: read(`${k}_period`), fromDeg: read(`${k}_direction`) })
  const parts = ['swell_wave', 'secondary_swell_wave', 'tertiary_swell_wave', 'wind_wave'].map(part).filter((p) => (p.heightM ?? 0) > 0)
  const whole = part('wave')
  if (parts.length === 0) return [whole]
  const left = (whole.heightM ?? 0) ** 2 - parts.reduce((m, p) => m + (p.heightM as number) ** 2, 0)
  return left > 0 ? [...parts, { ...whole, heightM: Math.sqrt(left) }] : parts
}

/** Where a part's share reaches nothing: the spread's far edge past square-on (derived, not tuned). */
export const PART_GONE_DEG = 90 + PART_SPREAD_DEG

/* ------------------------------------------------- wind sea against swell */

/*
 * WHICH PART IS WIND SEA (Batch FIX, Section 3.1). 16 Nov 10:50 AM the beach
 * was wind-chopped by a N wind sea (fixtures/truth/2026-11-16-vb-surf.json)
 * and nothing said so: the model's NNW wind counted as cross-offshore. The
 * quality now keys on the chop itself, the wind sea against the swell at the
 * beach, each through the transform above.
 *
 * A part is wind sea or swell by its period, one line for both sources:
 *
 *   under WIND_SEA_MAX_S   wind sea, whatever the source called it. Open-
 *                          Meteo names its biggest part "swell" even at
 *                          3.5-4.5 s (tests/data/surf-2026-11-17/marine.json,
 *                          17 Nov 7 AM); NDBC split the same morning's sea as
 *                          wind waves at 4.3-5.0 s and 16 Nov's at 5.3 s
 *                          (tests/data/surf-2026-11-16/44099.spec,
 *                          tests/data/surf-2026-11-17/44099.spec)
 *   WIND_SEA_MAX_S and up  swell, even when the source called it wind waves
 *                          (src/core/surfReads.ts, Batch TRUTH 2: 44099's
 *                          9 s "wind waves" on 12 Nov were clean lines;
 *                          SIMPLE-7: its 7.7 s "wind waves" on 7 Dec too)
 *
 * 6 s: about the peak period of a sea fully grown under a 16 kt wind
 * (Pierson-Moskowitz, T ≈ 0.73 × U in m/s), so a part under it can be the
 * local wind's own sea; the measured splits above sit under it.
 *
 * NO BAND BETWEEN (SIMPLE-7, S2.2; 7 Dec 8:26 AM, Sandbridge): 44099 split
 * its 1.5 m sea as "wind waves" at 7.7 s SE beside a 0.1 m 10.5 s E swell,
 * under a SW wind blowing off the beach (tests/data/surf-2026-12-07-sandbridge/).
 * That 7.7 s sea was the surf; the page named it wind waves, put the 0.3 ft
 * swell on the headline, and the chop rule counted it as the wind's own sea.
 * On this coast 6-9 s is the surf, so from WIND_SEA_MAX_S up a part is swell,
 * whatever the source called it; SWELL_FROM_S stays as the line under which
 * swell is said "short-period swell" (src/core/surfReads.ts).
 */
export const WIND_SEA_MAX_S = 6
export const SWELL_FROM_S = 8

export type SeaKind = 'swell' | 'wind'
export interface KindPart extends SeaPart {
  kind: SeaKind
}

/** Wind sea or swell, by the period: under WIND_SEA_MAX_S wind sea, from it up swell; the source's own name only when it gave no period. */
export function seaKind(periodS: number | null, named: SeaKind): SeaKind {
  if (periodS === null || !(periodS > 0)) return named
  return periodS < WIND_SEA_MAX_S ? 'wind' : 'swell'
}

/** The forecast's parts, each named wind sea or swell (forecastSeaParts, kept apart). */
export function forecastSeaKinds(read: (name: string) => number | null): KindPart[] {
  const part = (k: string, named: SeaKind): KindPart => {
    const p = { heightM: read(`${k}_height`), periodS: read(`${k}_period`), fromDeg: read(`${k}_direction`) }
    return { ...p, kind: seaKind(p.periodS, named) }
  }
  const parts = [part('swell_wave', 'swell'), part('secondary_swell_wave', 'swell'), part('tertiary_swell_wave', 'swell'), part('wind_wave', 'wind')].filter((p) => (p.heightM ?? 0) > 0)
  const whole = part('wave', 'swell')
  if (parts.length === 0) return [whole]
  const left = (whole.heightM ?? 0) ** 2 - parts.reduce((m, p) => m + (p.heightM as number) ** 2, 0)
  return left > 0 ? [...parts, { ...whole, heightM: Math.sqrt(left) }] : parts
}

/** A buoy's parts, each named: its split's swell and wind waves by the same period lines; its whole sea, by its period, when it sent no split. */
export function buoySeaKinds(b: { waveM: number; periodS: number | null; fromDeg: number | null; split?: BuoySplitIn | null }): KindPart[] {
  const s = b.split ?? null
  if (s !== null && ((s.swellM ?? 0) > 0 || (s.windWaveM ?? 0) > 0)) {
    const out: KindPart[] = [
      { heightM: s.swellM, periodS: s.swellS, fromDeg: point(s.swellFrom), kind: seaKind(s.swellS, 'swell') },
      { heightM: s.windWaveM, periodS: s.windWaveS, fromDeg: point(s.windWaveFrom), kind: seaKind(s.windWaveS, 'wind') },
    ]
    return out.filter((p) => (p.heightM ?? 0) > 0)
  }
  return [{ heightM: b.waveM, periodS: b.periodS, fromDeg: b.fromDeg, kind: seaKind(b.periodS, 'swell') }]
}

/*
 * HOW MUCH OF A SEA AT THE BEACH IS SWELL, SMOOTHLY (SIMPLE-7b, 8 Dec 7:56 AM,
 * Virginia Beach; tests/surfVb8Dec.test.ts). seaKind draws one line at
 * WIND_SEA_MAX_S for the names; the buoy's lean (src/lib/surfPageData.ts
 * buoyLean) must not jump at it: 44099's 5.9 s NE sea and 44100's 6.5 s NNE
 * sea that morning were the same windswell on either side of 6 s. So each
 * part counts as swell by a logistic of its period, a half at WIND_SEA_MAX_S,
 * SWELL_RAMP_S wide:
 *
 *   w(T) = 1 / (1 + e^(−(T − WIND_SEA_MAX_S) / SWELL_RAMP_S))
 *
 * about 0.12 at 5 s, 0.45 at 5.9 s, 0.73 at 6.5 s, 0.97 at 7.7 s, 1 from 9 s.
 * The sea's share is its parts' w by their energy at the beach (face²).
 */
export const SWELL_RAMP_S = 0.5
export function swellWeight(periodS: number): number {
  if (!(periodS > 0)) return 0
  return 1 / (1 + Math.exp(-(periodS - WIND_SEA_MAX_S) / SWELL_RAMP_S))
}

/** The share, 0-1, of a sea's energy at this beach that is swell by swellWeight; null when no part can be worked out or none reaches it. */
export function seaSwellShare(parts: readonly SeaPart[], facing: number | null, factor: number): number | null {
  let all = 0
  let swell = 0
  for (const p of parts) {
    const f = partFaceFt(p, facing, factor)
    if (f === null) continue
    all += f * f
    swell += f * f * swellWeight(p.periodS as number)
  }
  return all > 0 ? swell / all : null
}

/*
 * THE CHOP RULE'S PERIOD SHARE, KEPT (SIMPLE-7b). The wind sea against the
 * swell (windSeaDominates) was set on 16 Nov with the old straight line:
 * half at CHOP_SHORT_S and under, all of it at PERIOD_LONG_S. The smooth
 * break (periodShare) shrinks a 2-4 s chop to a third of its height, which is
 * right for how tall it breaks and wrong for how rough it makes the water:
 * 16 Nov 10:30 AM the forecast's 2.6 s and 4.4 s N chop (wind-chopped, the
 * truth) fell to 1.9× the swell, under WIND_SEA_DOMINANCE
 * (tests/surfWindSea.test.ts). So the chop question keeps its own line,
 * unchanged; only the height changed.
 */
export const CHOP_SHORT_S = 5
export const CHOP_SHORT_SHARE = 0.5
export function chopShare(periodS: number): number {
  if (!(periodS > 0)) return 0
  if (periodS <= CHOP_SHORT_S) return CHOP_SHORT_SHARE
  if (periodS >= PERIOD_LONG_S) return 1
  return CHOP_SHORT_SHARE + ((periodS - CHOP_SHORT_S) / (PERIOD_LONG_S - CHOP_SHORT_S)) * (1 - CHOP_SHORT_SHARE)
}

/** The energy (face², ft²) of the wind sea and of the swell that reach this beach, by the chop rule's period share (chopShare); null when no part can be worked out. */
export function seaEnergyAtBeach(parts: readonly KindPart[], facing: number | null, factor: number): { windFt2: number; swellFt2: number } | null {
  let windFt2 = 0
  let swellFt2 = 0
  let any = false
  for (const p of parts) {
    const f = partFaceFt(p, facing, factor, chopShare)
    if (f === null) continue
    any = true
    if (p.kind === 'wind') windFt2 += f * f
    else swellFt2 += f * f
  }
  return any ? { windFt2, swellFt2 } : null
}

/*
 * THE WIND SEA DOMINATES when its energy at the beach is WIND_SEA_DOMINANCE
 * times the swell's or more (the batch's line: "wind-sea energy ≥ 2× swell
 * after the transform"). A sea with nothing reaching the beach does not
 * dominate anything; null when no part can be worked out.
 */
export const WIND_SEA_DOMINANCE = 2
export function windSeaDominates(e: { windFt2: number; swellFt2: number } | null): boolean | null {
  if (e === null) return null
  return e.windFt2 > 0 && e.windFt2 >= WIND_SEA_DOMINANCE * e.swellFt2
}
