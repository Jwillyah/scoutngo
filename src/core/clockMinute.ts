/*
 * THE SAME MINUTE IS THE SAME CLOCK (SIMPLE-8d-2f 1, tap paint).
 *
 * The app's page clock (src/App.tsx briefNow) is read a minute at a time:
 * every line it feeds says minutes. Opening a page put the clock right with a
 * new Date, and a new Date is a new value even in the same minute, so every
 * memo keyed on it ran again: the home behind the Weather page recomputed its
 * surf week and its forecast in a 105-115 ms task right after the page's first
 * frame (Chromium trace, 4x CPU). The clock now keeps the Date it has while the
 * minute is the same, and takes the new one when the minute has turned.
 */
export const minuteOf = (d: Date): number => Math.floor(d.getTime() / 60_000)

/** `prev` while `next` is in the same minute (so nothing keyed on the clock runs again); `next` once the minute has turned. */
export function keepMinute(prev: Date, next: Date): Date {
  return minuteOf(prev) === minuteOf(next) ? prev : next
}
