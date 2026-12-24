/*
 * THE iPHONE LAUNCH IMAGES: the app's mark on the dark navy, one PNG per
 * screen in src/lib/splashScreens.ts (Batch SIMPLE-5, C3).
 *
 * Usage:  node scripts/make-splash.mjs        (Playwright's Chromium; no live host: the page is a data: URL)
 * Writes: public/splash/ios-<w>x<h>.png, and prints the <link> lines for index.html.
 *
 * ONE MARK, ONE NAVY (batch BRAND). The mark is src/assets/brand/tile-orange.svg,
 * the eye on the orange tile the Home Screen icon is cut from (scripts/make-icons.mjs,
 * run that first); the ground is --brand-navy read out of src/styles/tokens.css,
 * the Deep Ocean the manifest, the night sky's top and the page's first paint
 * use. The tile is a quarter of the width, a little above the middle (where
 * the eye rests under a status bar). No animation.
 */
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { chromium } from 'playwright'
import { findChrome } from './preflight.mjs'
import { SPLASHES, splashFile, splashLink } from '../src/lib/splashScreens.ts'

const navy = /--brand-navy:\s*(#[0-9a-f]{6})/i.exec(readFileSync('src/styles/tokens.css', 'utf8'))?.[1]
if (!navy) throw new Error('--brand-navy not found in src/styles/tokens.css')
const mark = readFileSync('src/assets/brand/tile-orange.svg')
mkdirSync('public/splash', { recursive: true })

const browser = await chromium.launch({ executablePath: findChrome() })
let total = 0
try {
  for (const s of SPLASHES) {
    const W = s.w * s.ratio
    const H = s.h * s.ratio
    const size = Math.round(W * 0.25)
    const html = `<!doctype html><html><body style="margin:0;width:${W}px;height:${H}px;background:${navy};position:relative"><img style="position:absolute;left:${Math.round((W - size) / 2)}px;top:${Math.round(H * 0.46 - size / 2)}px;width:${size}px;height:${size}px" src="data:image/svg+xml;base64,${mark.toString('base64')}"></body></html>`
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
    await page.setContent(html)
    const out = 'public' + splashFile(s)
    await page.screenshot({ path: out, type: 'png' })
    await page.close()
    const kb = statSync(out).size / 1024
    total += kb
    console.log(`  ${out}  ${W}x${H}  ${kb.toFixed(0)} KB  ${s.phones}`)
  }
} finally {
  await browser.close()
}
console.log(`  ${SPLASHES.length} images, ${total.toFixed(0)} KB in all\n`)
for (const s of SPLASHES) console.log('    ' + splashLink(s))
