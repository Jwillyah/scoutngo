/*
 * A PLACE'S NAME WHERE OTHER PEOPLE SEE IT (SIMPLE-8d-1d, Section 5.4).
 *
 * A pin named by the reverse geocode can come back as a street address,
 * "412 Atlantic Ave, Virginia Beach" (src/lib/search.ts parseReverse: the
 * house number and the road when the point has no feature name). That is
 * where somebody lives. A share card, a day sheet picture and Our record never
 * carry a house number: the town (or, with no town, the street alone). The
 * home's header says "near Virginia Beach" and shows the street only on tap.
 * A beach, a pier or a park's own name passes as it is.
 */

/** A leading house number: "412 Atlantic Ave", "412-B 24th St", "#12 Ocean Rd". Not "1st St Jetty", not "17th Street Surf Shop". */
const HOUSE = /^\s*#?\d+(?:[-/]?[A-Za-z])?(?:-\d+)?\s+(?!(?:st|nd|rd|th)\b)(?=\S)/i

export const hasHouseNumber = (name: string): boolean => {
  const first = name.split(',')[0] ?? ''
  return HOUSE.test(first) && !/^\s*\d+(?:st|nd|rd|th)\b/i.test(first)
}

/** The street without its number: "412 Atlantic Ave" → "Atlantic Ave". */
const street = (name: string): string => (name.split(',')[0] ?? '').replace(HOUSE, '').trim()

/** The town of "412 Atlantic Ave, Virginia Beach": the last part after the street, or null. */
const townOf = (name: string): string | null => {
  const parts = name.split(',').map((p) => p.trim()).filter((p) => p !== '')
  return parts.length > 1 ? (parts[parts.length - 1] ?? null) : null
}

/** The name as a share card and Our record show it: never a house number. */
export function publicPlaceName(name: string): string {
  if (!hasHouseNumber(name)) return name
  return townOf(name) ?? street(name)
}

/** The home header: "near Virginia Beach" for an address; any other name as it is. `street` is what a tap shows (null: nothing more to show). */
export function headerPlace(name: string): { shown: string; street: string | null } {
  if (!hasHouseNumber(name)) return { shown: name, street: null }
  const town = townOf(name)
  return { shown: town === null ? street(name) : `near ${town}`, street: name.split(',')[0]?.trim() ?? null }
}
