/*
 * THE HARMONIC TIDE (batch TIDES-1, section 2; Jwilly, 25 Dec): a tide worked
 * out on the phone from a table of constituents (amplitude, Greenwich phase
 * lag), the 17 of EOT20. Nothing is asked for: the sum, the turns and the
 * curve are arithmetic here.
 *
 * Ported from pyTMD (Tyler Sutterley, MIT licence;
 * https://github.com/tsutterley/pyTMD): the mean longitudes are
 * pyTMD/astro.py mean_longitudes method 'ASTRO5' (Meeus), the Doodson
 * coefficients are pyTMD/data/doodson.json, and the nodal corrections are
 * pyTMD/constituents.py nodal_modulation with corrections 'FES', which is
 * Schureman's: Schureman (1958), Manual of Harmonic Analysis and Prediction
 * of Tides, US Coast and Geodetic Survey Special Publication 98.
 *
 * The convention is pyTMD's and NOAA's, the same one:
 *   height = sum f * A * cos(V0 + u - G)
 * where V0 is the equilibrium argument at the time (Greenwich), u and f the
 * nodal corrections at the time, A the amplitude and G the Greenwich phase
 * lag. tests/tidePredict.test.ts holds it to NOAA's own predictions.
 */

/** One constituent of a place's tide: amplitude in metres, Greenwich phase lag in degrees. */
export interface Constituent {
  name: string
  amp: number
  phase: number
}

export interface TideTurn {
  at: Date
  metres: number
  kind: 'high' | 'low'
}

/**
 * Doodson coefficients on (tau, s, h, p, N, p', k), pyTMD/data/doodson.json:
 * tau mean lunar time, s h p N p' the mean longitudes of the Moon, Sun, lunar
 * perigee, lunar node and solar perigee, k a multiple of 90 degrees.
 *
 * One departure, SA: Schureman's argument h, as NOAA's constants are phased,
 * not pyTMD's default h - p'. The two differ by p' (about 283 degrees, near
 * constant). With h - p' every NOAA station in tests/tidePredict.test.ts read
 * 0.02 to 0.09 m low at both highs and lows, a level offset; with h the mean
 * offset is under 0.01 m. pyTMD's climate_solar_perigee option is this same
 * choice. A table phased the other way (h - p') must be converted before it
 * reaches this file.
 */
const DOODSON = {
  '2N2': [2, -2, 0, 2, 0, 0, 0],
  J1: [1, 2, 0, -1, 0, 0, 1],
  K1: [1, 1, 0, 0, 0, 0, 1],
  K2: [2, 2, 0, 0, 0, 0, 0],
  M2: [2, 0, 0, 0, 0, 0, 0],
  M4: [4, 0, 0, 0, 0, 0, 0],
  MF: [0, 2, 0, 0, 0, 0, 0],
  MM: [0, 1, 0, -1, 0, 0, 0],
  N2: [2, -1, 0, 1, 0, 0, 0],
  O1: [1, -1, 0, 0, 0, 0, -1],
  P1: [1, 1, -2, 0, 0, 0, -1],
  Q1: [1, -2, 0, 1, 0, 0, -1],
  S1: [1, 1, -1, 0, 0, 0, 2],
  S2: [2, 2, -2, 0, 0, 0, 0],
  SA: [0, 0, 1, 0, 0, 0, 0],
  SSA: [0, 0, 2, 0, 0, 0, 0],
  T2: [2, 2, -3, 0, 0, 1, 0],
} as const satisfies Record<string, readonly number[]>

export type ConstituentName = keyof typeof DOODSON
export const SUPPORTED_CONSTITUENTS = Object.keys(DOODSON) as ConstituentName[]

/** EOT20's and NOAA's names for one constituent, any case ("Mf", "MF", "mf"). */
export function constituentName(name: string): ConstituentName | null {
  const key = name.trim().toUpperCase()
  return key in DOODSON ? (key as ConstituentName) : null
}

const DEG = Math.PI / 180
const MS_PER_DAY = 86_400_000
const MJD_UNIX_EPOCH = 40587
const MJD_J2000 = 51544.5
const DAYS_PER_CENTURY = 36525
/** TT minus UTC (32.184 s plus 37 leap seconds): the longitudes are in dynamic time, the hour angle in UT. */
const TT_MINUS_UTC_DAYS = 69.184 / 86_400

/** Meeus's polynomials in Julian centuries from J2000 (pyTMD ASTRO5), degrees. */
const MOON = [218.3164477, 481267.88123421, -1.5786e-3, 1.855835e-6, -1.53388e-8]
const ELONGATION = [297.8501921, 445267.1114034, -1.8819e-3, 1.83195e-6, -8.8445e-9]
const PERIGEE = [83.3532465, 4069.0137287, -1.032e-2, -1.249172e-5]
const NODE = [125.04452, -1934.136261, 2.0708e-3, 2.22222e-6]
const SOLAR_PERIGEE = [282.94, 1.7192]

function poly(c: readonly number[], t: number): number {
  let sum = 0
  for (let i = c.length - 1; i >= 0; i -= 1) sum = sum * t + c[i]
  return sum
}

/** The mean longitudes s, h, p, N, p' in degrees at a Modified Julian Date (TT). */
function meanLongitudes(mjdTT: number): [number, number, number, number, number] {
  const t = (mjdTT - MJD_J2000) / DAYS_PER_CENTURY
  const s = poly(MOON, t)
  const h = s - poly(ELONGATION, t)
  return [s, h, poly(PERIGEE, t), poly(NODE, t), poly(SOLAR_PERIGEE, t)]
}

/**
 * Speed of a constituent, degrees per hour, from its Doodson numbers and the
 * linear rates of the longitudes (tau runs at 15 - s' + h').
 */
export function constituentSpeed(name: ConstituentName): number {
  const perHour = (c: readonly number[]) => c[1] / DAYS_PER_CENTURY / 24
  const ds = perHour(MOON)
  const dh = ds - perHour(ELONGATION)
  const rates = [15 - ds + dh, ds, dh, perHour(PERIGEE), perHour(NODE), perHour(SOLAR_PERIGEE)]
  const d = DOODSON[name]
  let speed = 0
  for (let i = 0; i < 6; i += 1) speed += d[i] * rates[i]
  return speed
}

/** Schureman's angles from the lunar node N (radians), pyTMD astro.schureman_arguments: the ones these 17 need (M1 and L2, which need the perigee, are not among them). */
function schureman(N: number) {
  const I = Math.acos(0.913694997 - 0.035692561 * Math.cos(N))
  const at1 = Math.atan(1.01883 * Math.tan(N / 2))
  const at2 = Math.atan(0.64412 * Math.tan(N / 2))
  let xi = -at1 - at2 + N
  xi = Math.atan2(Math.sin(xi), Math.cos(xi))
  const nu = at1 - at2
  /* Schureman p. 45 eq. 224 (K1) and p. 46 eq. 232 (K2). */
  const nuP = Math.atan((Math.sin(2 * I) * Math.sin(nu)) / (Math.sin(2 * I) * Math.cos(nu) + 0.3347))
  const sin2I = Math.sin(I) ** 2
  const nuS = 0.5 * Math.atan((sin2I * Math.sin(2 * nu)) / (sin2I * Math.cos(2 * nu) + 0.0727))
  return { I, xi, nu, nuP, nuS }
}

/** Nodal factor f and angle u (radians) for each constituent, Schureman (pyTMD nodal_modulation, corrections 'FES'). */
function nodal(name: ConstituentName, a: ReturnType<typeof schureman>): [number, number] {
  const { I, xi, nu, nuP, nuS } = a
  switch (name) {
    case 'M2':
    case 'N2':
    case '2N2':
      /* Schureman p. 25 eq. 78 */
      return [Math.cos(I / 2) ** 4 / 0.9154, 2 * xi - 2 * nu]
    case 'M4': {
      /* compound: M2 twice */
      const f = Math.cos(I / 2) ** 4 / 0.9154
      return [f * f, 2 * (2 * xi - 2 * nu)]
    }
    case 'O1':
    case 'Q1':
      /* eq. 75 */
      return [(Math.sin(I) * Math.cos(I / 2) ** 2) / 0.38, 2 * xi - nu]
    case 'J1':
      /* eq. 76 */
      return [Math.sin(2 * I) / 0.7214, -nu]
    case 'K1':
      /* eq. 227 */
      return [Math.sqrt(0.8965 * Math.sin(2 * I) ** 2 + 0.6001 * Math.sin(2 * I) * Math.cos(nu) + 0.1006), -nuP]
    case 'K2':
      /* eq. 235 */
      return [Math.sqrt(19.0444 * Math.sin(I) ** 4 + 2.7702 * Math.sin(I) ** 2 * Math.cos(2 * nu) + 0.0981), -2 * nuS]
    case 'MF':
      /* eq. 74 */
      return [Math.sin(I) ** 2 / 0.1578, -2 * xi]
    case 'MM':
      /* eq. 73 */
      return [(2 / 3 - Math.sin(I) ** 2) / 0.5021, 0]
    case 'P1':
    case 'S1':
    case 'S2':
    case 'T2':
    case 'SA':
    case 'SSA':
      return [1, 0]
  }
}

/** A table ready to sum: the known constituents, and the names that were not. */
export interface TideTable {
  parts: { name: ConstituentName; amp: number; phase: number }[]
  skipped: string[]
}

/** Sort a place's constituents into the ones this predictor knows and the names it skipped (any other name is skipped, never guessed). */
export function tideTable(constituents: readonly Constituent[]): TideTable {
  const parts: TideTable['parts'] = []
  const skipped: string[] = []
  for (const c of constituents) {
    const name = constituentName(c.name)
    if (name === null || !Number.isFinite(c.amp) || !Number.isFinite(c.phase)) skipped.push(c.name)
    else parts.push({ name, amp: c.amp, phase: c.phase })
  }
  return { parts, skipped }
}

function heightAt(parts: TideTable['parts'], ms: number): number {
  const mjd = ms / MS_PER_DAY + MJD_UNIX_EPOCH
  const [s, h, p, n, pp] = meanLongitudes(mjd + TT_MINUS_UTC_DAYS)
  const hour = 24 * (mjd - Math.floor(mjd))
  const tau = 15 * hour - s + h
  const args = [tau, s, h, p, n, pp, 90]
  const astro = schureman(n * DEG)
  let sum = 0
  for (const c of parts) {
    const d = DOODSON[c.name]
    let v0 = 0
    for (let i = 0; i < 7; i += 1) v0 += d[i] * args[i]
    const [f, u] = nodal(c.name, astro)
    sum += f * c.amp * Math.cos(v0 * DEG + u - c.phase * DEG)
  }
  return sum
}

/** The tide at one moment, metres about mean sea level, from the constituents this predictor knows (tideTable lists the rest). */
export function tideHeight(constituents: readonly Constituent[], at: Date): number {
  return heightAt(tideTable(constituents).parts, at.getTime())
}

/** The tide every stepMinutes from start to end inclusive: t epoch ms, m metres about mean sea level. */
export function tideSeries(constituents: readonly Constituent[], start: Date, end: Date, stepMinutes: number): { t: number; m: number }[] {
  const parts = tideTable(constituents).parts
  const step = stepMinutes * 60_000
  const out: { t: number; m: number }[] = []
  if (!(step > 0)) return out
  for (let t = start.getTime(); t <= end.getTime(); t += step) out.push({ t, m: heightAt(parts, t) })
  return out
}

/** The fine series tideTurns searches, minutes; each turn is then refined to under REFINE_MS. */
export const TURN_SCAN_MINUTES = 6
const REFINE_MS = 10_000
/**
 * A wiggle is not a tide: two neighbouring turns closer than WIGGLE_GAP_MS
 * whose heights differ by less than WIGGLE_METRES are a shoulder on one rise
 * or fall (a stand of the tide), and both go. Dropping the pair keeps highs
 * and lows alternating, the one either side of it being of opposite kinds.
 */
export const WIGGLE_GAP_MS = 2 * 3_600_000
export const WIGGLE_METRES = 0.03

/** Golden-section search for the peak (sign 1) or trough (sign -1) of the tide in [a, b]. */
function refine(parts: TideTable['parts'], a: number, b: number, sign: 1 | -1): number {
  const g = (Math.sqrt(5) - 1) / 2
  let x1 = b - g * (b - a)
  let x2 = a + g * (b - a)
  let f1 = sign * heightAt(parts, x1)
  let f2 = sign * heightAt(parts, x2)
  while (b - a > REFINE_MS) {
    if (f1 > f2) {
      b = x2
      x2 = x1
      f2 = f1
      x1 = b - g * (b - a)
      f1 = sign * heightAt(parts, x1)
    } else {
      a = x1
      x1 = x2
      f1 = f2
      x2 = a + g * (b - a)
      f2 = sign * heightAt(parts, x2)
    }
  }
  return (a + b) / 2
}

/** The highs and lows between start and end: found on a TURN_SCAN_MINUTES series, refined by golden section, wiggles dropped (WIGGLE_GAP_MS, WIGGLE_METRES). */
export function tideTurns(constituents: readonly Constituent[], start: Date, end: Date): TideTurn[] {
  const parts = tideTable(constituents).parts
  if (parts.length === 0) return []
  const step = TURN_SCAN_MINUTES * 60_000
  const series = tideSeries(constituents, start, end, TURN_SCAN_MINUTES)
  const turns: TideTurn[] = []
  for (let i = 1; i + 1 < series.length; i += 1) {
    const [a, b, c] = [series[i - 1].m, series[i].m, series[i + 1].m]
    const high = b > a && b >= c
    const low = b < a && b <= c
    if (!high && !low) continue
    const t = refine(parts, series[i].t - step, series[i].t + step, high ? 1 : -1)
    turns.push({ at: new Date(t), metres: heightAt(parts, t), kind: high ? 'high' : 'low' })
  }
  const out: TideTurn[] = []
  for (const turn of turns) {
    const last = out[out.length - 1]
    if (last !== undefined && turn.at.getTime() - last.at.getTime() < WIGGLE_GAP_MS && Math.abs(turn.metres - last.metres) < WIGGLE_METRES) out.pop()
    else out.push(turn)
  }
  return out
}
