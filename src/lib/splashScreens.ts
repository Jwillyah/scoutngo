/*
 * THE iPHONE LAUNCH IMAGES (Batch SIMPLE-5, C3). iOS shows one of these, by an
 * exact media query on the screen's size and pixel ratio, from the Home
 * Screen icon's tap until the page draws; with none it shows white. The
 * image is the app's mark on the dark navy and nothing else: no animation, no
 * words. Android needs no image: its splash is the manifest's
 * background_color behind the 512 px icon (public/manifest.json).
 *
 * ONE LIST, three readers: scripts/make-splash.mjs draws each image,
 * index.html carries each link (printed by that script), and
 * tests/androidSplash.test.ts holds the three to one another. Portrait only:
 * a launch in landscape shows no image (iOS finds no match) and the page's
 * own navy first paint, which is the same colour.
 */
export interface Splash {
  /** The screen in CSS points, the device pixel ratio, and the phones that share it. */
  w: number
  h: number
  ratio: 2 | 3
  phones: string
}

export const SPLASHES: readonly Splash[] = [
  { w: 440, h: 956, ratio: 3, phones: 'iPhone 16 Pro Max' },
  { w: 430, h: 932, ratio: 3, phones: 'iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus' },
  { w: 402, h: 874, ratio: 3, phones: 'iPhone 16 Pro' },
  { w: 393, h: 852, ratio: 3, phones: 'iPhone 14 Pro, 15, 15 Pro, 16' },
  { w: 428, h: 926, ratio: 3, phones: 'iPhone 12 Pro Max, 13 Pro Max, 14 Plus' },
  { w: 390, h: 844, ratio: 3, phones: 'iPhone 12, 12 Pro, 13, 13 Pro, 14' },
  { w: 375, h: 812, ratio: 3, phones: 'iPhone X, XS, 11 Pro, 12 mini, 13 mini' },
  { w: 414, h: 896, ratio: 3, phones: 'iPhone XS Max, 11 Pro Max' },
  { w: 414, h: 896, ratio: 2, phones: 'iPhone XR, 11' },
  { w: 375, h: 667, ratio: 2, phones: 'iPhone 6, 7, 8, SE (2nd and 3rd gen)' },
]

export const splashFile = (s: Splash): string => `/splash/ios-${s.w * s.ratio}x${s.h * s.ratio}.png`

export const splashMedia = (s: Splash): string => `(device-width: ${s.w}px) and (device-height: ${s.h}px) and (-webkit-device-pixel-ratio: ${s.ratio}) and (orientation: portrait)`

export const splashLink = (s: Splash): string => `<link rel="apple-touch-startup-image" media="${splashMedia(s)}" href="${splashFile(s)}" />`
