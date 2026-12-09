/*
 * INSTALLED OR IN A TAB (Batch SIMPLE-6, H5). The app's own pull to refresh
 * runs only in the installed app (from the home-screen icon). In a Safari or
 * Chrome tab the browser owns the pull: the app adds no gesture of its own and
 * relies on its refresh on open, on return and every 10 min
 * (src/lib/freshness.ts).
 *
 * iOS: navigator.standalone (Safari's own flag, true from the home screen).
 * Android and desktop: the display-mode media query of the manifest's
 * "standalone" (or a fullscreen launch).
 */
interface Where {
  navigator?: { standalone?: boolean }
  matchMedia?: (q: string) => { matches: boolean }
}

export function isInstalled(w: Where | null = typeof window === 'undefined' ? null : (window as unknown as Where)): boolean {
  if (w === null) return false
  if (w.navigator?.standalone === true) return true
  const m = w.matchMedia
  if (typeof m !== 'function') return false
  try {
    return m.call(w, '(display-mode: standalone)').matches || m.call(w, '(display-mode: fullscreen)').matches
  } catch {
    return false
  }
}

/*
 * THE INSTALLED IPHONE APP, AND ONLY IT (SIMPLE-8, 4.7): where the app's own
 * swipe back from the left edge runs (src/lib/edgeSwipeBack.ts). Safari's
 * navigator.standalone is true only there: a Safari tab has it false (Safari
 * swipes back itself), and Android has no such flag at all, installed or not
 * (its system Back gesture already works, docs/navigation.md B2). The
 * display-mode query is deliberately not read: on Android it is true when
 * installed, and a second back gesture there would double the system's.
 */
export function isIphoneInstalled(w: Where | null = typeof window === 'undefined' ? null : (window as unknown as Where)): boolean {
  return w !== null && w.navigator?.standalone === true
}
