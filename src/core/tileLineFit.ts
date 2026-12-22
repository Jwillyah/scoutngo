/*
 * SIMPLE-8d-2b, 5 (Jwilly, 21 Dec): a tile's line says its short words where
 * its whole words do not fit the tile's one row. On the iPhone SE (375 x 667)
 * the Sky tile's "sunset 5:05p · look WSW" took two rows and left the arc
 * 10.5 px; "sunset 5:05p · WSW" keeps it one row and the arc its height.
 *
 * The rule is the tile's width against the words' width, never a device name:
 * the Tile measures both (the line's box, the whole line set in its own font)
 * and this says which words go on.
 */

/** A line's piece with its shorter form: `short` is said where the whole line does not fit one row. */
export interface FitPiece {
  text: string
  short?: string
}

/**
 * True where the whole line, `wordsPx` wide in the line's font, fits a box
 * `boxPx` wide on one row. Half a pixel is kept for sub-pixel layout. A box
 * not laid out (0 px, a test's page) keeps the whole words: nothing is
 * shortened on a guess.
 */
export function lineFitsRow(wordsPx: number, boxPx: number): boolean {
  if (!(boxPx > 0) || !Number.isFinite(wordsPx)) return true
  return wordsPx <= boxPx + 0.5
}

/** The pieces' words as said: each piece whole where the line fits, else its short form where it has one. */
export function fitWords(pieces: readonly FitPiece[], fits: boolean): string[] {
  return pieces.map((p) => (fits || p.short === undefined ? p.text : p.short))
}

/** True where any piece has a shorter form, so the line is worth measuring. */
export function hasShortForm(pieces: readonly FitPiece[]): boolean {
  return pieces.some((p) => p.short !== undefined)
}

/** The Sky tile's look piece: " · look WSW", and " · WSW" where the line does not fit. */
export function skyLookPiece(point: string): { text: string; short: string } {
  return { text: ` · look ${point}`, short: ` · ${point}` }
}
