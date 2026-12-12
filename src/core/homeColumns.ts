/*
 * ONE TILE TO A ROW AT THE LARGEST TEXT (SIMPLE-8c, decision 8, 11 Dec:
 * "Drone tile at the largest text: one tile per row, full width").
 *
 * At the root's 125% (20 px) the two-up tiles were too short for their
 * pictures: at 390 x 664 in a tab the Drone tile's picture was 9 px and its
 * time words were cut by 7 px; on the home-screen app Sky and Tide drew no
 * picture (scripts/audit-home-fit.mjs, 11 Dec). So there the tiles go one to
 * a row, full width, each one tall enough for its picture and its time words,
 * and the tiles scroll under the Weather tile.
 *
 * Measured in the text's own unit: the screen's width in rem. The audits'
 * largest text (the root at 125%) and Safari's text zoom (the screen fewer
 * CSS px wide at the same root) both make it smaller.
 *
 *   390 px at 125%: 19.5 rem   one to a row
 *   412 px at 125%: 20.6 rem   one to a row
 *   any phone at 150%          one to a row
 *   430 px at 125%: 21.5 rem   two to a row (a 932 px screen has the height)
 *   390 px at 115%: 21.2 rem   two to a row
 *   360-430 px at 100%         two to a row (the default text: unchanged)
 */

/** The widest screen, in rem, that takes one tile to a row. */
export const ONE_COLUMN_MAX_REM = 21

/** True when the home's tiles go one to a row: the screen's width over the root's font size, both CSS px. Unknown sizes keep the default two. */
export function homeOneColumn(screenWidthPx: number, rootFontPx: number): boolean {
  if (!Number.isFinite(screenWidthPx) || !Number.isFinite(rootFontPx) || screenWidthPx <= 0 || rootFontPx <= 0) return false
  return screenWidthPx / rootFontPx <= ONE_COLUMN_MAX_REM
}
