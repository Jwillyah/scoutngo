/*
 * THE RECORD SAYS NOTHING ABOUT A PERSON (LEDGER-0, Addendum A). A text scan
 * run by tests/recordPrivacy.test.ts over everything in public/record/ and
 * every commit message that touched it: no word from the owner's denylist
 * (docs/private/denylist.txt, gitignored; the scan skips it when the file is
 * missing), no email, no coordinate finer than 2 decimals, no field that says
 * when a grade was made. Pure.
 */

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
/** The only addresses allowed (Jwilly, 23 Dec): GitHub's noreply addresses (the record bot), and the commits' Co-Authored-By sender. Any other email fails. */
const EMAIL_OK = /@users\.noreply\.github\.com$|^noreply@anthropic\.com$/i
/** A number with a 2- or 3-digit whole part and 3 or more decimals: a latitude or longitude to the metre, or finer. */
const FINE_COORD = /(?<![\d.])-?\d{2,3}\.\d{3,}/g
/** A key that holds when someone graded: gradedAt, graded_on, gradeTime, timeGraded, ratedAt and the like. */
const GRADING_TIME = /"(?:graded|rated)(?:_?(?:at|on|time|when))?"\s*:|"(?:grade|rating)_?(?:at|time|when|clock)"\s*:|"(?:time|when|clock)_?(?:graded|rated)"\s*:/gi

export interface Finding {
  what: 'denylist' | 'email' | 'coordinate' | 'grading time'
  text: string
}

/** The denylist's words: one per line, blank lines and lines starting with # ignored. */
export function parseDenylist(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'))
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function scanText(text: string, denylist: readonly string[] = []): Finding[] {
  const out: Finding[] = []
  for (const w of denylist) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(w)}(?![\\p{L}\\p{N}])`, 'iu')
    const m = re.exec(text)
    if (m !== null) out.push({ what: 'denylist', text: `a denylist word at ${m.index}` })
  }
  for (const m of text.matchAll(EMAIL)) if (!EMAIL_OK.test(m[0])) out.push({ what: 'email', text: m[0] })
  for (const m of text.matchAll(FINE_COORD)) out.push({ what: 'coordinate', text: m[0] })
  for (const m of text.matchAll(GRADING_TIME)) out.push({ what: 'grading time', text: m[0] })
  return out
}
