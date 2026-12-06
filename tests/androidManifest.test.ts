import { existsSync, readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { SPLASHES, splashFile, splashLink, splashMedia } from '../src/lib/splashScreens.ts'

/*
 * ANDROID AND THE iPHONE'S LAUNCH (Batch SIMPLE-5, B2 and C3): one navy, in the
 * manifest, the page's theme colour, the first-paint line and every launch
 * image, and the manifest is the one Chrome installs.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const NAVY = /--d-night-top:\s*(#[0-9a-f]{6})/i.exec(read('src/styles/tokens.css'))?.[1]?.toLowerCase()
const manifest = JSON.parse(read('public/manifest.json')) as {
  id: string
  display: string
  start_url: string
  scope: string
  background_color: string
  theme_color: string
  icons: { src: string; sizes: string; type: string; purpose: string }[]
}
const html = read('index.html')

/** A PNG's size from its header, and the colour of its first pixel (the first row's filter leaves the first pixel as stored; alpha is 255 when the PNG has none). */
function png(path: string) {
  const b = readFileSync(path)
  expect(b.subarray(1, 4).toString(), path).toBe('PNG')
  const w = b.readUInt32BE(16)
  const h = b.readUInt32BE(20)
  const colourType = b[25]
  const idat: Buffer[] = []
  for (let at = 8; at < b.length; ) {
    const len = b.readUInt32BE(at)
    if (b.subarray(at + 4, at + 8).toString() === 'IDAT') idat.push(b.subarray(at + 8, at + 8 + len))
    at += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idat))
  const hex = '#' + [raw[1], raw[2], raw[3]].map((v) => v.toString(16).padStart(2, '0')).join('')
  return { w, h, colourType, first: hex, alpha: colourType === 6 ? raw[4] : 255 }
}

describe('the one navy', () => {
  it('is read from the tokens, and is a colour', () => {
    expect(NAVY).toMatch(/^#[0-9a-f]{6}$/)
  })
  it('is the manifest colours, the theme colour, and the first-paint line', () => {
    expect(manifest.background_color.toLowerCase()).toBe(NAVY)
    expect(manifest.theme_color.toLowerCase()).toBe(NAVY)
    expect(/<meta name="theme-color" content="(#[0-9a-f]{6})"/i.exec(html)?.[1].toLowerCase()).toBe(NAVY)
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(NAVY!.slice(i, i + 2), 16))
    expect(html).toContain(`background: rgb(${r} ${g} ${b})`)
  })
})

describe('the manifest Chrome installs', () => {
  it('stands alone, from the root, with an id', () => {
    expect(manifest.display).toBe('standalone')
    expect(manifest.id).toBe('/')
    expect(manifest.start_url).toBe('/')
    expect(manifest.scope).toBe('/')
  })
  it('has 192 and 512 icons that exist, are PNGs of their stated size, and a maskable 512', () => {
    const by = (size: string, purpose: string) => manifest.icons.find((i) => i.sizes === size && i.purpose === purpose)
    for (const [size, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']] as const) {
      const icon = by(size, purpose)
      expect(icon, `${size} ${purpose}`).toBeDefined()
      expect(icon!.type).toBe('image/png')
      expect(existsSync('public' + icon!.src), icon!.src).toBe(true)
      const p = png('public' + icon!.src)
      expect(`${p.w}x${p.h}`, icon!.src).toBe(size)
    }
  })
  it('keeps the maskable icon full bleed: the corner is the tile, not transparent (Android cuts its own shape)', () => {
    const p = png('public/icons/icon-maskable-512.png')
    expect(p.alpha).toBe(255)
  })
})

describe('the iPhone launch images', () => {
  it('has one link in index.html per size in the list, and no other', () => {
    const links = html.match(/<link rel="apple-touch-startup-image"[^>]*>/g) ?? []
    expect(links.length).toBe(SPLASHES.length)
    for (const s of SPLASHES) expect(links, splashMedia(s)).toContain(splashLink(s))
  })
  it('names 10 distinct screens', () => {
    expect(new Set(SPLASHES.map(splashMedia)).size).toBe(SPLASHES.length)
    expect(new Set(SPLASHES.map(splashFile)).size).toBe(SPLASHES.length)
  })
  it('has every image, at the pixel size its query promises, on the navy', () => {
    let total = 0
    for (const s of SPLASHES) {
      const path = 'public' + splashFile(s)
      expect(existsSync(path), path).toBe(true)
      const p = png(path)
      expect([p.w, p.h], path).toEqual([s.w * s.ratio, s.h * s.ratio])
      expect(p.first, path).toBe(NAVY)
      total += readFileSync(path).length
    }
    /* Sane size: ten flat images with one tile each. */
    expect(total).toBeLessThan(1_000_000)
  })
})
