import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TileHome } from './TileHome.tsx'
import { PicksPicker } from './ActivityPicker.tsx'
import { WeatherPage } from './WeatherPage.tsx'
import { HOME_SHOW_KEY, LEGACY_ACTIVITIES_KEY, PERSONA_KEY, pickerDue, readHomeShow, readPersona, subscribePersona, writeHomeShow } from '../lib/persona.ts'
import { readActivities } from '../lib/activities.ts'
import { pickerTap, showEverything, showForPicks, togglePick, toggleTile, type HomeShow, type Pick, type PickerRow } from '../core/homePicks.ts'

/*
 * Batch SIMPLE-6, H1.5 and H4.8, as the screens draw them (static markup: no
 * forecast has answered, nothing is fetched).
 */
const NOW = new Date('2026-11-19T19:30:00Z')
const UNITS = { wind: 'kt', distance: 'ft', clock: 12, temperature: 'F' } as const
const home = (show: HomeShow | null) =>
  renderToStaticMarkup(
    <TileHome venue={{ lat: 36.92, lon: -76.1 }} placeName="Chic's Beach" timeZone="America/New_York" units={UNITS} drone={null} now={NOW} persona={readPersona()} show={show} onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />,
  )
const tiles = (h: string) => [...h.matchAll(/data-tile="([a-z]+)"/g)].map((m) => m[1])

describe('pick all that apply: the store and the home (H4, H1.3)', () => {
  let store: Record<string, string> = {}
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
  })

  it('a fresh phone: the picker is due, and the home shows every tile until it is answered', () => {
    expect(readHomeShow()).toBeNull()
    expect(pickerDue()).toBe(true)
    expect(tiles(home(null))).toEqual(['weather', 'sky', 'drone', 'wind', 'tide', 'surf'])
  })

  it('a fresh phone → Just weather → the home is only the weather scroll: no Sky, Drone, Wind, Tide or Surf tile; ☰ still there', () => {
    writeHomeShow(showForPicks([]))
    const h = home(readHomeShow())
    expect(h).toContain('data-home-weather')
    expect(tiles(h)).toEqual([])
    expect(h).not.toContain('class="htiles')
    expect(h).toContain('aria-label="Menu"')
    expect(h).toContain('aria-label="Open the map"')
    expect(readPersona()).toBe('weather')
    expect(readActivities()).toEqual(['weather'])
  })

  it('every combination of 1–3 picks, through the store: Weather then the picked tiles, in the order picked', () => {
    /* SIMPLE-8b 1.3: Shoot brings Sky and Tide. */
    const want: Record<string, string[]> = {
      /* POLISH-3 1: Surf alone leaves the grid's third row empty: the Buoy and Cams tiles fill it. */
      surf: ['surf', 'tide', 'wind', 'buoy', 'cams'],
      shoot: ['sky', 'tide'],
      drone: ['drone', 'wind'],
      'surf shoot': ['surf', 'tide', 'wind', 'sky'],
      'surf drone': ['surf', 'tide', 'wind', 'drone'],
      'shoot surf': ['sky', 'tide', 'surf', 'wind'],
      'shoot drone': ['sky', 'tide', 'drone', 'wind'],
      'drone surf': ['drone', 'wind', 'surf', 'tide'],
      'drone shoot': ['drone', 'wind', 'sky', 'tide'],
      'surf shoot drone': ['surf', 'tide', 'wind', 'sky', 'drone'],
      'surf drone shoot': ['surf', 'tide', 'wind', 'drone', 'sky'],
      'shoot surf drone': ['sky', 'tide', 'surf', 'wind', 'drone'],
      'shoot drone surf': ['sky', 'tide', 'drone', 'wind', 'surf'],
      'drone surf shoot': ['drone', 'wind', 'surf', 'tide', 'sky'],
      'drone shoot surf': ['drone', 'wind', 'sky', 'tide', 'surf'],
    }
    for (const [key, order] of Object.entries(want)) {
      const picks = key.split(' ') as Pick[]
      /* As the picker taps them, one by one. */
      let on: PickerRow[] = []
      for (const p of picks) on = pickerTap(on, p)
      writeHomeShow(showForPicks(on.filter((x): x is Pick => x !== 'weather')))
      const h = home(readHomeShow())
      expect(tiles(h), key).toEqual(['weather', ...order])
      expect(readPersona()).toBe(picks[0])
      /* SIMPLE-8 4.13 / 3.1: no "Surf first" pill in the header (HOME_PERSONA_PILL off); the ☰ menu says it. */
      expect(h).not.toContain(`${picks[0].charAt(0).toUpperCase()}${picks[0].slice(1)} first`)
      expect(readActivities()).toEqual(picks)
    }
  })

  it('once answered, the picker never comes up by itself again: Done, "Show me everything", even Just weather', () => {
    for (const s of [showForPicks(['drone']), showEverything(), showForPicks([])]) {
      store = {}
      expect(pickerDue()).toBe(true)
      writeHomeShow(s)
      expect(pickerDue()).toBe(false)
    }
  })

  it('Settings edits update the home at once (the store tells every screen) and are kept on the phone', () => {
    writeHomeShow(showForPicks(['drone']))
    let told = 0
    const off = subscribePersona(() => (told += 1))
    const s = toggleTile(togglePick(readHomeShow() as HomeShow, 'shoot', true), 'tide', true)
    writeHomeShow(s)
    off()
    expect(told).toBe(1)
    expect(tiles(home(readHomeShow()))).toEqual(['weather', 'drone', 'wind', 'sky', 'tide'])
    /* Kept: what a fresh read of the phone's storage says. */
    expect(JSON.parse(store[HOME_SHOW_KEY])).toEqual({ picks: ['drone', 'shoot'], tiles: ['drone', 'wind', 'sky', 'tide'] })
    /* Show on home, a tile off: gone from the home. */
    writeHomeShow(toggleTile(readHomeShow() as HomeShow, 'wind', false))
    expect(tiles(home(readHomeShow()))).toEqual(['weather', 'drone', 'sky', 'tide'])
  })

  it('the migration: the old one answer is that one pick, and the home it had', () => {
    for (const p of ['surf', 'shoot', 'drone'] as const) {
      store = { [PERSONA_KEY]: p }
      expect(readHomeShow()).toEqual({ picks: [p], tiles: ['sky', 'drone', 'wind', 'tide', 'surf'] })
      expect(pickerDue()).toBe(false)
      expect(tiles(home(readHomeShow()))).toEqual(['weather', 'sky', 'drone', 'wind', 'tide', 'surf'])
    }
    store = { [PERSONA_KEY]: 'weather' }
    expect(readHomeShow()).toEqual({ picks: [], tiles: [] })
    expect(home(readHomeShow())).toContain('data-home-weather')
    /* Fish, while it is off: not answered, the picker comes back. */
    store = { [PERSONA_KEY]: 'fish' }
    expect(pickerDue()).toBe(true)
    /* Batch M's list, its first pick. */
    store = { [LEGACY_ACTIVITIES_KEY]: JSON.stringify(['drone', 'surf']) }
    expect(readHomeShow()?.picks).toEqual(['drone'])
    /* The new store wins, and the old keys are never written. */
    store = { [PERSONA_KEY]: 'surf' }
    writeHomeShow(showForPicks(['shoot']))
    expect(readPersona()).toBe('shoot')
    expect(store[PERSONA_KEY]).toBe('surf')
  })

  it('an unreadable store is not an answer', () => {
    store = { [HOME_SHOW_KEY]: '{"picks":"surf"}' }
    expect(readHomeShow()).toBeNull()
    store = { [HOME_SHOW_KEY]: '{"picks":["kite","drone"],"tiles":["drone","moon"]}' }
    expect(readHomeShow()).toEqual({ picks: ['drone'], tiles: ['drone'] })
  })
})

describe('the picker (H4.1–4.4, H4.7)', () => {
  it('rows Surf, Shoot, Drone, Just weather as toggles with a check; Done off until one is on; "Show me everything"; no "Not now"', () => {
    const h = renderToStaticMarkup(<PicksPicker value={null} onDone={() => {}} onEverything={() => {}} />)
    expect([...h.matchAll(/data-persona="([a-z]+)"/g)].map((m) => m[1])).toEqual(['surf', 'shoot', 'drone', 'weather'])
    expect(h.match(/aria-pressed="false"/g)?.length).toBe(4)
    expect(h).toMatch(/<button[^>]*class="actpick__done"[^>]*disabled=""[^>]*>Done</)
    expect(h).toContain('Show me everything')
    expect(h).not.toContain('Not now')
    expect(h).not.toContain('Continue')
  })
  it('picked already: each lit row has its check, numbered in the order picked; Done is on', () => {
    const h = renderToStaticMarkup(<PicksPicker value={['drone', 'surf']} onDone={() => {}} onEverything={() => {}} />)
    expect(h).toMatch(/data-persona="drone" data-pick-rank="1"/)
    expect(h).toMatch(/data-persona="surf" data-pick-rank="2"/)
    expect(h.match(/actpick__tick--on/g)?.length).toBe(2)
    expect(h).not.toMatch(/class="actpick__done"[^>]*disabled/)
  })
  it('a tap: picks go on in order; Just weather turns the others off, and any other turns it off', () => {
    let on: PickerRow[] = []
    on = pickerTap(on, 'shoot')
    on = pickerTap(on, 'drone')
    expect(on).toEqual(['shoot', 'drone'])
    on = pickerTap(on, 'weather')
    expect(on).toEqual(['weather'])
    on = pickerTap(on, 'surf')
    expect(on).toEqual(['surf'])
    on = pickerTap(on, 'surf')
    expect(on).toEqual([])
  })
})

describe('the Just weather home is the Weather page: SIMPLE-7 W1, Sky Glass (H1.1\'s one scroll)', () => {
  it('the temperature, the alerts, the summary and 48 hours, the 7 days, the radar, eight tiles, the promise; the drawn sky behind', () => {
    const h = renderToStaticMarkup(
      <WeatherPage layout="home" venue={{ lat: 36.92, lon: -76.1 }} placeName="Chic's Beach" timeZone="America/New_York" units={UNITS} now={NOW} onBack={() => {}} onRadar={() => {}} alerts={<p data-test-alerts>alerts</p>} plain="Dry next 6 h" />,
    )
    const at = (needle: string) => {
      const i = h.indexOf(needle)
      expect(i, needle).toBeGreaterThanOrEqual(0)
      return i
    }
    const order = [at('data-sky-glass'), at('wglass__temp'), at('data-test-alerts'), at('data-summary'), at('wpage__hours--48'), at('wpage__note'), at('rstrip'), at('class="wglass__tiles'), at('No ads. No account.')]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(h.slice(at('wpage__hours--48')).match(/class="hstrip__step wglass__hour"/g)?.length).toBe(48)
    expect([...h.matchAll(/wtile wglass__tile wtile--([a-z]+)/g)].map((m) => m[1])).toEqual(['wind', 'feels', 'sunset', 'uv', 'humidity', 'pressure', 'visibility', 'moon']) /* SIMPLE-8, 3.1 + 4.3: Pressure joins; Rain and Precipitation are not drawn with nothing known. */
    /* No page shell: the home's own header and dock frame it. */
    expect(h).not.toContain('ppage')
  })
})
