/*
 * THE SKY ENGINE (Batch SIMPLE-7, Section 1, W1 "Sky Glass"; mockup
 * docs/mockups/simple7/wx_A.png). The drawn sky behind the Weather page, and
 * next behind the home (S2.9) and the Surf and Sky pages (S2.3, S2.10): one
 * engine, so every page that shows the sky shows the same one.
 *
 * This file is the arithmetic: the real conditions and time in, a scene out.
 * src/components/SkyGlass.tsx draws it on one canvas and decides nothing.
 * Nothing here is a photo or a generated image; nothing is asked of a model.
 *
 * In order, the way they are drawn:
 *
 *   1 gradient  by the sun's altitude first (suncalc): night, blue hour,
 *               golden, day; then greyed by the cloud cover. At golden hour
 *               the warm stops are toned down by the cloud, never replaced
 *               by grey (S2.9: the home was grey at sunset)
 *   2 glow      the sun (or, at night, the moon) on its real side: suncalc's
 *               azimuth, the page as you face south, west on the right
 *   3 stars     night only, only when the sky is clear, never with rain, snow
 *               or fog (D1.4, ff345d0: faint, at most STAR_OPACITY_MAX)
 *   4 clouds    as many as the cover, drifting where the wind blows to
 *   5 precip    rain, drizzle or snow streaks only while it is falling now
 *   6 fog       a veil only when fog is observed (Addendum 6, G8: a station
 *               saw it; a forecast's fog risk is never drawn as fog)
 *   7 scrim     a black veil, the least that keeps white type at
 *               MIN_CONTRAST over the lightest pixel the scene can draw,
 *               on the sky and on a glass card (tests/skyGlass.test.ts)
 *
 * Every colour is a token in src/styles/tokens.css (the test reads the file).
 */
import { GOLDEN_SUN_DEG, NIGHT_SUN_DEG } from './homeDay.ts'
import { CLOUD_MAX, NIGHT_CLOUDY_PCT, STAR_MAX, STAR_OPACITY_MAX } from './liveSky.ts'
import { CALM_MPS } from './markerWind.ts'

export type SkyBand = 'night' | 'blue' | 'golden' | 'day'
export type Precip = 'rain' | 'drizzle' | 'snow'

/** Blue hour from civil dusk (homeDay's NIGHT_SUN_DEG) up to this; golden from here to GOLDEN_SUN_DEG. */
export const BLUE_TOP_DEG = -3
/** WCAG AA for body text. */
export const MIN_CONTRAST = 4.5
/** The glass card: look D's frosted dark (--d-card, rgb(20 24 60 / 0.28)); scripts/audit-style.mjs holds every card to it. */
export const CARD_TINT = { rgb: [20, 24, 60] as const, alpha: 0.28 }
/** The dimmest type on the page: white at this opacity (labels, second lines). */
export const SECOND_TEXT_ALPHA = 0.8
/** Never less veil than this, so the sky reads as a background and not a picture. */
export const SCRIM_MIN = 0.08

/** The palette, each one a token in src/styles/tokens.css. */
export const SKY_PALETTE = {
  night: ['#09264d', '#071d3b', '#05122a'], // --d-night-top/mid/low (--d-night-top is --brand-navy)
  blue: ['#09264d', '#3b4088', '#6c5aa8'], // --d-night-top, --d-nautical, --d-glow-violet
  golden: ['#09264d', '#8e4f7a', '#d98559'], // --d-night-top, --sg-golden-mid, --sg-golden-low
  day: ['#1f4c94', '#2b62ad', '#3a78c0'], // --d-day-top/mid/low
  /* S2.3: the Surf page by day, sky into sea (mockup surf_A.png). */
  ocean: ['#6f86a8', '#2f6487', '#173a57'], // --sg-ocean-top/mid/low
  cloud: ['#3a4458', '#4a5366', '#5f6878'], // --d-cloud-top, --sg-cloud-mid, --d-cloud-low
  rain: ['#222a38', '#2d3544', '#3a4352'], // --d-rain-top, --sg-rain-mid, --d-rain-low
  fog: '#6b7480', // --d-fog-low
  sun: '#ffd54a', // --sun
  glow: '#e8876a', // --d-glow
  cloudNight: '#5f6878', // --d-cloud-low
} as const

export interface SkyGlassIn {
  /** The sun now, degrees: suncalc 2's altitude and azimuth (a compass bearing, from north). */
  sun: { alt: number; az: number }
  /** The moon now (degrees, the same convention); null when not known. */
  moon: { alt: number; az: number; fraction: number } | null
  /** The forecast's WMO weather code for the hour now; null when not known. */
  code: number | null
  /** Cloud cover now, %, the sky word's own (src/core/skyWord.ts); null when not known. */
  cover: number | null
  /** Rain where the spot is, measured now (radar or a station): false says it is dry, whatever the code; null, not known. */
  fallingNow: boolean | null
  /** Fog seen now (G8: src/core/fogRisk.ts fogWords said "Fog now" or "Fog on the beach"). */
  fogSeen: boolean
  /** The wind now: where it comes from, degrees, and its speed, m/s; null when not known. */
  wind: { fromDeg: number | null; mps: number } | null
  /** S2.3: the Surf page; by day the gradient runs from the sky into the sea (SKY_PALETTE.ocean). Every other part of the scene as for any page. */
  ocean?: boolean
}

export interface SkyGlassScene {
  band: SkyBand
  /** Top, middle and foot of the gradient. */
  stops: [string, string, string]
  /** The sun's or the moon's glow: x, y as shares of the frame; null when neither is up. */
  glow: { body: 'sun' | 'moon'; x: number; y: number; colour: string; alpha: number } | null
  stars: { count: number; maxOpacity: number }
  clouds: { count: number; colour: string; alpha: number }
  /** Where the clouds drift, px per second on the screen, the frame facing south: a wind to the west drifts right, to the east left. */
  drift: { dx: number; dy: number }
  precip: { kind: Precip; count: number } | null
  fog: { colour: string; alpha: number } | null
  /** The black veil over everything, 0-1. */
  scrim: number
  /** Something moves (clouds or precip): the renderer animates only then. */
  moving: boolean
}

/* ------------------------------------------------------------ colour maths */

type Rgb = [number, number, number]
export function hexRgb(hex: string): Rgb {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
/** `top` at `alpha` over `under`. */
export const over = (under: Rgb, top: readonly number[], alpha: number): Rgb => [0, 1, 2].map((i) => under[i] * (1 - alpha) + top[i] * alpha) as Rgb
export const mixHex = (a: string, b: string, t: number): string => toHex(over(hexRgb(a), hexRgb(b), t))
/** WCAG relative luminance. */
export function luminance(c: readonly number[]): number {
  const ch = c.map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}
export function contrast(a: readonly number[], b: readonly number[]): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/* ------------------------------------------------------------ the inputs */

/** The WMO code's falling kind; null for none (fog and cloud are not precip). */
export function precipOfCode(code: number | null): Precip | null {
  if (code === null) return null
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 51 && code <= 57) return 'drizzle'
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain'
  return null
}

export function bandOf(sunAlt: number): SkyBand {
  if (sunAlt < NIGHT_SUN_DEG) return 'night'
  if (sunAlt < BLUE_TOP_DEG) return 'blue'
  if (sunAlt < GOLDEN_SUN_DEG) return 'golden'
  return 'day'
}

/* ------------------------------------------------------------ the scene */

export function skyGlassScene(s: SkyGlassIn): SkyGlassScene {
  const band = bandOf(s.sun.alt)
  const cover = s.cover === null ? 0 : Math.max(0, Math.min(1, s.cover / 100))
  const kind = s.fallingNow === false ? null : precipOfCode(s.code)
  const base = s.ocean === true && band === 'day' ? SKY_PALETTE.ocean : SKY_PALETTE[band]
  /* Greyed by the cloud; at golden hour toned down, never replaced (S2.9). Rain greys harder. */
  const greyMax = band === 'golden' ? 0.45 : band === 'night' || band === 'blue' ? 0.4 : 0.85
  const grey = kind === null ? cover * greyMax : Math.max(cover, 0.8) * (band === 'golden' ? 0.6 : 0.9)
  const towards = kind === null ? SKY_PALETTE.cloud : SKY_PALETTE.rain
  const stops = base.map((c, i) => mixHex(c, towards[i], grey)) as [string, string, string]

  /* The glow: the sun from blue hour up, the moon at night; dimmed by the cover. */
  /* As you face south: east (90) on the left, west (270) on the right (src/core/liveSky.ts's moon, the same way). */
  const xOf = (az: number) => Math.max(0.1, Math.min(0.9, 0.5 + Math.sin(((az - 180) * Math.PI) / 180) * 0.42))
  const yOf = (alt: number) => Math.max(0.06, Math.min(0.62, 0.62 - (Math.max(0, alt) / 70) * 0.56))
  let glow: SkyGlassScene['glow'] = null
  if (band !== 'night') {
    const warm = band === 'golden' || band === 'blue'
    const alpha = (warm ? 0.5 : 0.28) * (1 - 0.7 * cover) * (kind === null ? 1 : 0.3)
    glow = { body: 'sun', x: xOf(s.sun.az), y: yOf(s.sun.alt), colour: warm ? SKY_PALETTE.glow : SKY_PALETTE.sun, alpha: Math.round(alpha * 100) / 100 }
  } else if (s.moon !== null && s.moon.alt > 0) {
    const alpha = 0.16 * s.moon.fraction * (1 - cover) * (kind === null ? 1 : 0)
    glow = alpha < 0.01 ? null : { body: 'moon', x: xOf(s.moon.az), y: yOf(s.moon.alt), colour: '#ffffff', alpha: Math.round(alpha * 100) / 100 }
  }

  /* Stars: liveSky's own count and the D1.4 rule (faint, none with rain, snow or fog). */
  const dark = Math.max(0, Math.min(1, (-s.sun.alt - 6) / 12))
  const moonLoss = s.moon !== null && s.moon.alt > 0 ? 0.6 * s.moon.fraction : 0
  const wet = kind !== null || s.fogSeen || s.code === 45 || s.code === 48
  const starCount = band === 'night' && cover * 100 < NIGHT_CLOUDY_PCT && !wet ? Math.round(STAR_MAX * (1 - cover) * dark * (1 - moonLoss)) : 0

  const cloudCount = cover < 0.05 ? 0 : Math.max(1, Math.round(cover * (CLOUD_MAX + 2)))
  const cloudAlpha = band === 'night' ? 0.22 : band === 'blue' ? 0.25 : 0.32

  /* Drift where the wind blows to. A calm or unknown wind barely moves. */
  const mps = s.wind?.mps ?? 0
  const speed = s.wind === null || s.wind.fromDeg === null || mps < CALM_MPS ? 2 : Math.min(28, 3 + mps * 1.6)
  const to = s.wind?.fromDeg == null ? 90 : (s.wind.fromDeg + 180) % 360
  /* The frame faces south, as the glow's: a wind to the east drifts left, to the west right; to the north or south, only the speed shows. */
  const drift = { dx: Math.round(Math.sin(((to - 180) * Math.PI) / 180) * speed * 10) / 10 || Math.round(speed * 0.3 * 10) / 10, dy: 0 }

  const precip = kind === null ? null : { kind, count: kind === 'snow' ? 60 : kind === 'drizzle' ? 45 : s.code !== null && (s.code === 65 || s.code === 82 || s.code >= 95) ? 120 : 80 }
  const fog = s.fogSeen ? { colour: SKY_PALETTE.fog, alpha: 0.5 } : null

  const scene = {
    band,
    stops,
    glow,
    stars: { count: starCount, maxOpacity: STAR_OPACITY_MAX },
    clouds: { count: cloudCount, colour: band === 'night' ? SKY_PALETTE.cloudNight : '#ffffff', alpha: cloudAlpha },
    drift,
    precip,
    fog,
    scrim: 0,
    moving: cloudCount > 0 || precip !== null,
  }
  return { ...scene, scrim: scrimFor(scene) }
}

/* ------------------------------------------------------------ readability */

/**
 * The lightest colour the scene can put behind a word, before the scrim:
 * every gradient stop with a cloud's core over it, the glow at full and the
 * fog veil. Stars (at most STAR_OPACITY_MAX, a pixel or two) and the 1 px
 * streaks are left out: they are never the ground a word sits on.
 */
export function lightestPixel(scene: Pick<SkyGlassScene, 'stops' | 'glow' | 'clouds' | 'fog'>): Rgb {
  const grounds: Rgb[] = scene.stops.map((st) => {
    let c = hexRgb(st)
    if (scene.clouds.count > 0) c = over(c, hexRgb(scene.clouds.colour), scene.clouds.alpha)
    if (scene.glow !== null) c = over(c, hexRgb(scene.glow.colour), scene.glow.alpha)
    if (scene.fog !== null) c = over(c, hexRgb(scene.fog.colour), scene.fog.alpha)
    return c
  })
  return grounds.reduce((a, b) => (luminance(b) > luminance(a) ? b : a))
}

const WHITE = [255, 255, 255] as const
const BLACK = [0, 0, 0] as const
/** White type at `alpha` over a ground. */
export const textOver = (ground: Rgb, alpha: number): Rgb => over(ground, WHITE, alpha)
/** The worst contrast of the page's type with the scene: the sky's own (the header) and a glass card, at full and second-line white. */
export function worstContrast(scene: Pick<SkyGlassScene, 'stops' | 'glow' | 'clouds' | 'fog' | 'scrim'>): { sky: number; card: number } {
  const sky = over(lightestPixel(scene), BLACK, scene.scrim)
  const card = over(sky, CARD_TINT.rgb, CARD_TINT.alpha)
  return {
    sky: Math.min(contrast(textOver(sky, 1), sky), contrast(textOver(sky, SECOND_TEXT_ALPHA), sky)),
    card: Math.min(contrast(textOver(card, 1), card), contrast(textOver(card, SECOND_TEXT_ALPHA), card)),
  }
}

/** The least scrim, in steps of 0.02 from SCRIM_MIN, that holds every word at MIN_CONTRAST on the sky and on a card. */
export function scrimFor(scene: Pick<SkyGlassScene, 'stops' | 'glow' | 'clouds' | 'fog'>): number {
  for (let a = SCRIM_MIN; a <= 0.9; a = Math.round((a + 0.02) * 100) / 100) {
    const w = worstContrast({ ...scene, scrim: a })
    if (w.sky >= MIN_CONTRAST && w.card >= MIN_CONTRAST) return a
  }
  return 0.9
}

/* ------------------------------------------------------------ the six states */

/** The six states the batch names, as inputs (the contact sheet and the test draw these). */
export const SKY_GLASS_STATES: Record<'clear-day' | 'overcast' | 'rain' | 'golden' | 'clear-night' | 'fog', SkyGlassIn> = {
  'clear-day': { sun: { alt: 45, az: 190 }, moon: null, code: 0, cover: 5, fallingNow: null, fogSeen: false, wind: { fromDeg: 225, mps: 4 } },
  overcast: { sun: { alt: 30, az: 160 }, moon: null, code: 3, cover: 100, fallingNow: null, fogSeen: false, wind: { fromDeg: 45, mps: 7 } },
  rain: { sun: { alt: 25, az: 210 }, moon: null, code: 63, cover: 100, fallingNow: true, fogSeen: false, wind: { fromDeg: 180, mps: 9 } },
  golden: { sun: { alt: 2, az: 242 }, moon: null, code: 1, cover: 25, fallingNow: null, fogSeen: false, wind: { fromDeg: 270, mps: 3 } },
  'clear-night': { sun: { alt: -35, az: 340 }, moon: { alt: 30, az: 140, fraction: 0.3 }, code: 0, cover: 0, fallingNow: null, fogSeen: false, wind: { fromDeg: 0, mps: 2 } },
  fog: { sun: { alt: 12, az: 120 }, moon: null, code: 45, cover: 100, fallingNow: null, fogSeen: true, wind: { fromDeg: 90, mps: 1 } },
}

/*
 * WHEN THE SKY MOVES (SIMPLE-8, the W1 gesture strikes). The drawing animates
 * only while someone can see it: never under Reduce Motion, on a low-power
 * phone, or when an audit asks for a still frame (src/lib/liveSkySetting.ts
 * STILL_KEY); and paused while the tab is hidden, while the canvas is off the
 * screen, or while something covers it (the map, a sheet, another page).
 * Measured before: the Sky Glass home kept animating with nothing looking,
 * at about twice the main-thread time of the home without it.
 */
export type SkyMotion = 'on' | 'paused' | 'static'
export interface SkyMotionIn {
  moving: boolean
  reduceMotion: boolean
  lowPower: boolean
  still: boolean
  hidden: boolean
  onScreen: boolean
  covered: boolean
}
export function skyMotionState(i: SkyMotionIn): SkyMotion {
  if (!i.moving || i.reduceMotion || i.lowPower || i.still) return 'static'
  if (i.hidden || !i.onScreen || i.covered) return 'paused'
  return 'on'
}

/* ------------------------------------------------------------ the cloud */

/*
 * ONE SOFT CLOUD, AS PIXELS (SIMPLE-8b, 1.10; 9 Dec 4:33 PM: "the moving sky
 * shows hard horizontal bands and blocky edges", home and Weather page).
 *
 * The cause, from the old sprite's own arithmetic (src/components/SkyGlass.tsx
 * before this): a canvas `2s × s`, a radial gradient of radius s centred at
 * (s, s/2), drawn under setTransform(1, 0, 0, 0.5, 0, s/4), and filled over
 * (0, 0, 2s, 2s). The transform's offset put the fill's top at y = s/4, so the
 * ellipse (top at y = 0) was cut along that row at 55% of its alpha: every
 * cloud carried a hard straight top edge as wide as the sprite, the bands,
 * and its upper corners squared off, the blocks.
 *
 * Now the sprite is computed here, every pixel, and drawn as it is: an
 * ellipse filling the frame, alpha * (1 - d²)² with d the elliptical
 * distance from the centre, so it falls to 0 at the rim with no slope left
 * (nothing to see as an edge) and no two neighbouring pixels differ by more
 * than the falloff's steepest step (tests/skyGlassCloud.test.ts). The core is
 * `alpha` at full, as lightestPixel reads it.
 */
export function cloudFalloff(d: number): number {
  if (d >= 1) return 0
  const k = 1 - d * d
  return k * k
}

/** The cloud sprite, `2 * size` wide and `size` tall, RGBA (not premultiplied), for putImageData. */
export function cloudSpritePixels(colour: string, alpha: number, size: number): { width: number; height: number; data: Uint8ClampedArray } {
  const width = Math.max(2, Math.round(size * 2))
  const height = Math.max(1, Math.round(size))
  const [r, g, b] = hexRgb(colour)
  const data = new Uint8ClampedArray(width * height * 4)
  const rx = width / 2
  const ry = height / 2
  for (let y = 0; y < height; y += 1) {
    const dy = (y + 0.5 - ry) / ry
    for (let x = 0; x < width; x += 1) {
      const dx = (x + 0.5 - rx) / rx
      const i = (y * width + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = Math.round(255 * alpha * cloudFalloff(Math.sqrt(dx * dx + dy * dy)))
    }
  }
  return { width, height, data }
}

/*
 * THE FOOT (SIMPLE-8b, 1.10; 9 Dec: "a different-coloured band under the app
 * at the bottom, behind the home indicator, on every home mode"). The page
 * under the canvas (html, body) was painted the home's own ground
 * (src/styles/look-d.css, html:has(.home--night) …: --d-night-low and the
 * like), not the drawn sky's foot, which is the gradient's last stop under
 * the fog veil and the scrim. Wherever the canvas does not reach (the home
 * indicator's band in the installed app) that other colour showed. The
 * renderer paints the page this colour, the canvas's own bottom row.
 */
export function skyFoot(scene: Pick<SkyGlassScene, 'stops' | 'glow' | 'fog' | 'scrim'>, w: number, h: number): string {
  let base: Rgb = hexRgb(scene.stops[2])
  /* The glow as the renderer draws it (a radial gradient, alpha to 0 at its radius), read at the foot's middle. */
  if (scene.glow !== null) {
    const r = Math.max(w, h) * (scene.glow.body === 'sun' ? 0.55 : 0.3)
    const d = Math.hypot((0.5 - scene.glow.x) * w, (1 - scene.glow.y) * h)
    const a = scene.glow.alpha * Math.max(0, 1 - d / r)
    if (a > 0) base = over(base, hexRgb(scene.glow.colour), a)
  }
  const fogged = scene.fog === null ? base : over(base, hexRgb(scene.fog.colour), scene.fog.alpha)
  return toHex(over(fogged, [0, 0, 0], scene.scrim))
}
