/*
 * A PLAN AS A LINK, AND THE DATA NEVER REACHES A SERVER.
 *
 * The plan is packed after the `#`. A browser never sends the fragment in a
 * request, so opening the link fetches the app and nothing else: Vercel's logs
 * see `/`, never a venue. Packed as deflated JSON in base64url, the same Spot
 * the ScoutNGo file carries (src/lib/scoutFile.ts), so there is one format.
 *
 * WHAT IS LEFT OUT. The "I have LAANC here" switch is the sender's authorization,
 * not the plan's, and it never travels: the person opening the link holds
 * their own. The spot id is replaced, so a shared plan never overwrites one of
 * the receiver's own spots.
 */
import { reviveSpot, type Spot } from './spots.ts'

export const SHARE_PREFIX = '#plan='

/*
 * SIMPLE-8b 1.5, 3: THE LONGEST LINK OFFERED. A message app or a calendar's
 * notes can cut a very long address, and a cut link opens nothing. 4000
 * characters holds a plan with a full day's positions and marks (the size
 * test in planShare.test.ts); a bigger one travels as a file instead.
 */
export const SHARE_LINK_MAX = 4000
export const shareLinkFits = (link: string): boolean => link.length <= SHARE_LINK_MAX

const toBase64Url = (bytes: Uint8Array) => {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromBase64Url = (text: string) => {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4)
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i)
  return out
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

/** The plan without what must not travel. */
export function shareableSpot(spot: Spot): Spot {
  const { laanc: _laanc, laancCeilingFeet: _ceiling, ...venue } = spot.venue
  return { ...spot, venue }
}

/** The link: the app's own address, nothing in the query, the plan after the #. */
export async function shareLink(appUrl: string, spot: Spot): Promise<string> {
  const base = new URL(appUrl)
  base.search = ''
  base.hash = ''
  const json = new TextEncoder().encode(JSON.stringify(shareableSpot(spot)))
  const packed = await pipe(json, new CompressionStream('deflate-raw'))
  return `${base.toString()}${SHARE_PREFIX}${toBase64Url(packed)}`
}

/**
 * SIMPLE-8c, 0 (decided 11 Dec): the link a calendar file carries, one way for
 * both doors that make one: Saved › This plan's Add to calendar and the
 * planner's own "Add to calendar, with alarms" (which carried none before).
 * Null when there is no plan, the link is over SHARE_LINK_MAX, or it could not
 * be made: the file is then made without it.
 */
export async function calendarLink(appUrl: string, spot: Spot | null): Promise<string | null> {
  if (spot === null) return null
  const link = await shareLink(appUrl, spot).catch(() => null)
  return link !== null && shareLinkFits(link) ? link : null
}

/** The plan in a link's fragment, revived like any imported spot; null when there is none or it is unreadable. */
export async function readShareHash(hash: string): Promise<Spot | null> {
  if (!hash.startsWith(SHARE_PREFIX)) return null
  try {
    const json = await pipe(fromBase64Url(hash.slice(SHARE_PREFIX.length)), new DecompressionStream('deflate-raw'))
    const spot = reviveSpot(JSON.parse(new TextDecoder().decode(json)))
    if (spot === null) return null
    const { laanc: _laanc, laancCeilingFeet: _ceiling, ...venue } = spot.venue
    return { ...spot, venue, id: `shared-${Date.now().toString(36)}` }
  } catch {
    return null
  }
}

/**
 * SIMPLE-8d-0, 1: a plan link opening. The plan first, then the fragment
 * cleared (so a reload does not offer it again); a clear the browser refuses
 * (Safari's "more than 100 times per 10 seconds") never stops the plan.
 */
export async function openPlanLink(hash: string, clear: () => void): Promise<Spot | null> {
  const plan = await readShareHash(hash)
  try {
    clear()
  } catch {
    /* The address keeps its fragment; the plan opens all the same. */
  }
  return plan
}
