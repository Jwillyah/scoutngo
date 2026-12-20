/*
 * WHAT DONE DOES ON THE PLANNER (SIMPLE-8d-1b, 2). Its own small file so the
 * shell can ask it without pulling in the suggester, which is a download of
 * its own (src/lib/suggestRun.ts).
 */
/**
 * DONE RUNS SUGGEST (SIMPLE-8d-1b, 2) unless the shooter placed a position by
 * hand: those are theirs, and Suggest replaces the list. An empty plan, or one
 * Suggest made for an older Where/When, is worked out again.
 */
export function doneSuggests(positions: readonly { origin: 'suggested' | 'manual' }[]): boolean {
  return positions.every((p) => p.origin === 'suggested')
}
