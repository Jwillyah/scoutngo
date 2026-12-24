import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BRAND_TAGLINE, BRAND_TILES, EYE_MIN_CONTRAST, eyeContrast, eyeParts } from '../src/lib/brandMark.ts'
import { SKY_PALETTE } from '../src/core/skyGlass.ts'
import { COLOR_ROLES } from '../src/core/colorRole.ts'
import { contrastRatio } from '../src/core/contrast.ts'

/*
 * BATCH BRAND (decided 13 Dec 2026): the eye on the orange tile, Deep Ocean
 * for the old indigo navy, one master for the mark, the wordmark's own face
 * served from this origin, and no trace of the old pin.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const tokens = read('src/styles/tokens.css')
const token = (name: string) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(tokens)?.[1]?.toLowerCase()
const html = read('index.html')

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}
const TEXT = /\.(ts|tsx|mjs|js|css|html|json|svg)$/
const shipped = [...walk('src'), ...walk('public'), ...walk('scripts'), 'index.html'].filter((p) => TEXT.test(p) && !p.includes('.test.'))

describe('the brand tokens', () => {
  it('are the kit colours', () => {
    expect(token('brand-orange')).toBe('#ff7900')
    expect(token('brand-gold')).toBe('#ffbf38')
    expect(token('brand-navy')).toBe('#09264d')
    expect(token('brand-sky')).toBe('#168bd2')
    expect(token('brand-white')).toBe('#ffffff')
    expect(token('brand-midnight')).toBe('#08111f')
  })
  it('Deep Ocean is the night top, the theme colour and the manifest colours', () => {
    expect(token('d-night-top')).toBe(token('brand-navy'))
    const manifest = JSON.parse(read('public/manifest.json')) as { theme_color: string; background_color: string }
    expect(manifest.theme_color.toLowerCase()).toBe('#09264d')
    expect(manifest.background_color.toLowerCase()).toBe('#09264d')
    expect(html).toContain('<meta name="theme-color" content="#09264d" />')
  })
  it('the night, blue-hour and golden skies all start from it, and the night runs on into deep ocean', () => {
    for (const band of ['night', 'blue', 'golden'] as const) expect(SKY_PALETTE[band][0]).toBe('#09264d')
    expect(SKY_PALETTE.night).toEqual([token('d-night-top'), token('d-night-mid'), token('d-night-low')])
    /* Ocean blue, not indigo: blue at least as strong as red plus green's share, at every stop. */
    for (const hex of SKY_PALETTE.night) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
      expect(g, hex).toBeGreaterThan(r)
      expect(b, hex).toBeGreaterThan(g)
    }
  })
  it('white type passes AA on every night stop', () => {
    for (const hex of SKY_PALETTE.night) expect(contrastRatio('#ffffff', hex), hex).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio('#ff7900', token('brand-navy')!)).toBeGreaterThanOrEqual(4.5)
  })
  it('brand orange is no data colour, and red stays hazard only', () => {
    expect(COLOR_ROLES.map((r) => r.value.toLowerCase())).not.toContain('#ff7900')
    for (const t of Object.values(BRAND_TILES)) for (const c of Object.values(t)) expect(c).not.toBe('#ff3b30')
  })
  it('the old indigo navy is gone from everything that ships', () => {
    const hits = shipped.filter((p) => /#1c2a5e|rgb\(28 42 94\)/i.test(read(p)))
    expect(hits).toEqual([])
  })
})

describe('one master for the mark', () => {
  const eye = eyeParts(read('src/assets/brand/eye.svg'))
  it('is two curves and a centre dot', () => {
    expect(eye.curves).toHaveLength(2)
    expect(eye.dot).toEqual({ cx: 256, cy: 256, r: 55 })
  })
  it('white on the orange tile is the decided 3.4:1 on its middle stop, and the tile never fades to red', () => {
    expect(Math.round(eyeContrast('orange') * 10) / 10).toBeGreaterThanOrEqual(EYE_MIN_CONTRAST)
    expect(BRAND_TILES.orange).toEqual({ light: '#ffb13b', middle: '#e8620f', dark: '#b8410a' })
    expect(BRAND_TILES.blue).toEqual({ light: '#2a9be0', middle: '#0e5fa8', dark: '#09264d' })
  })
  it('the favicon and the four marks are drawn from it (scripts/make-icons.mjs)', () => {
    for (const f of ['public/favicon.svg', 'src/assets/brand/tile-orange.svg', 'src/assets/brand/tile-blue.svg', 'src/assets/brand/mark-white.svg', 'src/assets/brand/mark-navy.svg']) {
      const s = read(f)
      for (const d of eye.curves) expect(s, f).toContain(d)
    }
    expect(read('public/favicon.svg')).toContain('#e8620f')
  })
  it('every icon file exists at its size', () => {
    const size = (p: string) => {
      const b = readFileSync(p)
      return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`
    }
    expect(size('public/icons/favicon-32.png')).toBe('32x32')
    expect(size('public/icons/apple-touch-icon.png')).toBe('180x180')
    expect(size('public/icons/icon-192.png')).toBe('192x192')
    expect(size('public/icons/icon-512.png')).toBe('512x512')
    expect(size('public/icons/icon-maskable-512.png')).toBe('512x512')
    expect(html).toContain('<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png" />')
  })
  it('the old pin and its gold-orange-plum tile are gone', () => {
    const pin = shipped.filter((p) => /M12 22s-7\.2-6\.1|M12 27s-9-8-9-15|land__pin/.test(read(p)))
    expect(pin).toEqual([])
    for (const f of ['public/favicon.svg', 'scripts/make-icons.mjs', 'scripts/make-splash.mjs']) expect(read(f), f).not.toMatch(/#ffe58a|#e27636|#8d1f5a/i)
  })
})

describe('the wordmark face', () => {
  const font = readFileSync('public/fonts/manrope-wordmark.woff2')
  it('is a small WOFF2 from this origin, preloaded, and the cover works offline with it', () => {
    expect(font.subarray(0, 4).toString('latin1')).toBe('wOF2')
    expect(font.length).toBeLessThan(4096)
    expect(html).toContain('<link rel="preload" href="/fonts/manrope-wordmark.woff2" as="font" type="font/woff2" crossorigin />')
    expect(read('src/styles/brand.css')).toContain("url('/fonts/manrope-wordmark.woff2') format('woff2')")
    expect(read('src/sw/shellRoutes.ts')).toContain("'/fonts/manrope-wordmark.woff2'")
  })
  it('no font host is asked for anything', () => {
    const hits = shipped.filter((p) => /fonts\.googleapis|fonts\.gstatic|use\.typekit|fonts\.bunny/.test(read(p)))
    expect(hits).toEqual([])
  })
  it('carries its licence', () => {
    expect(existsSync('src/assets/brand/Manrope-OFL.txt')).toBe(true)
    expect(read('src/assets/brand/Manrope-OFL.txt')).toContain('SIL Open Font License, Version 1.1')
  })
})

describe('the tagline', () => {
  it('is the decided line, with no em dash and none of the words the app never says', () => {
    expect(BRAND_TAGLINE).toBe('Everything outside. Free. Open source. No ads. No tracking.')
    expect(BRAND_TAGLINE).not.toMatch(/\u2014|\bsafe|\bclear|\blegal/i)
  })
})
