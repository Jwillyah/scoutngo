/*
 * WHAT YOU DO OUTSIDE, PICK ALL THAT APPLY (Batch SIMPLE-6, H4 and H1.3).
 * Pure: which tiles the home shows, in which order, from what was picked.
 * The phone's store is src/lib/homeShow.ts; this file only computes.
 *
 * - The picks are Surf, Shoot, Drone (Fish behind HOME_FISH_TILE), in the
 *   order they were tapped: the first leads the home, the rest follow.
 * - Weather is always on and always first (the wide tile, or, with nothing
 *   else on, the whole home: H1.1 "Just weather").
 * - Each pick brings its tiles (H4.3: Drone + Weather → Weather + Drone +
 *   Wind; Shoot → Weather + Sky + Tide, SIMPLE-8b 1.3). "Show on home" (H1.3) is the same list:
 *   one on/off per tile on top of what the picks brought.
 * - "Show me everything": every tile, in the one home order.
 */
import type { TileKind } from './homeTiles.ts'
import { HOME_ORDER } from './homeTiles.ts'

export type Pick = 'surf' | 'shoot' | 'drone' | 'fish'
/** The subjects "Show on home" can turn on and off (Weather is always on). */
export type HomeTile = Extract<TileKind, 'sky' | 'drone' | 'wind' | 'tide' | 'surf' | 'fish'>

/** What each pick brings to the home, its own tile first. */
export const PICK_TILES: Record<Pick, readonly HomeTile[]> = {
  surf: ['surf', 'tide', 'wind'],
  /* SIMPLE-8b 1.3: the Tide tile shows in Shoot mode too (reflections, the beach at low water). */
  shoot: ['sky', 'tide'],
  drone: ['drone', 'wind'],
  fish: ['fish', 'tide', 'wind'],
}

/** The tiles in the one home order (Batch SIMPLE-5, Section 2): "Show me everything". */
export function everythingTiles(fishOn = false): HomeTile[] {
  return fishOn ? [...(HOME_ORDER as readonly HomeTile[]), 'fish'] : [...(HOME_ORDER as readonly HomeTile[])]
}

/** The tiles a set of picks brings, the first pick's first, each tile once. Nothing picked: none ("Just weather"). */
export function tilesForPicks(picks: readonly Pick[]): HomeTile[] {
  const out: HomeTile[] = []
  for (const p of picks) for (const t of PICK_TILES[p]) if (!out.includes(t)) out.push(t)
  return out
}

/**
 * The tiles in order: by the first pick that brings each one; a tile no pick
 * brings (turned on in "Show on home") after them, in the home order.
 */
export function arrangeTiles(tiles: readonly HomeTile[], picks: readonly Pick[]): HomeTile[] {
  const brought = tilesForPicks(picks)
  const rank = (t: HomeTile) => {
    const i = brought.indexOf(t)
    if (i >= 0) return i
    const h = (HOME_ORDER as readonly string[]).indexOf(t)
    return 100 + (h < 0 ? 50 : h)
  }
  return [...new Set(tiles)].sort((a, b) => rank(a) - rank(b))
}

export interface HomeShow {
  /** In the order tapped; the first leads. Empty: "Just weather", or "Show me everything" when tiles are all on. */
  picks: Pick[]
  /** The tiles under Weather, in the order drawn. Empty: the home is the Weather page (H1.1). */
  tiles: HomeTile[]
}

/** The picker's Done (H4.1–4.3): the picks, and exactly the tiles they bring. */
export function showForPicks(picks: readonly Pick[]): HomeShow {
  const p = [...new Set(picks)]
  return { picks: p, tiles: tilesForPicks(p) }
}

/** "Show me everything" (H4.4). */
export function showEverything(fishOn = false): HomeShow {
  return { picks: [], tiles: everythingTiles(fishOn) }
}

/**
 * Settings › What I do, a pick turned on or off (H4.6). On: it goes last
 * among the picks and brings its tiles. Off: the tiles only it brought go;
 * a tile another pick still brings, or one turned on by hand that it did not
 * bring, stays.
 */
export function togglePick(s: HomeShow, p: Pick, on: boolean): HomeShow {
  if (on) {
    if (s.picks.includes(p)) return s
    const picks = [...s.picks, p]
    return { picks, tiles: arrangeTiles([...s.tiles, ...PICK_TILES[p]], picks) }
  }
  if (!s.picks.includes(p)) return s
  const picks = s.picks.filter((x) => x !== p)
  const kept = tilesForPicks(picks)
  const tiles = s.tiles.filter((t) => !PICK_TILES[p].includes(t) || kept.includes(t))
  return { picks, tiles: arrangeTiles(tiles, picks) }
}

/** Settings › What I do, a pick moved up one (reorderable, H4.6): the home's order follows. */
export function movePickUp(s: HomeShow, p: Pick): HomeShow {
  const i = s.picks.indexOf(p)
  if (i <= 0) return s
  const picks = [...s.picks]
  ;[picks[i - 1], picks[i]] = [picks[i], picks[i - 1]]
  return { picks, tiles: arrangeTiles(s.tiles, picks) }
}

/** Settings › Show on home, one tile on or off (H1.3). */
export function toggleTile(s: HomeShow, t: HomeTile, on: boolean): HomeShow {
  const tiles = on ? (s.tiles.includes(t) ? s.tiles : [...s.tiles, t]) : s.tiles.filter((x) => x !== t)
  return { picks: s.picks, tiles: arrangeTiles(tiles, s.picks) }
}

/**
 * A tap on the picker's rows (H4.1, H4.2): a pick toggles and, turned on,
 * goes last; "Just weather" ('weather') is picking nothing else, so it turns
 * the others off, and any other turns it off.
 */
export type PickerRow = Pick | 'weather'
export function pickerTap(on: readonly PickerRow[], r: PickerRow): PickerRow[] {
  if (on.includes(r)) return on.filter((x) => x !== r)
  if (r === 'weather') return ['weather']
  return [...on.filter((x) => x !== 'weather'), r]
}

/** The home is the Weather page: nothing on but Weather (H1.1). */
export const justWeather = (s: HomeShow): boolean => s.tiles.length === 0

/**
 * The tiles as the grid draws them (H4.3): two to a row in order, Surf
 * always a row of its own (its chart is a wide one, Batch SIMPLE-5, Section
 * 2), and a tile left alone at the end of the others as wide as a row.
 * Returns the tiles that span the row.
 */
export function wideTiles(order: readonly TileKind[]): TileKind[] {
  const narrow = order.filter((k) => k !== 'surf')
  const wide: TileKind[] = order.filter((k) => k === 'surf')
  if (narrow.length % 2 === 1) wide.push(narrow[narrow.length - 1])
  return wide
}

/** The toast's words on the home after the picker (H4.5): "Home: Weather · Drone · change in Settings". */
export const PICK_NAMES: Record<Pick, string> = { surf: 'Surf', shoot: 'Shoot', drone: 'Drone', fish: 'Fish' }
export function homeToast(s: HomeShow, fishOn = false): string {
  if (s.picks.length === 0 && s.tiles.length > 0 && everythingTiles(fishOn).every((t) => s.tiles.includes(t))) return 'Home: everything · change in Settings'
  return `Home: ${['Weather', ...s.picks.map((p) => PICK_NAMES[p])].join(' · ')} · change in Settings`
}
