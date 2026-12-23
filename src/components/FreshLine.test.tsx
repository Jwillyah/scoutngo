import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FreshLine } from './FreshLine.tsx'
import SHELL from './PageShell.tsx?raw'
import TAPIN from './TapInPage.tsx?raw'
import WEATHER from './WeatherGlass.tsx?raw'
import SURF from './SurfGlass.tsx?raw'
import SKY from './SkyPage.tsx?raw'
import DRONE from './DronePage.tsx?raw'
import WIND from './WindCharts.tsx?raw'
import TIDE from './TidePageV2.tsx?raw'

const NOW = new Date('2026-12-22T15:00:00Z')

describe('the freshness line, drawn once (SIMPLE-8d-2c/2d, 6.3)', () => {
  it('draws the selector\'s words in one quiet line', () => {
    const h = renderToStaticMarkup(<FreshLine fresh={{ fetchedAt: NOW.getTime() - 40 * 60_000, models: ['ecmwf_ifs025', 'gfs_hrrr'], now: NOW }} />)
    expect(h).toBe('<p class="freshline" data-fresh="true">Updated 40 min ago · ECMWF + HRRR</p>')
  })

  it('the Drone page says which service answered its wind: the NWS fallback, or Open-Meteo\'s own pick', () => {
    expect(renderToStaticMarkup(<FreshLine fresh={{ fetchedAt: NOW.getTime() - 12 * 60_000, models: ['nws'], now: NOW }} />)).toContain('Updated 12 min ago · NWS<')
    /* SIMPLE-8d-2e: Open-Meteo's own pick is not named (which centre it chose is not in its answer). */
    expect(renderToStaticMarkup(<FreshLine fresh={{ fetchedAt: NOW, models: ['best_match'], now: NOW }} />)).toContain('>Updated just now<')
    expect(renderToStaticMarkup(<FreshLine fresh={{ fetchedAt: null, models: [], now: NOW }} />)).toContain('>Updated —<')
  })

  it('PageShell places it in one place, after the page and before the safety line; every forecast page hands it its forecast', () => {
    const at = SHELL.indexOf('<FreshLine fresh={fresh} />')
    expect(at).toBeGreaterThan(SHELL.indexOf('{children}'))
    expect(at).toBeLessThan(SHELL.indexOf('<p className="dsafety">'))
    /* The tap-in skeleton hands it on to the shell, so Drone, Wind and Tide get the same place. */
    expect(TAPIN).toMatch(/<PageShell [^>]*fresh=\{fresh\}/)
    for (const [name, src] of Object.entries({ WEATHER, SURF, SKY, DRONE, WIND, TIDE })) expect(src, name).toMatch(/\bfresh=\{/)
    /* No page draws its own: the one component is the only place the class is written. */
    for (const [name, src] of Object.entries({ SHELL, TAPIN, WEATHER, SURF, SKY, DRONE, WIND, TIDE })) expect(src, name).not.toMatch(/className="freshline"/)
    /* The Surf page's own "Updated 9:12 AM" is gone: one line, not two, and an age, not a clock. */
    expect(SURF).not.toMatch(/data-updated/)
    /* The Drone page's line follows the briefing's wind source, not a fixed name. */
    expect(DRONE).toMatch(/windModels\(brief\.wxFrom\)/)
  })

  it('says the blend and the surf sources in words, and a tap shows the exact time (SIMPLE-8d-2e)', () => {
    const blend = renderToStaticMarkup(<FreshLine fresh={{ fetchedAt: NOW.getTime() - 40 * 60_000, models: [], words: '6 models blended', now: NOW, timeZone: 'America/New_York' }} />)
    expect(blend).toContain('<button type="button" class="freshline__tap" aria-pressed="false">Updated 40 min ago · 6 models blended</button>')
    expect(renderToStaticMarkup(<FreshLine fresh={{ fetchedAt: null, models: [], words: 'wave model', now: NOW, timeZone: 'America/New_York' }} />)).not.toContain('<button')
    expect(WEATHER).toMatch(/words: blendWords\(state\?\.models \?\? \[\]\)/)
    expect(SURF).toMatch(/words: surfWords\(sea\.marine !== null, buoyName\)/)
    expect(`${WEATHER}${SURF}`).not.toMatch(/'best_match'|marine_best_match/)
  })
})
