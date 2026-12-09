/*
 * THE ONE TIDE LOOK (SIMPLE-8, 3.2: "techy, not kindergarten"). Every tide
 * drawing (the Surf page's chart, the Tide page, Fish, the home Tide tile)
 * draws the water as a thin line over a faint fade, not a bold fill: the
 * line's weight and the fade are here and in src/styles/tapin.css
 * (.tcurve__fade*), so a redesign of one screen (4.10) carries them.
 *
 *   line   1.75 px (.tcurve__line, .hpic__tideline; the strip under bars keeps 2)
 *   fade   the tide colour from TIDE_FADE_TOP (15 %) at the curve's top to
 *          nothing at the plot's bottom, top to bottom of the area's box
 */
export const TIDE_FADE_TOP = 0.15

/** The fade's gradient, for the area path's `fill="url(#id)"`; `id` from useId (no colons). */
export function TideFade({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1" data-tide-fade>
        <stop offset="0" className="tcurve__fadetop" stopOpacity={TIDE_FADE_TOP} />
        <stop offset="1" className="tcurve__fadebottom" stopOpacity={0} />
      </linearGradient>
    </defs>
  )
}
