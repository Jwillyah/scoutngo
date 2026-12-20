import { BETTER_FROM_KM, distanceWords, type RadiusMi, type RankedSpot } from '../core/bestSky.ts'
import { bestSkyIcs, bestSkyIcsFilename, remindAt } from '../core/bestSkyIcs.ts'
import { distanceMeters, type LatLon } from '../core/geo.ts'
import { formatClock } from '../core/timezone.ts'
import { saveText } from '../lib/saveText.ts'
import '../styles/bestsky-list.css'
import type { BestSky, BestSkyEvent } from '../lib/useBestSky.ts'
import { BEST_WORD, clockSpan, gridSummary, radiusWords } from '../core/bestSkyWords.ts'
import { CallPill, RadiusChips, WordPill } from './bestSkyBits.tsx'
import { colorMapWords, remindShown, type OneSkyCall } from '../core/oneSkyCall.ts'
import { SpotMark } from './SpotMark.tsx'

/*
 * PAGE 2 · THE LIST (Batch BEST SKY, Section 4; board BestSky_Card). "Best
 * 6 mi NW", what the grid says in a line, three ranked spots (name ·
 * distance · facing · why), where you are, and the two buttons: the map at
 * the spot and the colour's time; a reminder file made on the phone.
 */
export function BestSkyList({ venue, placeName, radius, sky, top, call, miles, timeZone, now, chosen, onPick, onRadius, onShowOnMap }: { venue: LatLon; now: Date; placeName: string; radius: RadiusMi; sky: BestSky; top: RankedSpot[]; call: OneSkyCall; miles: boolean; timeZone: string; chosen: RankedSpot | null; onPick: (id: string) => void; onRadius: (r: RadiusMi) => void; onShowOnMap: (at: LatLon, when: Date) => void }) {
  const ev = sky.event
  /* SIMPLE-8c, 8: the one sky call here (src/core/oneSkyCall.ts): the map's words, the same selector. */
  const said = colorMapWords(call, top, sky.here === null ? null : BEST_WORD[sky.here.word], radius, miles)
  const best = said.best
  return (
    <section className="bsky__page" aria-label="List">
      <p className="bsky__event">{ev === null ? '' : `${ev.kind === 'sunset' ? 'Sunset' : 'Sunrise'} ${formatClock(ev.at, timeZone)} · color ${clockSpan(ev.colorFrom, ev.colorTo, timeZone)}`}</p>
      <p className="bsky__big" data-bsky-best>
        {best === null ? (sky.status === 'loading' ? '…' : call.word === null ? 'Flat to a little anywhere' : `${call.word} here`) : distanceMeters(venue, best.spot.at) / 1000 < BETTER_FROM_KM ? 'Best right here' : `Best ${distanceWords(venue, best.spot.at, miles)}`}
      </p>
      <p className="bsky__sum">{gridSummary(sky.ranked, sky.station ?? null)}</p>
      <RadiusChips radius={radius} miles={miles} onRadius={onRadius} />
      <div className="bsky__list">
        <p className="bsky__label">Best within {radiusWords(radius, miles)}</p>
        <ol className="bsky__rows">
          {top.map((r, i) => (
            <li key={r.spot.id}>
              <button type="button" className="bsky__row" data-bsky-rank={i + 1} onClick={() => onPick(r.spot.id)}>
                <span className={`bsky__n${i === 0 ? ' bsky__n--first' : ''}`}>{i + 1}</span>
                <span className="bsky__rtext">
                  <span className="bsky__rname">{r.spot.name}</span>
                  <span className="bsky__rline">
                    {distanceWords(venue, r.spot.at, miles)} · {r.view} · {r.why[0]}
                  </span>
                </span>
                <WordPill word={r.word} />
              </button>
            </li>
          ))}
          <li>
            <div className="bsky__row bsky__row--here">
              {/* SIMPLE-8d-1b 3.1: one mark for you on every page, the map's dot and ring (src/components/SpotMark.tsx), not a blue ring of its own. */}
              <svg className="bsky__n bsky__n--here" viewBox="-16 -16 32 32" aria-hidden="true">
                <SpotMark x={0} y={0} className="bsky__you" />
              </svg>
              <span className="bsky__rtext">
                <span className="bsky__rname">Where you are · {placeName}</span>
                <span className="bsky__rline">{sky.here === null ? '—' : sky.here.why.join(' · ')}</span>
              </span>
              {/* SIMPLE-8c, 8: the call's word where you are; the grid's only with no call. */}
              {call.step !== null ? <CallPill call={call} /> : sky.here === null ? null : <WordPill word={sky.here.word} />}
            </div>
          </li>
        </ol>
      </div>
      <BestSkyActions sky={sky} chosen={chosen} call={call} timeZone={timeZone} now={now} onShowOnMap={onShowOnMap} />
    </section>
  )
}

/** "Show on map" and "Remind me 4:30", under the list and the spot. */
export function BestSkyActions({ sky, chosen, call, timeZone, now, onShowOnMap }: { sky: BestSky; chosen: RankedSpot | null; call: OneSkyCall; timeZone: string; now: Date; onShowOnMap: (at: LatLon, when: Date) => void }) {
  const ev = sky.event
  const ready = chosen !== null && ev !== null
  return (
    <div className="bsky__actions">
      <button type="button" className="bsky__btn bsky__btn--main" disabled={!ready} onClick={() => ready && onShowOnMap(chosen.spot.at, ev.peak)}>
        Show on map
      </button>
      {/* SIMPLE-8d-1, 3.5: no reminder for a Flat call (src/core/oneSkyCall.ts remindShown). */}
      {!ready || !remindShown(call) || remindAt(ev.setUp).getTime() <= now.getTime() ? null : (
        <button type="button" className="bsky__btn bsky__btn--glass" data-bsky-remind onClick={() => remind(ev, chosen)}>
          Remind me {formatClock(remindAt(ev.setUp), timeZone)}
        </button>
      )}
    </div>
  )
}

function remind(ev: BestSkyEvent, r: RankedSpot): void {
  const input = { kind: ev.kind, spotName: r.spot.name, word: BEST_WORD[r.word], setUp: ev.setUp, colorFrom: ev.colorFrom, colorTo: ev.colorTo, stamp: new Date() }
  saveText(bestSkyIcs(input), 'text/calendar;charset=utf-8', bestSkyIcsFilename(input))
}
