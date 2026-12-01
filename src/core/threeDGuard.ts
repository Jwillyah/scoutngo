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

