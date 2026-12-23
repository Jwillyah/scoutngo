import { describe, expect, it } from 'vitest'
import { ageWords, blendWords, freshLine, modelWords, surfWords, windAnswer, windModels } from './freshLine.ts'

const NOW = new Date('2026-12-22T15:00:00Z')
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000)

describe('the freshness line (SIMPLE-8d-2c, 6.3): one selector for every forecast page', () => {
  it('says the batch\'s own line', () => {
    expect(freshLine(ago(40), ['ecmwf_ifs025', 'gfs_hrrr'], NOW)).toBe('Updated 40 min ago · ECMWF + HRRR')
  })

  it('the age: just now, minutes, hours, days; a dash when the fetch time is not known', () => {
    expect(ageWords(ago(0.5), NOW)).toBe('just now')
    expect(ageWords(ago(59), NOW)).toBe('59 min ago')
    expect(ageWords(ago(61), NOW)).toBe('1 h ago')
    expect(ageWords(ago(47 * 60), NOW)).toBe('47 h ago')
    expect(ageWords(ago(72 * 60), NOW)).toBe('3 days ago')
    expect(ageWords(null, NOW)).toBe('—')
    expect(freshLine(null, ['gfs_hrrr'], NOW)).toBe('Updated — · HRRR')
  })

  it('never names a model it was not given, and never guesses one it cannot name', () => {
    expect(freshLine(ago(5), [], NOW)).toBe('Updated 5 min ago')
    expect(modelWords(['some_new_model'])).toBeNull()
    expect(modelWords(['gfs_hrrr', 'gfs_hrrr', 'gfs_seamless', 'gfs_global'])).toBe('HRRR + GFS')
    /* Open-Meteo's own pick: which centre it chose is not in the answer, so no centre is named. */
    expect(freshLine(ago(5), ['best_match'], NOW)).toBe('Updated 5 min ago')
    expect(freshLine(ago(5), ['best_match'], NOW)).not.toMatch(/HRRR|GFS|ECMWF/)
  })

  it('the briefing\'s wind: the NWS fallback when it answered, else Open-Meteo; a failed re-ask keeps the old source and time (SIMPLE-8d-2d)', () => {
    const t = NOW.getTime()
    expect(windAnswer(t, false, null, undefined)).toEqual({ windFrom: 'nws', windAt: t })
    expect(windAnswer(t, true, t - 9 * 3_600_000, undefined)).toEqual({ windFrom: 'nws', windAt: t })
    expect(windAnswer(null, true, t - 60_000, { windFrom: 'nws', windAt: t - 3_600_000 })).toEqual({ windFrom: 'open-meteo', windAt: t - 60_000 })
    expect(windAnswer(null, false, null, { windFrom: 'nws', windAt: t - 3_600_000 })).toEqual({ windFrom: 'nws', windAt: t - 3_600_000 })
    expect(windAnswer(null, false, null, undefined)).toEqual({ windFrom: null, windAt: null })
    expect(freshLine(ago(12), windModels('nws'), NOW)).toBe('Updated 12 min ago · NWS')
    expect(freshLine(ago(12), windModels('open-meteo'), NOW)).toBe('Updated 12 min ago')
    expect(freshLine(null, windModels(null), NOW)).toBe('Updated —')
  })

  it('the Wind page names the models that said the hour; the Tide page says NOAA', () => {
    expect(freshLine(ago(3 * 60), ['gfs_seamless', 'gfs_hrrr', 'ecmwf_ifs025', 'icon_seamless', 'gem_seamless'], NOW)).toBe('Updated 3 h ago · GFS + HRRR + ECMWF + ICON + GEM')
    expect(freshLine(ago(20), ['noaa_tides'], NOW)).toBe('Updated 20 min ago · NOAA tides')
  })
})

describe('the sources in words (SIMPLE-8d-2e)', () => {
  const N = new Date('2026-12-22T15:00:00Z')
  it('the blend says how many of its models answered; Surf the wave model and the buoy', () => {
    expect(blendWords(['ncep_nbm_conus', 'gfs_hrrr', 'ecmwf_ifs025', 'ecmwf_aifs025_single', 'gfs_global', 'icon_seamless'])).toBe('6 models blended')
    expect(blendWords(['gfs_hrrr', 'ecmwf_ifs025'])).toBe('2 models blended')
    expect(blendWords(['gfs_hrrr'])).toBe('HRRR')
    expect(blendWords([])).toBeNull()
    expect(surfWords(true, 'Cape Henry')).toBe('wave model + Cape Henry buoy')
    expect(surfWords(true, null)).toBe('wave model')
    expect(surfWords(false, null)).toBeNull()
    expect(freshLine(new Date(N.getTime() - 40 * 60_000), [], N, blendWords(['gfs_hrrr', 'ecmwf_ifs025', 'icon_seamless', 'gfs_global', 'ecmwf_aifs025_single', 'ncep_nbm_conus']))).toBe('Updated 40 min ago · 6 models blended')
  })
  it('never names Open-Meteo\'s own pick', () => {
    expect(modelWords(['best_match', 'marine_best_match'])).toBeNull()
    expect(freshLine(N, ['best_match'], N)).toBe('Updated just now')
  })
})
