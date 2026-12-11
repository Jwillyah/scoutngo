/*
 * THE NAMES PEOPLE CALL THE COAST (SIMPLE-8c, 7; 10 Dec: "LBI new jersey"
 * found nothing, "Long Beach" found Long Beach Island third). A surfer types
 * "LBI", "OBX", "VB", "Hatteras"; no gazetteer knows "LBI" as a place. So a
 * short list of nicknames lives on the phone and is matched BEFORE any
 * network call:
 *
 *   match    the name's words as src/core/placeQuery.ts reads them (a state,
 *            zip, town or category word at the end left out: "LBI new
 *            jersey" is "lbi", "obx beach" is "obx"), against each nickname's
 *            words exactly
 *   answer   a row of its own, first in the list, at the place's own fixed
 *            point (a public place, never the venue), and nothing asked of
 *            the gazetteers: asked "long beach island" they read "beach" as
 *            a category and answer Long Island, NY (src/core/placeQuery.ts)
 *
 * Curated spots carry their own aliases (src/data/surfSpots.ts: Cape Point is
 * "The Point"); this list is for the coast's names that are no one spot.
 * Grows by hand as the curated spots grow.
 */
import type { LatLon } from './geo.ts'
import { parsePlaceQuery } from './placeQuery.ts'

export interface Nickname {
  /** Lower-case words people type for it, each matched whole. */
  words: readonly string[]
  name: string
  /** "NJ", "Buxton, NC". */
  where: string
  /** The small word on the row ("Island", "Coast", "City"). */
  type: string
  /** A point on the place itself, on the ocean side where it is a coast. */
  at: LatLon
}

export const NICKNAMES: readonly Nickname[] = [
  /* Surf City, mid-island. */
  { words: ['lbi', 'long beach island'], name: 'Long Beach Island', where: 'NJ', type: 'Island', at: { lat: 39.6617, lon: -74.1661 } },
  /* Nags Head (src/core/placeQuery.ts TOWNS), the middle of the northern banks. */
  { words: ['obx', 'outer banks', 'the outer banks'], name: 'Outer Banks', where: 'NC', type: 'Coast', at: { lat: 35.96, lon: -75.62 } },
  /* The oceanfront (TOWNS' Virginia Beach). */
  { words: ['vb', 'va beach'], name: 'Virginia Beach', where: 'VA', type: 'City', at: { lat: 36.85, lon: -75.98 } },
  /* Buxton, by the lighthouse. */
  { words: ['hatteras', 'cape hatteras', 'hatteras island'], name: 'Cape Hatteras', where: 'Buxton, NC', type: 'Island', at: { lat: 35.2505, lon: -75.5288 } },
]

const tidy = (s: string): string => s.toLowerCase().replace(/['’`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** The nickname the typed words are, or null: the name's words (state, town, zip and category left out) or the whole of what was typed. */
export function nicknameOf(raw: string): Nickname | null {
  const whole = tidy(raw)
  if (whole === '') return null
  const pq = parsePlaceQuery(raw)
  /* The name's words, and the same with its category word kept ("long beach island nj" is "long beach island", not "long island"). */
  const said = [whole, tidy(pq.nameWords.join(' ')), tidy(pq.allWords.join(' '))]
  return NICKNAMES.find((n) => said.some((w) => n.words.includes(w))) ?? null
}
