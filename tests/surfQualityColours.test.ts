import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SURF_QUALITY_STEPS } from '../src/core/surfWeekRows.ts'
import { SKY_PALETTE, skyGlassScene, SKY_GLASS_STATES } from '../src/core/skyGlass.ts'

/*
 * THE SURF QUALITY COLOURS, ONE SOURCE (SIMPLE-7, S2.3): five tokens in
 * src/styles/tokens.css, turned into a colour by src/styles/surf-quality.css
 * and by no other stylesheet; the step itself is src/core/surfWeekRows.ts
 * surfQualityStep (src/components/surfGlass.test.tsx renders the pages).
 */
describe('the quality colours, one source', () => {
  it('each step is a token, and none is the hazard red', () => {
    const tokens = readFileSync('src/styles/tokens.css', 'utf8')
    for (const s of SURF_QUALITY_STEPS) expect(tokens).toMatch(new RegExp(`${s.token}: #[0-9a-f]{6};`))
    expect(tokens).not.toMatch(/--sq-\d: #ff3b30/i)
  })
  it('surf-quality.css maps each step to its token', () => {
    const q = readFileSync('src/styles/surf-quality.css', 'utf8')
    for (const s of SURF_QUALITY_STEPS) expect(q).toContain(`[data-sq='${s.step}'] {\n  --sq: var(${s.token});`)
    expect(q).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })
  it('no other stylesheet turns a step into a colour', () => {
    for (const f of readdirSync('src/styles')) {
      if (f === 'tokens.css' || f === 'surf-quality.css') continue
      expect(readFileSync(`src/styles/${f}`, 'utf8'), f).not.toMatch(/var\(--sq-\d\)|data-sq/)
    }
  })
  it('the home tile, the week bars and the Surf page write the step, nothing else', () => {
    expect(readFileSync('src/components/HomePics.tsx', 'utf8')).toContain('data-sq=')
    expect(readFileSync('src/components/SurfWeekBars.tsx', 'utf8')).toContain('data-sq={surfQualityStep(d.call.quality)')
    const glass = readFileSync('src/components/SurfGlass.tsx', 'utf8')
    expect(glass).not.toMatch(/#[0-9a-f]{6}\b/i)
    expect(readFileSync('src/styles/surf-glass.css', 'utf8')).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })
})

describe('the Surf page: the old page behind its flag, the one sky engine', () => {
  it('SurfPageV2 opens the glass page unless SURF_TAPIN_PAGE is on', () => {
    expect(readFileSync('src/components/SurfPageV2.tsx', 'utf8')).toMatch(/!more && !SURF_TAPIN_PAGE\) return <SurfGlass/)
  })
  it('ocean tones by day from the same engine, tokens; night is the night', () => {
    const tokens = readFileSync('src/styles/tokens.css', 'utf8').toLowerCase()
    for (const h of SKY_PALETTE.ocean) expect(tokens).toContain(`: ${h};`)
    expect(skyGlassScene({ ...SKY_GLASS_STATES['clear-day'], cover: 0, ocean: true }).stops).toEqual([...SKY_PALETTE.ocean])
    expect(skyGlassScene({ ...SKY_GLASS_STATES['clear-night'], ocean: true }).stops).toEqual(skyGlassScene(SKY_GLASS_STATES['clear-night']).stops)
    expect(readFileSync('src/components/SurfGlass.tsx', 'utf8')).toContain('ocean: true')
  })
})
