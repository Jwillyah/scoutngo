/*
 * THE SURF SIZE UNDER A FOOT IN WORDS (SIMPLE-8, 4.13; 4.11's first line).
 * 9 Dec, 8:25-8:32 AM, Virginia Beach: the home and the Surf header said
 * "1–2 ft" while the Buoys page said "≈ 0.2 ft at this beach, forecast ≈
 * 0.3 ft" and Surfline said Flat (0.4 ft). Under a foot of face, a range of
 * whole feet can only say "0–1", which reads as "maybe a foot"; the size is
 * said as what it is instead, by the number:
 *
 *   under SURF_SMALL_FT (0.6 ft)  "Flat"        (src/core/surf.ts surfTag's
 *                                                own Flat line, so the word
 *                                                and the tag never disagree)
 *   0.6 to under 1 ft             "Ankle high"
 *   1 ft and up                   the call's range, "1–2 ft" (surfCall)
 *
 * Read from the centre the call was made from (RangeHour.centerFt), never
 * from the range's ends.
 */
import { SURF_SMALL_FT } from './surf.ts'

/** Under this, feet of face, the size is said in words, not as a range. */
export const SURF_WORDS_UNDER_FT = 1
export const FLAT_WORDS = 'Flat'
export const ANKLE_WORDS = 'Ankle high'

/** "Flat", "Ankle high", or the call's own range words; null when there is no call. */
export function surfSizeWords(centerFt: number | null | undefined, rangeWords: string | null | undefined): string | null {
  if (rangeWords === null || rangeWords === undefined) return null
  if (centerFt === null || centerFt === undefined || !Number.isFinite(centerFt) || centerFt >= SURF_WORDS_UNDER_FT) return rangeWords
  return centerFt < SURF_SMALL_FT ? FLAT_WORDS : ANKLE_WORDS
}

/** Whether the words carry their own unit ("1–2 ft") or none ("Flat"). */
export const sizeHasFeet = (words: string | null): boolean => words !== null && /\d/.test(words)
