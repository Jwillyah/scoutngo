/*
 * THE BRAND MARK, AS NUMBERS (batch BRAND, decided 13 Dec 2026).
 *
 * ONE MASTER. The eye is src/assets/brand/eye.svg, a draft redraw kept in one
 * file so a refined vector replaces it in one swap. Nothing here copies its
 * paths: eyeParts() reads them out of the file's text, so the app
 * (src/components/BrandMark.tsx, through Vite's ?raw), the icon script
 * (scripts/make-icons.mjs) and the tests all draw the same eye.
 *
 * THE TILES. Orange is the logo; blue is the alternate only. Each runs top
 * left to bottom right, light to middle to dark, with a soft white gloss over
 * the top. The orange never fades to red: red means hazard. White on the
 * middle stop is the honest single number (scripts/measure-icon-contrast.mjs).
 *
 * THE LAYOUT, in the master's 512 units: corner radius 22.5% of the side,
 * the eye at 82% and centred, the gloss a rounded white band over the top.
 */
import { contrastRatio } from '../core/contrast.ts'

/** The tagline (batch BRAND, 13 Dec): the home brand block and the first screen after the splash. */
export const BRAND_TAGLINE = 'Everything outside. Free. Open source. No ads. No tracking.'

export type BrandTile = 'orange' | 'blue'
export type BrandVariant = BrandTile | 'white' | 'navy'

export interface BrandStops {
  light: string
  middle: string
  dark: string
}

export const BRAND_TILES: Record<BrandTile, BrandStops> = {
  orange: { light: '#ffb13b', middle: '#e8620f', dark: '#b8410a' },
  blue: { light: '#2a9be0', middle: '#0e5fa8', dark: '#09264d' },
}

/** --brand-white and --brand-navy (src/styles/tokens.css): the mark-only inks. */
export const BRAND_INK = { white: '#ffffff', navy: '#09264d' } as const

/** The decision's figure for the white eye on the orange tile's middle stop, to one decimal (WCAG gives 3.395). */
export const EYE_MIN_CONTRAST = 3.4

export const MASTER = 512
export const TILE_RADIUS = 0.225 * MASTER
export const EYE_SHARE = 0.82
/** The gloss band, 30% white to nothing. */
export const GLOSS = { x: 40, y: 16, w: 432, h: 220, rx: 110, top: 0.3 } as const
/** The eye's optical centre sits a touch below its box's (the reference tile's translate). */
export const EYE_CENTRE = { x: 256, y: 260 } as const

/**
 * THE SMALL EYE. At 16 px the two tapered curves thin to under a pixel at
 * their tails; below this size the icon draws them with a round stroke of
 * this width (master units) on top of the fill, so they stay a line. The
 * centre dot is kept: at 16 px it is still about 2.5 px across.
 */
export const SMALL_EYE_PX = 48
export const SMALL_EYE_STROKE = 22

export interface EyeParts {
  /** The two curves' path data. */
  curves: string[]
  /** The centre dot. */
  dot: { cx: number; cy: number; r: number }
}

/** The eye's paths, read out of the master file's text. */
export function eyeParts(svg: string): EyeParts {
  const curves = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1])
  const c = /<circle[^>]*cx="([\d.]+)"[^>]*cy="([\d.]+)"[^>]*r="([\d.]+)"/.exec(svg)
  if (curves.length !== 2 || !c) throw new Error('eye.svg: expected two paths and one circle')
  return { curves, dot: { cx: Number(c[1]), cy: Number(c[2]), r: Number(c[3]) } }
}

/** The transform that scales the eye to EYE_SHARE of the tile, centred. */
export function eyeTransform(share = EYE_SHARE): string {
  return `translate(${MASTER / 2} ${MASTER / 2}) scale(${share}) translate(${-EYE_CENTRE.x} ${-EYE_CENTRE.y})`
}

export interface TileSvgOptions {
  variant: BrandVariant
  /** Rounded tile on transparent corners; false is full bleed (Home Screen, maskable). */
  rounded?: boolean
  /** The eye's size over the tile's side. */
  share?: number
  /** Draw the small eye (thicker curves). */
  small?: boolean
  /** Unique prefix for gradient ids when several marks share one page. */
  id?: string
}

/** One mark as a standalone SVG document: the icon script's source for every PNG. */
export function brandSvg(eye: EyeParts, o: TileSvgOptions): string {
  const id = o.id ?? 'b'
  const tile = o.variant === 'orange' || o.variant === 'blue' ? BRAND_TILES[o.variant] : null
  const ink = o.variant === 'navy' ? BRAND_INK.navy : BRAND_INK.white
  const rx = o.rounded === false ? 0 : TILE_RADIUS
  const stroke = o.small ? ` stroke="${ink}" stroke-width="${SMALL_EYE_STROKE}" stroke-linejoin="round"` : ''
  const ground = tile
    ? `<defs><linearGradient id="${id}t" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="${tile.light}"/><stop offset="0.5" stop-color="${tile.middle}"/><stop offset="1" stop-color="${tile.dark}"/></linearGradient>` +
      `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${GLOSS.top}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
      `<rect width="${MASTER}" height="${MASTER}" rx="${rx}" fill="url(#${id}t)"/>` +
      `<rect x="${GLOSS.x}" y="${GLOSS.y}" width="${GLOSS.w}" height="${GLOSS.h}" rx="${GLOSS.rx}" fill="url(#${id}g)"/>`
    : ''
  const share = o.share ?? (tile ? EYE_SHARE : 1)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MASTER} ${MASTER}">${ground}` +
    `<g transform="${eyeTransform(share)}" fill="${ink}">` +
    eye.curves.map((d) => `<path d="${d}"${stroke}/>`).join('') +
    `<circle cx="${eye.dot.cx}" cy="${eye.dot.cy}" r="${eye.dot.r}"/></g></svg>`
  )
}

/** White on the tile's middle stop, WCAG. */
export function eyeContrast(tile: BrandTile): number {
  return contrastRatio(BRAND_INK.white, BRAND_TILES[tile].middle)
}
