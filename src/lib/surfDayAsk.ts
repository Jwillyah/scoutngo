/*
 * THE DAY THE SURF PAGE OPENS ON (SIMPLE-8d-2, 3: tap a day on the home's
 * "This week" strip and the Surf page opens on that day). The home asks; the
 * Surf page takes it once as it opens. Held in memory only, for the one tap:
 * a page opened any other way opens on today.
 */
let asked: { date: string; at: number } | null = null
/** An ask older than this is not taken (the page did not open from that tap). */
export const SURF_DAY_ASK_MS = 30_000

/** The home's tap: open the Surf page on this yyyy-mm-dd. */
export function askSurfDay(date: string, at: number = Date.now()): void {
  asked = { date, at }
}

/** The page's open: the day asked for; null when none (today). Read only: the page clears it once it has opened (clearSurfDay), so a second render reads the same day. */
export function peekSurfDay(at: number = Date.now()): string | null {
  return asked === null || at - asked.at > SURF_DAY_ASK_MS ? null : asked.date
}

/** The page has opened on the day: the next open is today's again. */
export function clearSurfDay(): void {
  asked = null
}
