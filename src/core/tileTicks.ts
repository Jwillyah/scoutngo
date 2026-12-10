/*
 * THE HOME TILES' PICTURE WORDS NEVER SIT ON EACH OTHER OR OFF THE EDGE
 * (Batch SIMPLE-4, Section 5.7; field, 30 Nov: the Fish tile's "now" on its
 * "12:01p", the Drone tile's "limit 23" cut off at the top). The arithmetic
 * of where each word goes; src/components/HomePics.tsx only draws it.
 *
 *   ticks   the words under a picture, each at its x. A word's box is its
 *           width at TICK_CHAR_PX a character on the narrowest tile row
 *           (TICK_ROW_PX). Kept left to right, "now" first and always: a
 *           word that would touch the one before it moves right just clear
 *           of it, as long as it stays within TICK_SLIDE of its own x and
 *           inside the row; else it goes (the later of two goes, as on the
 *           home charts, src/core/chartLabels.ts). A word is never squeezed.
 *   limit   the drone's dashed limit line's words: above the line when the
 *           line is in the lower half of the drawing, under it in the upper
 *           half, so the words are always on the side with room. The CSS
 *           clamps the box inside the drawing either way.
 */

export interface TickIn {
  x: number
  text: string
  tone?: string
}

export interface TickPlaced<T extends TickIn = TickIn> {
  tick: T
  /** The left edge of the word's box, a share of the row, 0 to 1. */
  left: number
}

/** The narrowest picture row the words must fit: a 390 px phone's half-width tile less its padding. */
export const TICK_ROW_PX = 140
/** --text-xs (12 px) figures and lower case, with the backing's 2 px each side, measured wide. */
export const TICK_CHAR_PX = 7
export const TICK_PAD_PX = 4
/** The least room between two words. */
export const TICK_GAP_PX = 4
/** How far a word may move from its mark before it is dropped instead: a quarter of the row. */
export const TICK_SLIDE = 0.25

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/** A word's width, as a share of the row. */
export const tickWidth = (text: string, rowPx = TICK_ROW_PX): number => (text.length * TICK_CHAR_PX + TICK_PAD_PX) / rowPx

/** Where each word goes; a word that cannot fit is left out. In x order; "now" (tone 'now') is never dropped. */
export function placeTicks<T extends TickIn>(ticks: readonly T[], rowPx = TICK_ROW_PX): TickPlaced<T>[] {
  const gap = TICK_GAP_PX / rowPx
  const order = ticks.map((t, i) => ({ t, i, x: clamp01(t.x), w: tickWidth(t.text, rowPx) })).sort((a, b) => a.x - b.x || (a.t.tone === 'now' ? -1 : b.t.tone === 'now' ? 1 : a.i - b.i))
  /* "now" first, at its own place: the rest give way to it. */
  const fixed = order.filter((o) => o.t.tone === 'now')
  const placed: { t: T; left: number; w: number }[] = []
  const natural = (o: (typeof order)[number]) => Math.max(0, Math.min(1 - o.w, o.x - o.w / 2))
  for (const o of fixed) placed.push({ t: o.t, left: natural(o), w: o.w })
  const hits = (left: number, w: number) => placed.some((p) => left < p.left + p.w + gap && p.left < left + w + gap)
  for (const o of order) {
    if (o.t.tone === 'now') continue
    let left = natural(o)
    if (o.w > 1) continue
    if (hits(left, o.w)) {
      /* Right, just clear of what it touches, then left; the nearest that hits nothing and stays near its mark. */
      const tries = placed.flatMap((p) => [p.left + p.w + gap, p.left - o.w - gap]).filter((l) => l >= 0 && l + o.w <= 1 && Math.abs(l + o.w / 2 - o.x) <= TICK_SLIDE + o.w / 2 && !hits(l, o.w)).sort((a, b) => Math.abs(a - left) - Math.abs(b - left))
      if (tries.length === 0) continue
      left = tries[0]
    }
    placed.push({ t: o.t, left, w: o.w })
  }
  return placed.sort((a, b) => a.left - b.left).map((p) => ({ tick: p.t, left: p.left }))
}

/** Two placed words share any of the row (with TICK_GAP_PX between them). For the tests and the audit. */
export function ticksOverlap(placed: readonly TickPlaced[], rowPx = TICK_ROW_PX): boolean {
  const gap = TICK_GAP_PX / rowPx
  return placed.some((a, i) => placed.some((b, j) => j > i && a.left < b.left + tickWidth(b.tick.text, rowPx) + gap && b.left < a.left + tickWidth(a.tick.text, rowPx) + gap))
}

/** The limit line's words: 'above' the line in the drawing's lower half, 'below' it in the upper half; `share` the line's height, 0 bottom to 1 top. Not drawn since SIMPLE-8 (9 Dec): inside the drawing the words covered the tallest bars, and they went to the row above it (src/components/HomePics.tsx BarsPic); kept for a chart with room beside its line. */
export function limitLabelSide(share: number): 'above' | 'below' {
  return clamp01(share) <= 0.5 ? 'above' : 'below'
}
