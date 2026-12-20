/*
 * THE SPOT'S MARK, ONE SHAPE (SIMPLE-8c, 8; 11 Dec: "Color tonight map still
 * uses the old square marker"). The planner got the Weather map's dot and ring
 * in SIMPLE-8b 1.2 (src/styles/app.css .pin--venue::before, an HTML mark);
 * Color tonight's map is an SVG (src/components/BestSkyMap.tsx), where that
 * CSS cannot draw, so the shape is held here once and the SVG draws these
 * numbers. src/components/spotMark.test.tsx holds .pin--venue::before to them,
 * so the two cannot drift apart.
 */
export const SPOT_MARK = {
  /** The ring's outer size, px. */
  size: 26,
  /** The white ring's width. */
  border: 3,
  /** The ring's corner radius (outer): half the size, a round ring (SIMPLE-8c, 1.3 made the planner's ring round). */
  radius: 13,
  /** The white dot's radius. */
  dot: 2.5,
  /** The thin dark edge outside the ring. */
  edge: 2,
} as const

/** The SVG's three pieces round (0, 0): the dark edge, the white ring (each a rect on its stroke's centre line) and the dot. */
export function spotMarkSvg(m: typeof SPOT_MARK = SPOT_MARK) {
  const half = m.size / 2
  const ringC = half - m.border / 2
  const edgeC = half + m.edge / 2
  return {
    edge: { x: -edgeC, y: -edgeC, w: edgeC * 2, rx: m.radius + m.edge / 2, stroke: m.edge },
    ring: { x: -ringC, y: -ringC, w: ringC * 2, rx: m.radius - m.border / 2, stroke: m.border },
    dot: { r: m.dot },
  }
}

/** A label's left edge (text-anchor start) beside the mark centred at `cx`, drawn at `scale`: past its outer rim plus `gap`, so the word never sits under it. */
export function markLabelX(cx: number, scale: number, gap = 4, m: typeof SPOT_MARK = SPOT_MARK): number {
  const e = spotMarkSvg(m).edge
  return cx + (e.x + e.w + e.stroke / 2) * scale + gap
}
