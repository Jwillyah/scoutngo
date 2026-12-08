/*
 * "You changed something worth keeping", as an event (src/lib/backup.ts reads
 * it for the backup nudge). Its own file so the app's shell can listen and
 * fire it without the backup's zip code in the home's download (Batch
 * SIMPLE-8, H7); backup.ts re-exports both, so every writer is unchanged.
 */

/** Fired on window when you changed something worth keeping: a log entry, the truth loop, a saved spot, the kit ('kit'). */
export const YOURS_CHANGED = 'scoutngo:yours-changed'
export function yoursChanged(what = ''): void {
  try {
    window.dispatchEvent(new CustomEvent(YOURS_CHANGED, { detail: what }))
  } catch {
    /* No window (tests, the server): nothing to nudge. */
  }
}
