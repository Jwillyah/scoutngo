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
import type { RadiusMi, RankedSpot, ScoredPoint } from './bestSky.ts'
import { distanceMeters } from './geo.ts'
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

/*
 * ONE COLOR WINDOW (SIMPLE-8d-1, 3.6; 8d-1b 3.1). Color tonight's three pages
 * said "color 4:43–5:05" from the sun's clock (src/lib/useBestSky.ts
 * nextColorEvent: 6 min before sunset to 16 after) while the Sky page said
 * the call's window, worked out from the lit layers (src/core/fireOutlook.ts
 * lookWindow). Now the call's window, when the call has one, is the event's
 * on every page; set up and peak go with it. No window in the call: the
 * sun's clock, as before.
 */
export function colorEvent<E extends { colorFrom: Date; colorTo: Date; setUp: Date; peak: Date }>(ev: E, read: { colorFrom?: Date | null; colorTo?: Date | null; setUp?: Date | null; peak?: Date | null } | null | undefined): E {
  if (read?.colorFrom == null || read.colorTo == null) return ev
  const from = read.colorFrom
  const to = read.colorTo
  const peak = read.peak != null && read.peak >= from && read.peak <= to ? read.peak : ev.peak >= from && ev.peak <= to ? ev.peak : new Date((from.getTime() + to.getTime()) / 2)
  return { ...ev, colorFrom: from, colorTo: to, setUp: read.setUp ?? new Date(from.getTime() - 10 * 60_000), peak }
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


/*
 * PAGE 3 AGREES WITH PAGE 2 (SIMPLE-8d-1, 3.1; docs/design/found-2026-12-14.md
 * 11). Page 2 said "Flat here · no better spot within 15 mi" while page 3
 * promoted Lynnhaven Inlet "Flat to a little": the page fell back to the
 * grid's first spot (src/components/BestSkyPage.tsx `?? sky.ranked[0]`) when
 * the map named none. Page 3's spot is now one the map names, or none, and
 * then it says NO_SPOT_WORDS.
 */
export function colorMapChosen(top: readonly RankedSpot[], picked: string | null): RankedSpot | null {
  return top.find((r) => r.spot.id === picked) ?? top[0] ?? null
}

/** Page 3 with no spot the map names: "No spot worth driving to tonight". */
export const noSpotWords = (when: string): string => `No spot worth driving to ${when}`

/** SIMPLE-8d-1, 3.5 (found-2026-12-14 12): "Remind me 4:23 PM" is not offered on a Flat call. */
export const remindShown = (call: OneSkyCall): boolean => call.step !== 1

/** The pink wash reaches this far round a spot the map names. */
export const WASH_NAMED_KM = 8

/*
 * THE PINK WASH (SIMPLE-8d-1, 3.1). The map washed every grid point the grid
 * called Possible or better, so a Flat call here sat under pink patches no
 * spot was named for. With a call: only Possible-or-better points that score
 * higher than the call here (BEST_STEP above its step), and only round a spot the map names
 * that scores higher too. No call: the grid's own wash, as before.
 */
export function colorMapWash(call: OneSkyCall, grid: readonly ScoredPoint[], top: readonly RankedSpot[]): ScoredPoint[] {
  if (call.step === null) return [...grid]
  const here = call.step
  /* Little (1-2) is never pink, as before (src/core/bestSkyView.ts washSpots: Possible and up). */
  const above = (w: RankedSpot['word']) => w !== 'Little' && BEST_STEP[w] > here
  const named = top.filter((r) => above(r.word))
  if (named.length === 0) return []
  return grid.filter((g) => above(g.word) && named.some((r) => distanceMeters(g, r.spot.at) / 1000 <= WASH_NAMED_KM))
}

/*
 * THE CALENDAR READS THE CALL (SIMPLE-8d-1, 3.1). The calendar marks a day's
 * colour from its own cloud rule (src/core/calendarMonth.ts colourAt) and
 * said "Some color" or "Flat to a little" from that mark, while the home
 * said the call. For the sunrise and the sunset the one sky call speaks for
 * (its event on that date), the day card says the call's word and the mark
 * is the call's: Some color (3) or better. Other days keep the cloud rule.
 */
export const CAL_MARK_STEP: SkyStep = 3

export interface CalendarCallIn {
  /** The event the call is for, and its read (src/lib/useSkyCalls.ts). */
  event: Date
  read: StepEvidence | null
}

/** The call for this date and event, when the one call speaks for it; null otherwise. */
function callOn(call: CalendarCallIn | null, date: string, dayOf: (t: Date) => string): OneSkyCall | null {
  if (call === null || dayOf(call.event) !== date) return null
  const one = oneSkyCall(call.read)
  return one.step === null ? null : one
}

/** The day's colour mark: the call's when it speaks for that event, else the calendar's own. */
export function calendarMarked(own: boolean, call: CalendarCallIn | null, date: string, dayOf: (t: Date) => string): boolean {
  const one = callOn(call, date, dayOf)
  return one === null ? own : (one.step as SkyStep) >= CAL_MARK_STEP
}

/** The day card's words: the call's word when it speaks for that event; else "Some color" or "Flat to a little" from the mark; null past the forecast. */
export function calendarWord(forecast: boolean, own: boolean, call: CalendarCallIn | null, date: string, dayOf: (t: Date) => string): string | null {
  if (!forecast) return null
  const one = callOn(call, date, dayOf)
  return one !== null ? (one.word as string) : own ? 'Some color' : 'Flat to a little'
}
