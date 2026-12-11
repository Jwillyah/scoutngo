/*
 * AN HOUR LABEL IS WHOLE OR NOT AT ALL (SIMPLE-8b, 1.2). The labels slide with
 * the strip and the strip's edge cut them: "AM" at the left end, "1 P" at the
 * right. One is shown only while all of it is inside the strip, with this
 * much room either side; the tick under it stays. The width is the label's
 * at the strip's 12 px tabular figures, overestimated so it never cuts.
 */
export const LABEL_EDGE_PX = 2
export const labelHalfWidth = (label: string): number => label.length * 3.8 + 1
/** Whether a label centred at `x` (the strip's own pixels, after the slide) fits whole in a strip `width` wide. */
export function labelFits(x: number, label: string, width: number): boolean {
  const half = labelHalfWidth(label)
  return x - half >= LABEL_EDGE_PX && x + half <= width - LABEL_EDGE_PX
}
