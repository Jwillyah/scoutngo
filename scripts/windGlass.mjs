/*
 * WHAT THE WIND LAYER PUT ON THE GLASS (Batch SIMPLE-4, Section 2.1).
 *
 * The map-layers audit read the wind canvas back with getImageData and found
 * it painted, and the wind audit refused the wind's grid outright and never
 * looked at the colour; meanwhile the phone drew nothing. A canvas holding
 * pixels is not the same object as a screen showing them (docs/failure-
 * modes.md, C: counts are not pictures). This takes two screenshots of the
 * same frame, one as it is and one with the wind layer's own two canvases
 * hidden, and counts where they differ: the difference is exactly what the
 * wind layer drew where a finger and an eye are.
 *
 * ONLY THE OPEN MAP IS COUNTED (gate, 30 Nov: the home-screen look failed at
 * 17 of 24 with its last row of regions all 0, under the sheet, and one at
 * 0.29 under the readout card). The band is measured from the page itself:
 * from the top bar's foot to the sheet's top, and a region more than half
 * under the readout card, the marker or the rail is left out. Most of the
 * regions left must change; too few left is "could not look", not a pass.
 *
 * `glassDiff` and `glassVerdict` are the arithmetic (tests/windGlass.test.ts);
 * `windOnGlass(page)` measures the page and takes the two pictures.
 */
import { decodePng } from '../src/lib/png.ts'

/** A pixel counts as changed when its R+G+B moved by more than this. */
export const PIXEL_DIFF = 24
/** A region counts as painted when this share of its pixels changed (the colour field, not a few streaks). */
export const REGION_SHARE = 0.3
/** Of the open regions, this share must be painted: most of the open map. */
export const MOST = 0.75
/** Fewer open regions than this and the check could not look. */
export const MIN_OPEN = 8

const inside = (x, y, r) => x >= r.l && x < r.r && y >= r.t && y < r.b

/**
 * `a` and `b`: { width, height, data } RGBA. The band from `top` to `bottom`
 * (picture pixels: the open map between the top bar and the sheet) cut into
 * cols x rows regions; a region more than half inside any `exclude` rect
 * ({ l, t, r, b }, picture pixels) is not counted. Returns the regions
 * counted, how many of them changed, and each region's changed share
 * (rounded to hundredths; null where it was left out).
 */
export function glassDiff(a, b, { cols = 6, rows = 4, top = 0, bottom = a.height, exclude = [] } = {}) {
  if (a.width !== b.width || a.height !== b.height) throw new Error(`the two pictures differ in size: ${a.width}x${a.height} and ${b.width}x${b.height}`)
  const y0 = Math.max(0, Math.floor(top))
  const y1 = Math.min(a.height, Math.floor(bottom))
  const shares = []
  let painted = 0
  let regions = 0
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const xa = Math.floor((c / cols) * a.width)
      const xb = Math.floor(((c + 1) / cols) * a.width)
      const ya = y0 + Math.floor((r / rows) * (y1 - y0))
      const yb = y0 + Math.floor(((r + 1) / rows) * (y1 - y0))
      let changed = 0
      let n = 0
      let hidden = 0
      for (let y = ya; y < yb; y += 2) {
        for (let x = xa; x < xb; x += 2) {
          if (exclude.some((e) => inside(x, y, e))) {
            hidden += 1
            continue
          }
          const k = (y * a.width + x) * 4
          const d = Math.abs(a.data[k] - b.data[k]) + Math.abs(a.data[k + 1] - b.data[k + 1]) + Math.abs(a.data[k + 2] - b.data[k + 2])
          if (d > PIXEL_DIFF) changed += 1
          n += 1
        }
      }
      if (n === 0 || hidden > n) {
        shares.push(null)
        continue
      }
      const share = changed / n
      shares.push(Math.round(share * 100) / 100)
      regions += 1
      if (share >= REGION_SHARE) painted += 1
    }
  }
  return { regions, painted, shares }
}

/** 'ok', or why not: too few open regions to look at, or too few of them changed. */
export function glassVerdict(g) {
  if (g.regions < MIN_OPEN) return `could not look: ${g.regions} open regions of the map, fewer than ${MIN_OPEN}`
  if (g.painted < Math.ceil(g.regions * MOST)) return `the wind layer changed ${g.painted} of ${g.regions} open regions of the map, not most of them`
  return 'ok'
}

const HIDE = (v) => `document.querySelectorAll('canvas.windv3__field, canvas.windv3__trails').forEach((c) => { c.style.visibility = '${v}' })`

/** The open map, measured from the page, CSS px: the top bar's foot, the sheet's top, and what sits over the map. */
const OPEN = `(() => {
  const shown = (e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none' ? q : null }
  const top = Math.max(0, ...[...document.querySelectorAll('.topbar')].map(shown).filter(Boolean).map((q) => q.bottom))
  const sheet = document.querySelector('.sheet')
  const sq = sheet ? shown(sheet) : null
  const over = ['[data-marker-readout]', '.lmark__ring', '.lmark-source', '.lmark-hint', '.rail2__btn', '.pill-venue']
    .flatMap((s) => [...document.querySelectorAll(s)]).map(shown).filter(Boolean)
    .map((q) => ({ l: q.left, t: q.top, r: q.right, b: q.bottom }))
  return { w: innerWidth, top, bottom: sq ? sq.top : innerHeight, over }
})()`

/** The wind layer on the glass: two screenshots, as is and with its canvases hidden, over the open map; throws when there is no wind canvas to hide. */
export async function windOnGlass(page) {
  const canvases = await page.evaluate(`document.querySelectorAll('canvas.windv3__field, canvas.windv3__trails').length`)
  if (canvases !== 2) throw new Error(`the wind layer's two canvases are not on the page (${canvases})`)
  const open = await page.evaluate(OPEN)
  const on = await page.screenshot()
  await page.evaluate(HIDE('hidden'))
  await page.waitForTimeout(150)
  const off = await page.screenshot()
  await page.evaluate(HIDE(''))
  const a = await decodePng(on)
  const b = await decodePng(off)
  /* The picture is in device pixels; the page measured CSS pixels. */
  const k = a.width / open.w
  const g = glassDiff(a, b, { top: open.top * k, bottom: open.bottom * k, exclude: open.over.map((q) => ({ l: q.l * k, t: q.t * k, r: q.r * k, b: q.b * k })) })
  return { ...g, band: [Math.round(open.top), Math.round(open.bottom)], verdict: glassVerdict(g) }
}
