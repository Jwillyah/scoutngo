import { describe, expect, it } from 'vitest'
import { arrangeTiles, everythingTiles, homeToast, justWeather, movePickUp, showEverything, showForPicks, tilesForPicks, togglePick, toggleTile, wideTiles, type HomeTile, type Pick } from './homePicks.ts'

/*
 * Batch SIMPLE-6, H4.8: every combination of 1–3 picks → the right tiles in
 * the right order. The table below is H4.3's words, written out by hand (not
 * read from the code under test): what each pick brings, its own tile first.
 */
const BRINGS: Record<'surf' | 'shoot' | 'drone', HomeTile[]> = {
  surf: ['surf', 'tide', 'wind'],
  /* SIMPLE-8b 1.3: the Tide tile shows in Shoot mode too. */
  shoot: ['sky', 'tide'],
  drone: ['drone', 'wind'],
}
const PICKS = ['surf', 'shoot', 'drone'] as const

/** Every ordered pick of 1 to 3 of the three (3 + 6 + 6 = 15). */
function orderedPicks(): Pick[][] {
  const out: Pick[][] = []
  const go = (sofar: Pick[]) => {
    if (sofar.length > 0) out.push(sofar)
    if (sofar.length === 3) return
    for (const p of PICKS) if (!sofar.includes(p)) go([...sofar, p])
  }
  go([])
  return out
}

describe('what you do → the home (SIMPLE-6 H4)', () => {
  it('H4.3 as written: Drone + Weather → Drone + Wind; Shoot → Sky + Tide (SIMPLE-8b 1.3); Just weather → nothing but Weather', () => {
    expect(showForPicks(['drone']).tiles).toEqual(['drone', 'wind'])
    expect(showForPicks(['shoot']).tiles).toEqual(['sky', 'tide'])
    expect(showForPicks([]).tiles).toEqual([])
    expect(justWeather(showForPicks([]))).toBe(true)
    expect(justWeather(showForPicks(['shoot']))).toBe(false)
  })

  it('every combination of 1–3 picks: the first picked leads, the rest follow in the order picked, each tile once', () => {
    const all = orderedPicks()
    expect(all.length).toBe(15)
    for (const picks of all) {
      const want: HomeTile[] = []
      for (const p of picks) for (const t of BRINGS[p as keyof typeof BRINGS]) if (!want.includes(t)) want.push(t)
      const got = showForPicks(picks)
      expect(got.tiles, picks.join('+')).toEqual(want)
      expect(got.picks).toEqual(picks)
      /* The lead's own tile is first. */
      expect(got.tiles[0]).toBe(BRINGS[picks[0] as keyof typeof BRINGS][0])
      /* Never a tile nobody picked. */
      for (const t of got.tiles) expect(picks.some((p) => BRINGS[p as keyof typeof BRINGS].includes(t))).toBe(true)
      /* The grid: three rows at most, Surf a row of its own, never a tile left half-empty beside a gap. */
      const wide = wideTiles(got.tiles)
      const rows = got.tiles.filter((t) => wide.includes(t)).length + got.tiles.filter((t) => !wide.includes(t)).length / 2
      expect(Number.isInteger(rows)).toBe(true)
      expect(rows).toBeLessThanOrEqual(3)
      if (got.tiles.includes('surf')) expect(wide).toContain('surf')
    }
  })

  it('a pick tapped twice counts once', () => {
    expect(showForPicks(['drone', 'drone']).picks).toEqual(['drone'])
  })

  it('Show me everything: the five, in the one home order, with nothing picked', () => {
    expect(showEverything()).toEqual({ picks: [], tiles: ['sky', 'drone', 'wind', 'tide', 'surf'] })
    expect(everythingTiles(true)).toContain('fish')
    expect(wideTiles(showEverything().tiles)).toEqual(['surf'])
  })

  it('the toast says what the home shows (H4.5)', () => {
    expect(homeToast(showForPicks(['drone']))).toBe('Home: Weather · Drone · change in Settings')
    expect(homeToast(showForPicks(['shoot', 'surf']))).toBe('Home: Weather · Shoot · Surf · change in Settings')
    expect(homeToast(showForPicks([]))).toBe('Home: Weather · change in Settings')
    expect(homeToast(showEverything())).toBe('Home: everything · change in Settings')
  })
})

describe('Settings › What I do and Show on home (H4.6, H1.3): one list', () => {
  it('a pick turned on goes last and brings its tiles; turned off, only the tiles it alone brought go', () => {
    let s = showForPicks(['drone'])
    s = togglePick(s, 'surf', true)
    expect(s.picks).toEqual(['drone', 'surf'])
    expect(s.tiles).toEqual(['drone', 'wind', 'surf', 'tide'])
    s = togglePick(s, 'drone', false)
    /* Wind stays: Surf brings it too. */
    expect(s).toEqual({ picks: ['surf'], tiles: ['surf', 'tide', 'wind'] })
    s = togglePick(s, 'surf', false)
    expect(s).toEqual({ picks: [], tiles: [] })
    expect(justWeather(s)).toBe(true)
  })

  it('moving a pick up reorders the home; the tiles turned on by hand keep their place after', () => {
    /* SIMPLE-8b 1.3: Shoot brings Tide now, so the tile turned on by hand is Surf. */
    let s = showForPicks(['shoot', 'drone'])
    s = toggleTile(s, 'surf', true)
    expect(s.tiles).toEqual(['sky', 'tide', 'drone', 'wind', 'surf'])
    s = movePickUp(s, 'drone')
    expect(s.picks).toEqual(['drone', 'shoot'])
    expect(s.tiles).toEqual(['drone', 'wind', 'sky', 'tide', 'surf'])
    /* The first can't go higher. */
    expect(movePickUp(s, 'drone')).toBe(s)
  })

  it('a tile turned off stays off when another pick moves', () => {
    let s = showForPicks(['surf', 'shoot'])
    s = toggleTile(s, 'tide', false)
    s = movePickUp(s, 'shoot')
    expect(s.tiles).toEqual(['sky', 'surf', 'wind'])
  })

  it('arrange: a tile no pick brings goes after the picked ones, in the home order', () => {
    expect(arrangeTiles(['surf', 'sky', 'drone'], [])).toEqual(['sky', 'drone', 'surf'])
    expect(tilesForPicks([])).toEqual([])
  })
})
