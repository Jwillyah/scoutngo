/*
 * THE APP ICON, EVERYWHERE IT IS ASKED FOR: favicon, Home Screen, manifest (batch BRAND).
 *
 * Usage:  node scripts/make-icons.mjs [--board <out.png>]   (Playwright's Chromium; the page is a data: URL, no host)
 * Writes: public/favicon.svg, public/icons/favicon-32.png,
 *         public/icons/apple-touch-icon.png (180), public/icons/icon-192.png,
 *         public/icons/icon-512.png, public/icons/icon-maskable-512.png,
 *         and the four marks in src/assets/brand/: tile-orange.svg, tile-blue.svg,
 *         mark-white.svg, mark-navy.svg.
 *         --board also writes the small-size test: the eye at 16 and 32 px,
 *         master and small version, shown at 8x with no smoothing.
 *
 * ONE MARK, FROM ONE MASTER. The eye is src/assets/brand/eye.svg; the tiles,
 * the layout and the small eye are src/lib/brandMark.ts. Nothing about the
 * mark is written down twice: swap the master and run this, and the favicon,
 * the Home Screen icon and the launch screens (scripts/make-splash.mjs) follow.
 *
 * TWO SHAPES. The favicon and the "any" manifest icons are the rounded tile
 * with its gloss, on transparent corners. The Home Screen icon and the
 * maskable one are FULL BLEED, no corner: iOS and Android cut their own
 * shape. The maskable eye keeps well inside the 80% safe zone.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { findChrome } from './preflight.mjs'
import { brandSvg, eyeParts } from '../src/lib/brandMark.ts'

const eye = eyeParts(readFileSync('src/assets/brand/eye.svg', 'utf8'))
const svg = (o) => brandSvg(eye, o) + '\n'

/* The marks, as files a page or a document can take. */
writeFileSync('src/assets/brand/tile-orange.svg', svg({ variant: 'orange' }))
writeFileSync('src/assets/brand/tile-blue.svg', svg({ variant: 'blue' }))
writeFileSync('src/assets/brand/mark-white.svg', svg({ variant: 'white' }))
writeFileSync('src/assets/brand/mark-navy.svg', svg({ variant: 'navy' }))
/* The favicon is drawn at 16 to 32 px: the small eye. */
const favicon = svg({ variant: 'orange', small: true })
writeFileSync('public/favicon.svg', favicon)

const tile = svg({ variant: 'orange' })
const bleed = svg({ variant: 'orange', rounded: false })
const maskable = svg({ variant: 'orange', rounded: false, share: 0.72 })

const browser = await chromium.launch({ executablePath: findChrome() })
const shoot = async (html, w, h, out) => {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
  await page.setContent(html)
  await page.screenshot({ path: out, type: 'png', omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } })
  await page.close()
  console.log(`  ${out}  ${w}x${h}`)
}
const img = (s, size) => `<img style="display:block;width:${size}px;height:${size}px" src="data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}">`
const one = (s, size, out) => shoot(`<!doctype html><html><body style="margin:0;background:transparent">${img(s, size)}</body></html>`, size, size, out)
try {
  await one(favicon, 32, 'public/icons/favicon-32.png')
  await one(bleed, 180, 'public/icons/apple-touch-icon.png')
  await one(tile, 192, 'public/icons/icon-192.png')
  await one(tile, 512, 'public/icons/icon-512.png')
  await one(maskable, 512, 'public/icons/icon-maskable-512.png')

  const at = process.argv.indexOf('--board')
  if (at > 0) {
    /* Each version drawn at its real size first, then blown up 8x with no smoothing: what a tab and a bookmark really get. */
    const page = await browser.newPage({ viewport: { width: 32, height: 32 }, deviceScaleFactor: 1 })
    const raster = async (s, size) => {
      await page.setViewportSize({ width: size, height: size })
      await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${img(s, size)}</body></html>`)
      return (await page.screenshot({ type: 'png', omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })).toString('base64')
    }
    const cells = []
    for (const small of [false, true]) {
      for (const size of [16, 32]) {
        const png = await raster(svg({ variant: 'orange', small }), size)
        cells.push(`<figure style="margin:0;text-align:center"><img style="image-rendering:pixelated;width:256px;height:256px" src="data:image/png;base64,${png}"><figcaption>${small ? 'small eye' : 'master'} · ${size} px</figcaption></figure>`)
      }
    }
    await page.close()
    const W = 4 * 256 + 5 * 24
    await shoot(`<!doctype html><html><body style="margin:0;padding:24px;background:#fff;font:600 16px system-ui;display:flex;gap:24px">${cells.join('')}</body></html>`, W, 256 + 80, process.argv[at + 1])
  }
} finally {
  await browser.close()
}
console.log('  public/favicon.svg, src/assets/brand/{tile-orange,tile-blue,mark-white,mark-navy}.svg')
