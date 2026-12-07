import { renderToStaticMarkup } from 'react-dom/server'
import ACTIVITY_PICKER_SRC from './ActivityPicker.tsx?raw'
import SETTINGS_SRC from './SettingsPage.tsx?raw'
import MENU_SRC from './Menu.tsx?raw'
import FEATURES_SRC from './FeaturesSheet.tsx?raw'
import TIMELINE_SRC from './LayerTimeline.tsx?raw'
import TOPBAR_SRC from './TopBar.tsx?raw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_FISH_TILE } from '../config/flags.ts'
import { DEFAULT_UNITS } from '../lib/units.ts'
import type { BuildCheck } from '../lib/build.ts'
import { activitiesShown } from '../lib/activities.ts'
import { HOME_SHOW_KEY, PERSONAS, personasShown, readPersona, shownPersona, writePersona } from '../lib/persona.ts'
import { ACTIVITIES } from '../core/homeDay.ts'
import { barSpan, KT_PER_MPS, type WindHour } from '../core/layerTimeline.ts'
import { ActivityPicker, PersonaPicker, PicksPicker } from './ActivityPicker.tsx'
import { FeaturesSheet } from './FeaturesSheet.tsx'
import { LayerMenu, LayerTimeline } from './LayerTimeline.tsx'
import { TileHome } from './TileHome.tsx'

/*
 * FISH RENDERS NOWHERE WITH ITS FLAG OFF (Batch SIMPLE-5, addendum 6, G3).
 *
 * Field, 6 Dec 9:16 (first open on scoutngo.com): Fish was still in the first
 * run's "What do you do outside?" and in Settings › What I do, two days after
 * Section 2 turned it off. 373dff2 put the home's tile behind HOME_FISH_TILE
 * and nothing else. Here every screen that lists what you do, and the map's
 * layer lists, are drawn as the app draws them, and their TEXT (tags and
 * class names stripped, so a CSS hook named fish is not a false alarm, and an
 * aria-label is read too) must not hold the word.
 *
 * scripts/audit-pages.mjs walks the same screens in WebKit and looks at what
 * is on the glass.
 */
vi.mock('./Page.tsx', () => ({ Page: ({ children }: { children: unknown }) => children }))
const { SettingsPage } = await import('./SettingsPage.tsx')

/** What a person can read: text nodes and the labels a screen reader says. */
function words(html: string): string {
  const labels = [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]).join(' ')
  return `${html.replace(/<[^>]*>/g, ' ')} ${labels}`.replace(/&#x27;|&amp;/g, ' ')
}
const FISH = /\bfish\b/i

const noop = () => {}
let store: Record<string, string> = {}
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
})
afterEach(() => vi.unstubAllGlobals())

const settings = () =>
  renderToStaticMarkup(
    <SettingsPage
      units={DEFAULT_UNITS}
      onUnits={noop}
      showNumbers={false}
      onShowNumbers={noop}
      venue={{ lat: 36.84, lon: -75.97, name: 'Virginia Beach' }}
      place="coast"
      drone={null}
      showTerrain={false}
      onShowTerrain={noop}
      showLabels
      onShowLabels={noop}
      newBuild={{ status: 'unknown' } as BuildCheck}
      onHow={noop}
      onAbout={noop}
      onShowHome={noop}
      onKit={noop}
      onExport={noop}
      onClose={noop}
    />,
  )

const home = () =>
  renderToStaticMarkup(
    <TileHome venue={{ lat: 36.84, lon: -75.97 }} placeName="Virginia Beach" timeZone="America/New_York" units={DEFAULT_UNITS} drone={null} now={new Date('2026-12-06T14:17:00Z')} persona={readPersona()} onClose={noop} onOpenMap={noop} onMenu={noop} onSwitchSpot={noop} onPersona={noop} onOpen={noop} />,
  )

const TZ = 'America/New_York'
const NOW = new Date('2026-12-06T14:17:00Z')
const span = barSpan(NOW, TZ)
const hours: WindHour[] = Array.from({ length: span.hours }, () => ({ mps: 8 / KT_PER_MPS, gustMps: 13 / KT_PER_MPS, fromDeg: 200 }))
const layers = () =>
  [
    renderToStaticMarkup(
      <FeaturesSheet
        weather="off"
        onWeather={noop}
        rows={[]}
        moreRows={[]}
        links={[]}
        base="satellite"
        onBase={noop}
        baseNote={null}
        tools={[]}
        credit="Imagery Esri · labels OpenFreeMap"
      />,
    ),
    renderToStaticMarkup(<LayerMenu layer="wind" wind={{ levelFt: 0, onLevel: noop, model: 'blend', onModel: noop }} onPick={noop} onClose={noop} />),
    renderToStaticMarkup(<LayerMenu layer="clouds" onPick={noop} onClose={noop} />),
    renderToStaticMarkup(
      <LayerTimeline layer="wind" span={span} at={NOW} now={NOW} timeZone={TZ} lat={36.84} lon={-75.97} onAt={noop} onHold={noop} onPick={noop} wind={{ hours, unit: 'kt', limitMps: null, levelFt: 0, onLevel: noop, model: 'blend', onModel: noop }} />,
    ),
  ].join('\n')

describe('Fish, off behind HOME_FISH_TILE, renders nowhere', () => {
  it('the flag is off in this build', () => {
    expect(HOME_FISH_TILE).toBe(false)
  })

  it('the check can see Fish: with it in a list, the word is found (not a check that cannot fail)', () => {
    expect(FISH.test(words(renderToStaticMarkup(<span>{'Fish'}</span>)))).toBe(true)
    expect(FISH.test(words('<button aria-label="Fish first: change"></button>'))).toBe(true)
    expect(FISH.test(words('<span class="set2__tile--fish"></span>'))).toBe(false)
    /* Behind the flag, not deleted: on, both lists have it again. */
    expect(personasShown(true)).toContain('fish')
    expect(activitiesShown(true)).toContain('fish')
  })

  it('the first run\'s "What do you do outside?", pick all that apply (SIMPLE-6 H4): the other four, no Fish', () => {
    const html = renderToStaticMarkup(<PicksPicker value={null} onDone={noop} onEverything={noop} />)
    expect([...html.matchAll(/data-persona="([a-z]+)"/g)].map((m) => m[1])).toEqual(['surf', 'shoot', 'drone', 'weather'])
    expect(words(html)).not.toMatch(FISH)
  })

  it('the first run\'s "What do you do outside?": the other four, no Fish', () => {
    const html = renderToStaticMarkup(<PersonaPicker value={null} onPick={noop} onLater={noop} />)
    expect(html).toContain('What do you do outside?')
    expect([...html.matchAll(/data-persona="([a-z]+)"/g)].map((m) => m[1])).toEqual(['surf', 'shoot', 'drone', 'weather'])
    expect(words(html)).not.toMatch(FISH)
  })

  it('Batch M\'s multi-pick (behind ACTIVITY_MULTI), as a sheet and inline: no Fish or boat', () => {
    for (const variant of ['sheet', 'inline'] as const) {
      const html = renderToStaticMarkup(<ActivityPicker variant={variant} value={[...ACTIVITIES]} onDone={noop} onLater={noop} />)
      expect(html.match(/actpick__opt/g)?.length).toBeGreaterThanOrEqual(4)
      expect(words(html)).not.toMatch(FISH)
    }
  })

  it('Settings › What I do: four rows, no Fish', () => {
    const html = settings()
    const what = html.slice(html.indexOf('>What I do<'), html.indexOf('>My spot<'))
    /* Batch SIMPLE-6, H4.6: the picker's toggles (Surf, Shoot, Drone, Just weather), then Show on home's tiles: no Fish in either. */
    expect([...what.matchAll(/data-feature="pick-([a-z]+)"/g)].map((m) => m[1])).toEqual(['surf', 'shoot', 'drone', 'weather'])
    expect([...what.matchAll(/data-feature="home-([a-z]+)"/g)].map((m) => m[1])).toEqual(['sky', 'drone', 'wind', 'tide', 'surf'])
    expect(words(html)).not.toMatch(FISH)
  })

  it('the map\'s layer lists: Layers, its weather row, the bar\'s More and the bar itself', () => {
    const html = layers()
    expect(html).toContain('Rain')
    expect(words(html)).not.toMatch(FISH)
  })

  it('a phone that picked Fish lands on "not answered yet": the home says "Pick yours", the stored pick kept', () => {
    writePersona('fish')
    /* Batch SIMPLE-6, H4: kept in the picks store now, Fish and all. */
    expect(JSON.parse(store[HOME_SHOW_KEY]).picks).toEqual(['fish'])
    expect(readPersona()).toBeNull()
    const html = home()
    expect(html).toContain('data-persona="none"')
    expect(html).toContain('Pick yours')
    expect(words(html)).not.toMatch(FISH)
    /* Settings for the same phone: nothing ticked, still no Fish. */
    const set = settings()
    expect(set).not.toContain('data-persona-on')
    expect(words(set)).not.toMatch(FISH)
  })

  it('every other persona is shown as picked, unchanged', () => {
    for (const p of PERSONAS) expect(shownPersona(p)).toBe(p === 'fish' ? null : p)
    for (const p of ['surf', 'shoot', 'drone', 'weather'] as const) {
      writePersona(p)
      expect(readPersona()).toBe(p)
      expect(words(home())).not.toMatch(FISH)
    }
  })

  it('the pickers, Settings, the menu and the layer lists write no "Fish" of their own: the names come from the lists filtered above', () => {
    const files = { ActivityPicker: ACTIVITY_PICKER_SRC, SettingsPage: SETTINGS_SRC, Menu: MENU_SRC, FeaturesSheet: FEATURES_SRC, LayerTimeline: TIMELINE_SRC, TopBar: TOPBAR_SRC }
    for (const [f, raw] of Object.entries(files)) {
      const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(src.length).toBeGreaterThan(500)
      expect(src, f).not.toMatch(/['"`>][^'"`<]*\bFish\b/)
    }
  })
})
