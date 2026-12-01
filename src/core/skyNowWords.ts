/*
 * THE SKY PAGE'S NOW, IN WORDS (Batch SIMPLE-4, Section 4.3).
 *
 * AFTERGLOW NOW. 24 Nov at sunset the Now headline said "Nothing special
 * now" under a sky pink overhead. The headline had two sources only: "Color
 * now" while the call was a Go or a Maybe and inside its colour
 * (src/core/skyCall.ts colourNowWords), else the station's rare-light finds
 * (src/core/skyNow.ts nowHeadline). A call at Skip or No, or a call whose
 * window had ended while the afterglow went on, left nothing to name the one
 * thing on show. Now, in the afterglow's own light (the sun below the horizon
 * and above AFTERGLOW_SUN_DEG, civil twilight), with a deck there to catch it:
 *
 *   a deck over you    a station's broken or overcast deck under 20,000 ft,
 *                      or, with no fresh report, the models' mid or high
 *                      cover at AFTERGLOW_DECK_PCT or more
 *   lit                the call is a Go or a Maybe, a layer of the models'
 *                      sky fires (src/core/fireOutlook.ts: over you, and
 *                      the light reaches it), or their afterglow read fires
 *                      (src/core/afterglow.ts readAfterglow)
 *
 * the headline is "Afterglow now" and the line "pink overhead". Neither, no
 * words: a deck nobody says is lit is never called pink.
 *
 * CLEARS. At 5:16 the Moving row said "clears ~5:16". The hour the
 * models clear the deck (src/core/skyCall.ts modelsClearBy) is searched from
 * now, so a deck already clear by the models' cover comes back as now itself,
 * and the row said it as a time still to come. A clearing is said only while
 * it is ahead, by a minute or more on the clock the row prints.
 */

/** The afterglow's light: the sun below the horizon and above this, degrees (civil twilight). */
export const AFTERGLOW_SUN_DEG = -6
/** The models' mid or high cover over you that counts as a deck to catch it, per cent (src/core/afterglow.ts AFTERGLOW_FROM). */
export const AFTERGLOW_DECK_PCT = 15

export const AFTERGLOW_HEAD = 'Afterglow now'
export const AFTERGLOW_LINE = 'pink overhead'

export interface AfterglowNowIn {
  /** The sun's altitude now, degrees (apparent). */
  sunAltDeg: number
  /** A fresh station report's broken or overcast deck under 20,000 ft; null when there is no fresh report. */
  stationDeck: boolean | null
  /** The models' cover now, per cent; null where not said. */
  model: { mid: number | null; high: number | null } | null
  /** The sky call's word for the event now ('Go', 'Maybe', 'Skip', 'No' or null). */
  call: string | null
  /** Whether the models' afterglow read for the event fires; null when there is none. */
  afterglowFires: boolean | null
  /** Whether any layer of the models' sky for the event fires (lit over you); null when there is no verdict. */
  layerFires?: boolean | null
}

/** "Afterglow now · pink overhead" as its two parts, or null when the afterglow is not shown to be on. */
export function afterglowNow(i: AfterglowNowIn): { head: string; line: string } | null {
  if (!Number.isFinite(i.sunAltDeg) || i.sunAltDeg >= 0 || i.sunAltDeg < AFTERGLOW_SUN_DEG) return null
  const modelDeck = i.model !== null && [i.model.mid, i.model.high].some((c) => c !== null && c >= AFTERGLOW_DECK_PCT)
  const deck = i.stationDeck !== null ? i.stationDeck : modelDeck
  if (!deck) return null
  const lit = i.call === 'Go' || i.call === 'Maybe' || i.afterglowFires === true || i.layerFires === true
  return lit ? { head: AFTERGLOW_HEAD, line: AFTERGLOW_LINE } : null
}

/** "clears ~5:30" only for a clearing still ahead of `now` on the printed clock and before the event; else null. */
export function clearsWords(clearsAt: Date | null, event: Date | null, now: Date, clock: (d: Date) => string): string | null {
  if (clearsAt === null || event === null) return null
  if (clearsAt.getTime() >= event.getTime()) return null
  if (clearsAt.getTime() - now.getTime() < 60_000 || clock(clearsAt) === clock(now)) return null
  return `clears ~${clock(clearsAt)}`
}
