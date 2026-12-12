/*
 * ONE NAME A SPOT (SIMPLE-8b, 1.12; 10 Dec 8:47 AM fresh install). Find a
 * spot listed two spots called "Virginia Beach", one at Croatan and one at
 * the North End. They were the cams "Virginia Beach, Croatan" and "Virginia
 * Beach, North End", each cut to the words before its comma, and each kept
 * as a spot of its own because it sits more than 500 m from our surf spot of
 * that name (Croatan's cam 0.55 km from the spot Croatan, the North End's
 * 2 km). "Wrightsville Beach", "Kill Devil Hills", "Surf City Pier" and
 * others came out more than once the same way.
 *
 * Now a cam is our spot when it is within 500 m of it, as before, or when the
 * words after its comma (its whole name, with no comma) name it or one of its
 * other names within 5 km ("Sandbridge Beach", 1.3 km from Sandbridge).
 * The rest keep the words before the comma while no other spot has them;
 * when two would, each is called by the words after its comma ("Johnnie
 * Mercer's Pier"), or by the whole cam name when those say only a side
 * ("Surf City Pier, North") or are taken too ("Carolina Beach, North End").
 * The ids stay the cams' own: nothing kept on a phone moves.
 *
 * SIMPLE-8b (decided 10 Dec): a spot is renamed only where its name collides,
 * and the new name must be the cam's own place. A name from the words after
 * the comma is the operator's label for that very cam ("Oahu, Pipeline" at
 * 21.665, -158.053 is Pipeline), so it is taken only while no other place the
 * app knows more than 5 km away (our spots and their other names, every other
 * cam's town, part and whole name) is called it: "Oahu, Sunset Beach" is
 * never "Sunset Beach" with the North Carolina town's cam in the list. Failing
 * that, the whole cam name ("Oahu, Sunset Beach"), which names the cam's own place.
 *
 * SIMPLE-8c, 0 (decided 11 Dec): a name taken from the words after the comma
 * that reads as a bare street ("17th St", "C Street", "Sapphire St") or a
 * condo ("Sea Gull Condos") says nothing about where it is on its own, so it
 * keeps its town in front: "Del Mar · 17th St", "Port Aransas · Sea Gull
 * Condos". A part that names a place of its own ("Johnnie Mercer's Pier",
 * "Pipeline", "Main Street Pier") stays as it was.
 *
 * SIMPLE-8c decisions (11 Dec evening, 3): "Town first everywhere, hotels
 * included": a hotel, motel or resort keeps its town too ("Dewey Beach ·
 * Atlantic View Hotel", "Coronado · Hotel del Coronado").
 */
import { distanceMeters } from './geo.ts'
import { spotKind, type KnownSpot } from './knownSpots.ts'
import { words } from './spotSearch.ts'
import type { SurfSpot } from '../data/surfSpots.ts'

/** Words after a comma that say only which side or part: not a name on their own. */
const ONLY_A_SIDE = /^(north|south|east|west|northside|southside|central|the t|oceanside|overview|boardwalk)$/i

/** SIMPLE-8c, 0: words after a comma that read as a bare street (ending in St, Street, Ave, Rd, Blvd, Dr, Way…; not Lane: "Steamer Lane" is a break) or a condo: not a place without their town. */
const BARE_STREET = /\b(st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|way|ct|court|pl|place|ter|terrace)\.?$/i
const CONDO = /\bcondo(s|minium|miniums)?\b/i
/** SIMPLE-8c decisions, 3: hotels included. */
const HOTEL = /\b(hotel|motel|resort)s?\b/i
export const readsBare = (part: string): boolean => BARE_STREET.test(part.trim()) || CONDO.test(part) || HOTEL.test(part)
/** The name a bare street, condo or hotel is called by: its town, a middle dot, the part ("Del Mar · 17th St"). */
export const withTown = (head: string, part: string): string => `${head} · ${part}`

/* Read at start-up over a few hundred cams: each name's words worked out once (uncached, the pairs cost about a second on a loaded machine). */
const keys = new Map<string, string>()
const key = (s: string) => {
  let k = keys.get(s)
  if (k === undefined) {
    k = words(s).join(' ')
    keys.set(s, k)
  }
  return k
}
const same = (a: string, b: string) => key(a) === key(b)
const split = (name: string) => {
  const [head, ...rest] = name.split(',')
  return { head: head.trim(), part: rest.join(',').trim() }
}

/** The cams as spots for the picker, after `spots` (ours), one name a place. */
export function camSpots(cams: readonly KnownSpot[], spots: readonly SurfSpot[]): SurfSpot[] {
  const ours = (k: KnownSpot) => {
    const { head, part } = split(k.name)
    const said = part !== '' ? part : head
    return spots.some((s) => {
      const m = distanceMeters(s.at, k.at)
      return m <= 500 || (m <= 5000 && [s.name, ...s.aliases].some((n) => same(n, said)))
    })
  }
  /* Two operators' cams of one name within 5 km ("Myrtle Beach", "Dewey Beach") are one place: the first stands. */
  const isOurs = cams.map(ours)
  const kept = cams.filter((k, i) => !isOurs[i] && !cams.some((o, j) => j < i && !isOurs[j] && same(o.name, k.name) && distanceMeters(o.at, k.at) <= 5000))
  /* Another place the app knows, more than 5 km from this cam, goes by `name`: the name would point somewhere else. */
  const elsewhere = (name: string, k: KnownSpot) =>
    spots.some((s) => distanceMeters(s.at, k.at) > 5000 && [s.name, ...s.aliases].some((n) => same(n, name))) ||
    cams.some((o) => o !== k && distanceMeters(o.at, k.at) > 5000 && [o.name, split(o.name).head, split(o.name).part].some((n) => n !== '' && same(n, name)))
  const taken = (name: string, but: KnownSpot | null) => spots.some((s) => same(s.name, name)) || kept.some((k) => k !== but && same(split(k.name).head, name))
  const named = kept.map((k) => {
    const { head, part } = split(k.name)
    /* The plain cam ("Kure Beach") keeps the town's name while no spot of ours has it; the others say which part. */
    const name = !taken(head, k) || (part === '' && !spots.some((s) => same(s.name, head))) ? head : part !== '' && !ONLY_A_SIDE.test(part) && !taken(part, k) && !elsewhere(part, k) ? part : k.name
    return { k, name, head, part, bare: false }
  })
  /* Whatever still says another's name is called by the whole cam name. */
  for (const n of named) if (named.some((o) => o !== n && same(o.name, n.name)) || spots.some((s) => same(s.name, n.name))) n.name = n.k.name
  /* SIMPLE-8c, 0: a bare street or condo keeps its town ("Del Mar · 17th St"); the town line stays the town. */
  for (const n of named) if (n.part !== '' && n.name === n.part && n.head !== '' && readsBare(n.part)) n.bare = true
  /* One name in two states ("Ocean City, Boardwalk" in Maryland and in New Jersey): the state said. */
  for (const n of named) if (named.some((o) => o !== n && same(o.name, n.name)) && n.k.state !== undefined && n.k.state !== '') n.name = `${n.name} (${n.k.state})`
  return named.map(({ k, name, head, part, bare }) => ({
    id: k.id,
    name: bare ? withTown(head, part) : name,
    aliases: [k.name],
    /* The town line: the words before the comma when the name is the part; as before (the part) otherwise. */
    town: name === part ? head : part,
    state: k.state ?? '',
    at: k.at,
    facing: k.facing ?? 90,
    kind: spotKind(k.name) === 'pier' ? ('pier' as const) : ('surf' as const),
  }))
}
