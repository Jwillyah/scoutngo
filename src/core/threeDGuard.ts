/*
 * 3D AND FLY NEVER TAKE THE APP DOWN (Batch SIMPLE-4, Section 0; field 29 Nov
 * 5:27 PM on Jwilly's iPhone: "Fly didn't load · phone reloaded… out of
 * memory", then "Loading the 3D view…" stuck, then Safari's "A problem
 * repeatedly occurred on scoutngo.vercel.app").
 *
 * Fail once, stay failed. A lost graphics context, a context the phone would
 * not give, the app's own count over the iPhone's budget, or the page
 * reloaded while 3D or Fly was open: each is kept on this phone, and nothing
 * opens 3D or Fly again by itself, not a rebuild timer, not a reload. A tap
 * on "Try again" is the only way back, and it is the user's.
 *
 * Before, a lost context was rebuilt twice on its own (e45f4a4), and after an
 * out-of-memory reload the next tap opened the same view at the same size;
 * a second crash within minutes is what makes Safari say "repeatedly".
 */
import { isIOSDevice } from './groundAtlas.ts'

export const FAILED_3D_KEY = 'scoutngo.3dFailed.v1'

/** The card's words, from the batch: one title, one way back. */
export const MEMORY_TITLE = '3D needs more memory than this phone allows'
export const BACK_TO_2D = 'Back to 2D'
export const TRY_AGAIN = 'Try again'

export type Failed3DWhy = 'context-lost' | 'refused' | 'over-budget' | 'reloaded'
export type Failed3DWhere = '3D' | 'Fly'

export interface Failed3D {
  /** ISO time. */
  at: string
  where: Failed3DWhere
  why: Failed3DWhy
}

const WHYS: readonly Failed3DWhy[] = ['context-lost', 'refused', 'over-budget', 'reloaded']

/** What this phone kept, or null: nothing kept, storage blocked, or something unreadable (which opens nothing by itself either way). */
export function parseFailed3D(stored: string | null): Failed3D | null {
  if (stored === null) return null
  try {
    const v = JSON.parse(stored) as Partial<Failed3D>
    if (typeof v !== 'object' || v === null) return null
    if (v.where !== '3D' && v.where !== 'Fly') return null
    if (typeof v.why !== 'string' || !WHYS.includes(v.why as Failed3DWhy)) return null
    if (typeof v.at !== 'string' || Number.isNaN(Date.parse(v.at))) return null
    return { at: v.at, where: v.where, why: v.why as Failed3DWhy }
  } catch {
    return null
  }
}

export const serializeFailed3D = (f: Failed3D): string => JSON.stringify(f)

/** May 3D or Fly open now? Not after a failure, unless the user tapped Try again. */
export const mayOpen3D = (failed: Failed3D | null, userRetry: boolean): boolean => failed === null || userRetry

/** What happened, in plain words, for under the title. */
export function failedWords(f: Pick<Failed3D, 'where' | 'why'>): string {
  switch (f.why) {
    case 'context-lost':
      return `The phone took back the graphics memory while ${f.where} was open.`
    case 'refused':
      return `The phone did not give ${f.where} the graphics it needs.`
    case 'over-budget':
      return `${f.where} went over the memory this app allows itself on an iPhone.`
    case 'reloaded':
      return `The phone reloaded the app while ${f.where} was open.`
  }
}


/*
 * TEST FLIGHT IS DECIDED BEFORE IT IS TRIED (SIMPLE-8, 1.6; 8 Dec 5:48 PM at
 * New Smyrna Beach on Jwilly's iPhone: "Fly didn't load · Not open in 3 s").
 * Fly was started on every phone and judged by a 3 s timer; on an iPhone it
 * did not open in time (29 Nov it took the app down for memory). Now the
 * guard decides first, from the platform:
 *
 *   iphone   not started: FLY_MEMORY_TITLE and Back to 2D, nothing built,
 *            nothing timed out, the decision written to Settings › Debug ›
 *            Last errors. A phone can opt back in (FLY_ON_IPHONE_KEY "on":
 *            Settings › Labs › Test flight on iPhone, off by default, SIMPLE-8
 *            9 Dec), which the gate's browsers do so the fly screen is still
 *            checked as an iPhone (scripts/gate/playwright.mjs).
 *   android  started, given FLY_LOAD_ANDROID_MS (8 s, was 3) before "Fly
 *            didn't load".
 *   other    started, FLY_LOAD_DEFAULT_MS as before.
 */
export const FLY_MEMORY_TITLE = 'Test flight needs more memory than this phone allows'
export const FLY_ON_IPHONE_KEY = 'scoutngo.flyOnIphone.v1'
export const FLY_LOAD_DEFAULT_MS = 3000
export const FLY_LOAD_ANDROID_MS = 8000

export type FlyPlatform = 'iphone' | 'android' | 'other'

/** Which rule a phone gets, from what its browser says it is (an iPad that says it is a Mac counts as an iPhone: src/core/groundAtlas.ts isIOSDevice). */
export function flyPlatform(userAgent: string, maxTouchPoints: number): FlyPlatform {
  if (isIOSDevice(userAgent, maxTouchPoints)) return 'iphone'
  return /Android/i.test(userAgent) ? 'android' : 'other'
}

/** The Fly timer for this platform: how long it has to open before "Fly didn't load". */
export const flyLoadMs = (platform: FlyPlatform): number => (platform === 'android' ? FLY_LOAD_ANDROID_MS : FLY_LOAD_DEFAULT_MS)

export type FlyStart = { go: true; waitMs: number } | { go: false; title: string; words: string; log: string }

/** Start Test flight, and how long to give it; or do not, and what to say and log. */
export function flyStart(platform: FlyPlatform, optedIn: boolean): FlyStart {
  if (platform === 'iphone' && !optedIn) {
    return {
      go: false,
      title: FLY_MEMORY_TITLE,
      words: 'Not started, so the app stays up. The 2D map, the sun and the shadows still work.',
      log: 'Test flight not started on this iPhone: decided before trying (needs more memory than this phone allows); nothing built, no timer',
    }
  }
  return { go: true, waitMs: flyLoadMs(platform) }
}
