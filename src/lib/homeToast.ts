/*
 * THE HOME'S ONE LINE AFTER THE PICKER ("Home: Weather · change in Settings",
 * Batch SIMPLE-6 H4.5). SIMPLE-8, 3.1 (8 Dec 10:12 PM: it stayed up and
 * pushed the Weather-first home down): it goes after HOME_TOAST_MS, it is
 * shown once only for the same words (kept on this phone, nothing else), and
 * it floats over the foot of the home, never over the spot ⌄ and never
 * pushing anything down (src/styles/home-tiles.css .homep__toast--float).
 */
export const HOME_TOAST_MS = 3000
export const HOME_TOAST_KEY = 'scoutngo.homeToastSeen.v1'

function read(): string | null {
  try {
    return localStorage.getItem(HOME_TOAST_KEY)
  } catch {
    return null
  }
}

/** The words to show, or null when these very words were shown before. Showing them marks them seen. */
export function homeToastOnce(words: string | null): string | null {
  if (words === null || read() === words) return null
  try {
    localStorage.setItem(HOME_TOAST_KEY, words)
  } catch {
    /* no storage: this session's only */
  }
  return words
}
