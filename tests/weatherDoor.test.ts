import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { forecastsWord } from '../src/core/weatherWords.ts'
import { WEATHER_DOORS, weatherDoor } from '../src/lib/weatherDoor.ts'

/*
 * ADDENDUM 5, F5: EVERY WAY IN LANDS ON THE ONE WEATHER PAGE. 6 Dec 2026 the
 * fog line went through two weather pages. The doors are listed in
 * src/lib/weatherDoor.ts; App.tsx and the tile home are read as files here so
 * a new door cannot open the page some other way.
 */
const APP = readFileSync('src/App.tsx', 'utf8')
const TILES = readFileSync('src/components/TileHome.tsx', 'utf8')
const STRIP = readFileSync('src/components/AlertStrip.tsx', 'utf8')

describe('every door lands on the one page', () => {
  it('each door: the weather page; the fog doors at the fog window; an hour at that hour', () => {
    expect(WEATHER_DOORS.length).toBe(6)
    for (const d of WEATHER_DOORS) expect(weatherDoor(d, 123).page).toBe('weather')
    expect(weatherDoor('alert-fog')).toEqual({ page: 'weather', at: null, focus: 'fog' })
    expect(weatherDoor('home-hour', 1_800_000)).toEqual({ page: 'weather', at: 1_800_000, focus: null })
    for (const d of ['home-tile', 'menu', 'old-home', 'event'] as const) expect(weatherDoor(d, 99)).toEqual({ page: 'weather', at: null, focus: null })
  })
  it('App opens the Weather page in one place, and every caller goes through a door', () => {
    /* Positive: there is an openWeather, and it is the one setter of the page open. */
    expect(APP).toMatch(/const openWeather = \(l: WeatherLanding\) => \{/)
    expect((APP.match(/setWeatherOpen\(true\)/g) ?? []).length).toBe(1)
    expect((APP.match(/setWeatherAt\(/g) ?? []).length).toBe(2)
    const calls = [...APP.matchAll(/openWeather\(([^)]*\))/g)].map((m) => m[1])
    expect(calls.length).toBeGreaterThanOrEqual(5)
    for (const c of calls) expect(c).toMatch(/^weatherDoor\(/)
    expect(APP).toContain("case 'weather-fog':\n        openWeather(weatherDoor('alert-fog'))")
    expect(APP).toContain('focus={weatherFocus}')
  })
  it('the home\'s fog line and fog moment use the fog door', () => {
    expect(TILES).toContain("onFog={() => onOpen('weather-fog')}")
    expect(TILES).toContain("onOpen(moment.kind === 'fog' ? 'weather-fog' : moment.target)")
    /* The strip's sheet sends its fog row through the same onFog. */
    expect((STRIP.match(/onFog\(\)/g) ?? []).length).toBe(2)
  })
})

describe('the foot in plain words', () => {
  it('"Forecasts disagree today", never the models\' split in the foot', () => {
    expect(forecastsWord({ agree: false, word: 'split: 2 of 6', why: '' })).toBe('Forecasts disagree today')
    expect(forecastsWord({ agree: false, word: 'split on the high', why: '' })).toBe('Forecasts disagree today')
    expect(forecastsWord({ agree: true, word: 'agree', why: '' })).toBe('Forecasts agree today')
    expect(forecastsWord({ agree: false, word: '—', why: 'No models for this day.' })).toBeNull()
    expect(forecastsWord(null)).toBeNull()
  })
})
