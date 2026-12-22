import { SURF_QUALITY_STEPS, type QualityTone } from './surfWeekRows.ts'

/*
 * THE SURF TILE'S KEY (SIMPLE-8d-2, 5, 14 Dec: "the surf bars get a key").
 * The home's Surf bars are coloured by each hour's quality step (src/styles/
 * surf-quality.css) and nothing on the tile said which colour was which. The
 * key names the steps the bars show, lowest first, each once, with the Surf
 * page legend's own words (SURF_QUALITY_STEPS): one name for one thing. An
 * hour with no call ('none') is a plain bar and has no key.
 */
export function surfBarsKey(tones: readonly (QualityTone | undefined)[]): { step: number; word: string }[] {
  const steps = new Set<number>()
  for (const t of tones) if (t !== undefined && t !== 'none') steps.add(Number(t.slice(1)))
  return SURF_QUALITY_STEPS.filter((s) => steps.has(s.step)).map((s) => ({ step: s.step, word: s.word }))
}
