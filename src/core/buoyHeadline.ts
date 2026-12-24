/*
 * THE BUOY'S HEADLINE AT THIS BEACH (Batch NOW, Section 2.3; 13 Nov: the
 * Buoys page led with 44099's 3.6 ft while the NW wind blew that chop out to
 * sea and the beach was flat, Surfline "Flat", ours 0-1).
 *
 * When the waves the buoy reads come from the land side of this beach (more
 * than 90° off the way it faces), they are wind chop blowing out to sea: the
 * page leads with what reaches the beach, the as-faces number ("≈ 0 ft
 * here"), and the buoy's own height is a row under it ("3.6 ft wind chop
 * blowing out to sea"). One comparison word for the Surf and Buoys pages:
 * "bigger than forecast", "smaller than forecast", or nothing when they are
 * within BUOY_MATCH_FT (src/core/surfRange.ts buoyVsForecast), as faces
 * against as faces.
 */
import { buoyVsForecast } from './surfRange.ts'

const apart = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

/** The waves come from behind the beach: blowing out to sea. */
export function blowingOut(waveFromDeg: number | null, facingDeg: number | null): boolean {
  return waveFromDeg !== null && facingDeg !== null && apart(waveFromDeg, facingDeg) > 90
}

/** "bigger than forecast" / "smaller than forecast", or null when in line: as faces against as faces, on both pages. */
export function forecastWord(faceFt: number | null, forecastFaceFt: number | null): 'bigger than forecast' | 'smaller than forecast' | null {
  if (faceFt === null || forecastFaceFt === null || !Number.isFinite(faceFt) || !Number.isFinite(forecastFaceFt)) return null
  const v = buoyVsForecast(faceFt, forecastFaceFt)
  return v === 'in line with' ? null : `${v} forecast` as 'bigger than forecast' | 'smaller than forecast'
}

/*
 * AGAINST THE RANGE THE HEADER PRINTS (SIMPLE-8, 1.2; 8 Dec 3:42 PM, 1st St
 * Jetty: the header said 2–3 ft and the buoy tile "≈ 2.4 ft at this beach ·
 * bigger than forecast"; Sandbridge, 2–3 ft and "≈ 1.6 ft · matches the
 * forecast"). forecastWord set the buoy against the hour's centre with half a
 * foot either way, so a 2.4 inside "2–3" could be "bigger" and a 1.6 below it
 * "matches". Now the buoy's beach number against the forecast's range for the
 * same hour (src/core/surfCall.ts surfBand, the range the header prints):
 * inside it, ends included, "matches the forecast"; above the top, "bigger";
 * below the bottom, "smaller". The face is compared as printed, to a tenth.
 */
export type RangeWord = 'matches the forecast' | 'bigger than forecast' | 'smaller than forecast'
export function forecastRangeWord(faceFt: number | null, lowFt: number | null, highFt: number | null): RangeWord | null {
  if (faceFt === null || lowFt === null || highFt === null || !Number.isFinite(faceFt) || !Number.isFinite(lowFt) || !Number.isFinite(highFt) || lowFt > highFt) return null
  const f = Math.round(faceFt * 10) / 10
  if (f > highFt) return 'bigger than forecast'
  if (f < lowFt) return 'smaller than forecast'
  return 'matches the forecast'
}

/*
 * ONE VERDICT FOR BOTH SCREENS (SIMPLE-8d-2h, 5; 23 Dec 12:24, Virginia
 * Beach: the Surf page's buoy tile said "≈ 2.3 ft at this beach · matches the
 * forecast" while the Buoys page said "Bigger than forecast · forecast ≈ 1.4 ft
 * at this beach", under a header of 2–3 ft). The Buoys page set the buoy
 * against the raw model's hour at the reading (not the leaned call the header
 * prints) and by a centre with BUOY_MATCH_FT either way, the tile against the
 * header's range. Now both take this: the buoy's beach face against one range
 * (src/lib/surfGlass.ts buoyVsForecastNow picks it), the range's ends the one
 * threshold (forecastRangeWord), and the forecast said as the header says it.
 */
export interface BuoyVerdict {
  /** The buoy's reading as faces at this beach, feet. */
  faceFt: number
  /** Null when no forecast range is known for the hour. */
  word: RangeWord | null
  /** The forecast's size as the header prints it ("2–3 ft"); null when not known. */
  forecast: string | null
}
export function buoyVerdict(faceFt: number, against: { lowFt: number; highFt: number; words: string | null } | null): BuoyVerdict {
  if (against === null) return { faceFt, word: null, forecast: null }
  return { faceFt, word: forecastRangeWord(faceFt, against.lowFt, against.highFt), forecast: against.words }
}
