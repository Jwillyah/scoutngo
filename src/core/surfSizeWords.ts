/*
 * THE SURF SIZE UNDER A FOOT IN WORDS (SIMPLE-8, 4.13; 4.11's first line).
 * 9 Dec, 8:25-8:32 AM, Virginia Beach: the home and the Surf header said
 * "1–2 ft" while the Buoys page said "≈ 0.2 ft at this beach, forecast ≈
 * 0.3 ft" and Surfline said Flat (0.4 ft). Under a foot of face, a range of
 * whole feet can only say "0–1", which reads as "maybe a foot"; the size is
 * said as what it is instead, by the number:
 *
 *   under SURF_SMALL_FT (0.5 ft)  "Flat"        (src/core/surf.ts surfTag's
 *                                                own Flat line, so the word
 *                                                and the tag never disagree)
 *   0.5 to under 1 ft             "Ankle high" (SIMPLE-8c, 8: from 0.5, it was 0.6)
 *   1 to under 1.5 ft             "Ankle to knee" (SIMPLE-8b, 1.4, below)
 *   1.5 ft and up                 the call's range, "1–2 ft" (surfCall)
 *
 * Read from the centre the call was made from (RangeHour.centerFt), never
 * from the range's ends.
 */
import { SURF_SMALL_FT } from './surf.ts'
import { rangeSizeWords } from './surfReads.ts'

/** Under this, feet of face, the size is said in words, not as a range. */
export const SURF_WORDS_UNDER_FT = 1
export const FLAT_WORDS = 'Flat'
export const ANKLE_WORDS = 'Ankle high'

/*
 * THE HEADER AND THE BODY WORD, ONE ESTIMATE (SIMPLE-8b, 1.4; 9 Dec 10:10 AM,
 * Sandbridge: the cam ankle to knee, glassy; ours "1–2 ft · Poor–fair · ankle
 * to knee": the word a HIT, the number a MISS). The body word came from the
 * range's ends (1 ft "ankle", 2 ft "knee", src/core/surfReads.ts
 * rangeSizeWords) and the header from the centre's whole-foot band, so a
 * centre of 1.2 ft said "1–2 ft" over "ankle to knee", which is under 1.5 ft.
 * Now both read the one centre:
 *
 *   under ANKLE_KNEE_UNDER_FT (1.5 ft)  header "Ankle to knee", body "ankle to knee"
 *   1.5 to under 2 ft                    header "1–2 ft", body "knee to thigh"
 *   2 ft and up                          the range and its ends' words, as before
 *
 * (Under a foot, "Flat" and "Ankle high" as in 4.13.)
 */
export const ANKLE_KNEE_UNDER_FT = 1.5
export const ANKLE_KNEE_WORDS = 'Ankle to knee'
/* Where the range's own words take over again: the 2 ft the band "2–3" starts at. */
const BODY_BY_CENTRE_UNDER_FT = 2

/** "Flat", "Ankle high", "Ankle to knee", or the call's own range words; null when there is no call. */
export function surfSizeWords(centerFt: number | null | undefined, rangeWords: string | null | undefined): string | null {
  if (rangeWords === null || rangeWords === undefined) return null
  if (centerFt === null || centerFt === undefined || !Number.isFinite(centerFt) || centerFt >= ANKLE_KNEE_UNDER_FT) return rangeWords
  if (centerFt >= SURF_WORDS_UNDER_FT) return ANKLE_KNEE_WORDS
  return centerFt < SURF_SMALL_FT ? FLAT_WORDS : ANKLE_WORDS
}

/** The body word for the same centre the header reads: "ankle to knee" only under 1.5 ft, "knee to thigh" to 2 ft, then the range's ends' words (rangeSizeWords). */
export function surfBodyWords(centerFt: number | null | undefined, lowFt: number, highFt: number): string {
  if (centerFt === null || centerFt === undefined || !Number.isFinite(centerFt) || centerFt >= BODY_BY_CENTRE_UNDER_FT) return rangeSizeWords(lowFt, highFt)
  if (centerFt < SURF_SMALL_FT) return 'flat'
  if (centerFt < SURF_WORDS_UNDER_FT) return 'ankle high'
  return centerFt < ANKLE_KNEE_UNDER_FT ? 'ankle to knee' : 'knee to thigh'
}

/** Whether the words carry their own unit ("1–2 ft") or none ("Flat"). */
export const sizeHasFeet = (words: string | null): boolean => words !== null && /\d/.test(words)

/*
 * WHO THE SIZE IS FOR (SIMPLE-8d-1, 1.8). Above head high, from OVERHEAD_FT
 * (8 ft, where src/core/surfReads.ts bodyPart says "overhead"):
 * "Overhead · experienced only". Below thigh, from SURF_SMALL_FT (under it
 * is Flat, nothing to learn on) to under ANKLE_KNEE_UNDER_FT (1.5 ft, where
 * "knee to thigh" starts): "small · good for learning". Between: nothing.
 * Read from the one centre; not known, nothing.
 */
export const OVERHEAD_FT = 8
export const OVERHEAD_NOTE = 'Overhead · experienced only'
export const LEARNING_NOTE = 'small · good for learning'
export function surfSizeNote(centerFt: number | null | undefined): string | null {
  if (centerFt === null || centerFt === undefined || !Number.isFinite(centerFt)) return null
  if (centerFt >= OVERHEAD_FT) return OVERHEAD_NOTE
  if (centerFt >= SURF_SMALL_FT && centerFt < ANKLE_KNEE_UNDER_FT) return LEARNING_NOTE
  return null
}
