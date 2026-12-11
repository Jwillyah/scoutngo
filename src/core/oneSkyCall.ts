/*
 * ONE SKY COLOR CALL FOR THE EVENING (SIMPLE-8c, 8; 11 Dec 7:46 AM). The home's
 * Sky tile said "Some color ●●●○○" while Color tonight's map, open at the same
 * time, said "Flat to a little anywhere within 60 mi". Two sources for one
 * fact (docs/failure-modes.md, A):
 *
 *   the tile, the Sky page   the one sky call per event (src/lib/useSkyCalls.ts),
 *                            its step by src/core/skyStep.ts skyStep(read)
 *   Color tonight            its grid's own score bands (src/core/bestSky.ts
 *                            scoreGrid: Likely from 0.5, Possible from 0.25,
 *                            else Little, said "Flat to a little"), at the spot
 *                            AND as the "nothing anywhere" headline
 *
 * Now the colour where you are is the call's, and only the call's, on every
 * screen: `oneSkyCall` is the one selector the three read. Color tonight keeps
 * its grid for what only it knows, WHERE: the wash and the ranked spots. It
 * names a spot "Best" only when the grid puts that spot at the call's step or
 * above (src/core/colorTonightLines.ts BEST_STEP), and with no such spot it
 * says the call here, never a word of its own: "Some color here ●●●○○ · no
 * better spot within 60 mi". No call: the grid's own words, as before.
 */
import { radiusWords } from './bestSkyWords.ts'
import type { RadiusMi, RankedSpot } from './bestSky.ts'
import { BEST_STEP } from './colorTonightLines.ts'
import { skyStep, stepDots, stepWord, type SkyStep, type StepEvidence } from './skyStep.ts'

export interface OneSkyCall {
  /** 1-5, or null: no call, a dash, "the forecast did not say". */
  step: SkyStep | null
  /** "Some color"; null with no call. */
  word: string | null
  /** "●●●○○"; null with no call. */
  dots: string | null
}

/** THE selector: the evening's colour where you are, from the one sky call's read. */
export function oneSkyCall(read: StepEvidence | null | undefined): OneSkyCall {
  const step = skyStep(read)
  return { step, word: stepWord(step), dots: step === null ? null : stepDots(step) }
}

/** A sky call within this of Color tonight's event speaks for it (the half hour the Sky page and the home already use). */
export const SAME_EVENT_MS = 30 * 60_000

/** The call's read for Color tonight's event: the one call of that kind, when its event is the same one; else null. */
export function readForEvent<R>(calls: { sunrise: { event: Date; read: R | null } | null; sunset: { event: Date; read: R | null } | null }, ev: { kind: 'sunrise' | 'sunset'; at: Date } | null): R | null {
  if (ev === null) return null
  const c = calls[ev.kind]
  if (c === null || Math.abs(c.event.getTime() - ev.at.getTime()) > SAME_EVENT_MS) return null
  return c.read
}

export interface ColorMapWords {
  /** The spot the map names "Best", or null. */
  best: RankedSpot | null
  /** The sheet's line when there is no Best: the call here, or (no call) the grid's own words. */
  none: string
  /** The "You" label's word, lower case: "some color here". */
  you: string | null
}

/**
 * What Color tonight says, given the one call here. `ranked`: the grid's
 * spots, best first (src/core/bestSky.ts rankSpots). `here`: the grid's own
 * word at the spot, said only when there is no call.
 */
export function colorMapWords(call: OneSkyCall, ranked: readonly RankedSpot[], hereGridWord: string | null, radius: RadiusMi, miles: boolean): ColorMapWords {
  const lit = ranked.filter((r) => r.word !== 'Little')
  const best = call.step === null ? (lit[0] ?? null) : (lit.find((r) => BEST_STEP[r.word] >= (call.step as SkyStep)) ?? null)
  const within = radiusWords(radius, miles)
  const none = call.word === null || call.dots === null ? `Flat to a little anywhere within ${within}` : `${call.word} here ${call.dots} · no better spot within ${within}`
  const you = call.word !== null ? `${call.word.toLowerCase()} here` : hereGridWord === null ? null : `${hereGridWord.toLowerCase()} here`
  return { best, none, you }
}

/** The ranked spots the map pins: those the map may call Best or better, at most three. */
export function colorMapTop(call: OneSkyCall, ranked: readonly RankedSpot[]): RankedSpot[] {
  const lit = ranked.filter((r) => r.word !== 'Little')
  return (call.step === null ? lit : lit.filter((r) => BEST_STEP[r.word] >= (call.step as SkyStep))).slice(0, 3)
}

