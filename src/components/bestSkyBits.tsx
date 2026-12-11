import { RADII_MI, type ColorWord, type RadiusMi } from '../core/bestSky.ts'
import { BEST_WORD, radiusWords } from '../core/bestSkyWords.ts'
import type { OneSkyCall } from '../core/oneSkyCall.ts'

/*
 * WHERE'S THE COLOR? THE PIECES ALL THREE PAGES SHARE (Batch BEST SKY,
 * Sections 3-5): the word on a scale and the radius, which is one choice for
 * the three pages.
 */

export function WordPill({ word }: { word: ColorWord }) {
  return <span className={`bsky__pill bsky__pill--${word.toLowerCase()}`}>{BEST_WORD[word]}</span>
}

/** SIMPLE-8c, 8: the one sky call's word where you are (src/core/oneSkyCall.ts), in the pill's colours by its step: 4-5 as Good, 3 as Some color. */
export function CallPill({ call }: { call: OneSkyCall }) {
  if (call.step === null || call.word === null) return null
  const tone = call.step >= 4 ? 'likely' : call.step === 3 ? 'possible' : 'little'
  return (
    <span className={`bsky__pill bsky__pill--${tone}`} data-call-pill={call.step}>
      {call.word}
    </span>
  )
}

export function RadiusChips({ radius, miles, onRadius }: { radius: RadiusMi; miles: boolean; onRadius: (r: RadiusMi) => void }) {
  return (
    <div className="bsky__radii" role="radiogroup" aria-label="Within">
      {RADII_MI.map((r) => (
        <button key={r} type="button" role="radio" aria-checked={r === radius} className={`bsky__radius${r === radius ? ' bsky__radius--on' : ''}`} onClick={() => onRadius(r)}>
          {radiusWords(r, miles)}
        </button>
      ))}
    </div>
  )
}
