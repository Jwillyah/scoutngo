import '../styles/weather-glass.css'
import '../styles/bestsky.css'
import '../styles/sky-glass.css'
import { useState, type ReactNode } from 'react'
import type { LatLon } from '../core/geo.ts'
import type { LightBar } from '../core/skyLightBar.ts'
import { eventToLog } from '../core/skyFire.ts'
import { distanceWords, type RadiusMi } from '../core/bestSky.ts'
import { OUTCOME_OF_RATING, RATING_LABEL, RATINGS, readFireLog, withEntry, writeFireLog, type FireEntry, type SkyRating } from '../lib/fireLog.ts'
import { useKeptBestSkyFull } from '../lib/bestSkyKept.ts'
import { BestSkyMap } from './BestSkyMap.tsx'
import { DEFAULT_RADIUS, useBestSky, type BestSky } from '../lib/useBestSky.ts'
import { WordPill } from './bestSkyBits.tsx'
import { colorMapTop, colorMapWords, type OneSkyCall } from '../core/oneSkyCall.ts'

/*
 * THE SKY PAGE'S GLASS PARTS (SIMPLE-7, S2.10; mockups sky_A.png and
 * sky_night_A.png). They draw what src/components/SkyPage.tsx computed and
 * decide nothing: the Color tonight card (Color tonight's own kept answer,
 * src/lib/bestSkyKept.ts, else its own asking, src/lib/useBestSky.ts, since
 * SIMPLE-8 1.4), The light bar
 * (src/core/skyLightBar.ts), the 2×2 tiles and "How was it?" (the same log
 * as the Sky color page, src/lib/fireLog.ts, on this phone only).
 */

/* ------------------------------------------------- Color tonight, the card */
/**
 * SIMPLE-8, 1.4 and 4.4: the map IS the card. Before, it drew the map only from the Best Sky page's kept answer
 * (src/lib/bestSkyKept.ts), written only when that page had been opened in the last 30 minutes, and only for the
 * next colour: so on a plain opening, and always on the tab that is not the next event, the card was the sentence
 * "Where the color shows nearby, on the map: the area's cloud is read when you open it." Now it reads the area
 * itself (src/lib/useBestSky.ts, the same asking: each tile's question cached an hour, the next colour's answer
 * kept 30 minutes), unless a fresh kept answer is there, whole, at the radius it was asked at.
 */
export function ColorTonightCard({ venue, now, kind, event, call, miles, timeZone, pink, saved = [], onOpen }: { venue: LatLon; now: Date; kind: 'sunrise' | 'sunset'; event: Date | null; /** SIMPLE-8c, 8: the one sky call for this tab's event (src/core/oneSkyCall.ts), the page's own headline's. */ call: OneSkyCall; miles: boolean; timeZone: string; pink: string | null; saved?: readonly { id: string; name: string; at: LatLon }[]; onOpen?: () => void }) {
  const kept = useKeptBestSkyFull(venue, now)
  /* The kept answer speaks for its own event only: the next colour, this tab's, within half an hour. */
  const ok = kept !== null && kept.sky.event !== null && event !== null && kept.sky.event.kind === kind && Math.abs(kept.sky.event.at.getTime() - event.getTime()) <= 30 * 60_000
  /* Asked only when nothing kept speaks for this tab (a null spot asks nothing). */
  const asked = useBestSky(ok ? null : venue, DEFAULT_RADIUS, now, saved, kind)
  const sky: BestSky = ok && kept !== null ? kept.sky : asked
  const radius: RadiusMi = ok && kept !== null ? kept.radius : DEFAULT_RADIUS
  const top = colorMapTop(call, sky.ranked)
  const said = colorMapWords(call, top, null, radius, miles)
  const best = sky.status === 'ok' ? said.best : null
  const open = onOpen ?? (() => {})
  return (
    <section className="tipage__card sglass__color" aria-label="Color tonight" data-color-card={ok ? 'kept' : sky.status}>
      <p className="sglass__label">{best === null ? (kind === 'sunset' ? 'Color tonight' : 'Color at sunrise') : 'Best nearby'}</p>
      {best !== null ? (
        <p className="sglass__best" data-color-best>
          <b>
            {best.spot.name} · {distanceWords(venue, best.spot.at, miles)}
          </b>
          <WordPill word={best.word} />
        </p>
      ) : (
        /* The map's own words for its state (src/components/BestSkyMap.tsx), said here: the card's map carries none. */
        <p className="sglass__line sglass__colorstate" data-color-state={sky.status}>
          {sky.status === 'loading' ? 'Reading the cloud over the area…' : sky.status === 'failed' ? 'The forecast did not answer for the area.' : said.none}
        </p>
      )}
      {/* Any tap on the map opens Color tonight full screen: the card is its door, the radius and the pins are the page's. */}
      <div className="sglass__map" data-no-swipe onClickCapture={(e) => {
        e.stopPropagation()
        e.preventDefault()
        open()
      }}>
        <BestSkyMap venue={venue} radius={radius} sky={sky} top={top} call={call} miles={miles} timeZone={timeZone} onPick={open} onRadius={open} compact />
      </div>
      {pink === null ? null : (
        <p className="sglass__line" data-pink-ocean>
          {pink}
        </p>
      )}
      {onOpen === undefined ? null : (
        <button type="button" className="sglass__go" data-color-open onClick={onOpen}>
          Best spot · map ›
        </button>
      )}
    </section>
  )
}

/* ----------------------------------------------------------- The light */
export function LightBarCard({ bar, clock }: { bar: LightBar | null; clock: (d: Date) => string }) {
  return (
    <section className="tipage__card sglass__light" aria-label="The light" data-light-bar>
      <p className="sglass__label">The light</p>
      {bar === null ? (
        <p className="sglass__line">— · the sun&rsquo;s times are not known here</p>
      ) : (
        <>
          <div className="sglass__bar" aria-hidden="true">
            {bar.bands.map((b) => (
              <i key={b.key} className={`sglass__band sglass__band--${b.key}`} style={{ left: `${b.x0 * 100}%`, width: `${(b.x1 - b.x0) * 100}%` }} />
            ))}
            {bar.ticks.map((t) => (
              <b key={t.label} className="sglass__tick" style={{ left: `${t.x * 100}%` }} />
            ))}
            {bar.peak === null ? null : <span className="sglass__peak" data-light-peak style={{ left: `${bar.peak.x * 100}%` }} />}
          </div>
          <ol className="sglass__ticks">
            {bar.ticks.map((t) => (
              <li key={t.label} data-light-tick={t.label}>
                <b className="num">{clock(t.at)}</b>
                <span>{t.label}</span>
              </li>
            ))}
          </ol>
          {bar.peak === null ? null : <p className="sglass__line num">▲ peak color ~{clock(bar.peak.at)}</p>}
        </>
      )}
    </section>
  )
}

/* ------------------------------------------------------------- 2×2 tiles */
export interface SkyTile {
  k: string
  label: string
  body: ReactNode
  onClick?: () => void
}

/** `callsKept` (SIMPLE-8, 1.4): the calls this phone kept for the event, said on the list so an audit knows whether Call today belongs. */
export function SkyTiles({ tiles, label, callsKept }: { tiles: readonly SkyTile[]; label: string; callsKept?: number }) {
  return (
    <ul className="sglass__tiles" aria-label={label} {...(callsKept === undefined ? {} : { 'data-calls-kept': callsKept })}>
      {tiles.map((t) => (
        <li key={t.k} className="tipage__card sglass__tile" data-sky-tile={t.k}>
          {t.onClick === undefined ? (
            <div className="sglass__tilein">
              <p className="sglass__label">{t.label}</p>
              {t.body}
            </div>
          ) : (
            <button type="button" className="sglass__tilein sglass__tilebtn" onClick={t.onClick}>
              <span className="sglass__label">{t.label} ›</span>
              {t.body}
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

/* ---------------------------------------------------------- How was it? */
const dayOf = (d: Date, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

/**
 * Only for this tab's event, from 50 minutes before it to 3 hours after (src/core/skyFire.ts eventToLog, the Sky
 * color page's own rule). One tap keeps it on this phone, the same entry the Sky color page writes.
 */
export function HowWasIt({ venue, timeZone, placeName, kind, event, now, forecast }: { venue: LatLon; timeZone: string; placeName: string; kind: 'sunrise' | 'sunset'; event: Date | null; now: Date; forecast: string | null }) {
  const toLog = eventToLog(now, venue, timeZone)
  const day = toLog === null ? '' : dayOf(toLog.at, timeZone)
  const id = toLog === null ? '' : `${day}-${toLog.kind}-${placeName}`
  const [log, setLog] = useState<FireEntry[]>(() => readFireLog())
  const had = log.find((e) => e.id === id) ?? null
  const [said, setSaid] = useState<string | null>(null)
  if (toLog === null || toLog.kind !== kind || event === null || Math.abs(toLog.at.getTime() - event.getTime()) > 60_000) return null
  const rate = (rating: SkyRating) => {
    const entry: FireEntry = { id, date: day, event: toLog.kind, place: placeName, outcome: OUTCOME_OF_RATING[rating], rating, forecast: forecast ?? had?.forecast ?? null, photo: had?.photo ?? null, photoAt: had?.photoAt ?? null }
    const next = withEntry(log, entry)
    setLog(next)
    setSaid(writeFireLog(next) ? `Kept · ${RATING_LABEL[rating]}` : "Not kept: this phone's storage is full.")
  }
  const on = had?.rating ?? null
  return (
    <section className="tipage__card sglass__rate" aria-label="How was it" data-how-was-it>
      <p className="sglass__ratehead">
        <b>How was it?</b>
        <span>{said ?? 'stays on this phone'}</span>
      </p>
      <div className="sglass__dots" role="group" aria-label="How much color">
        {RATINGS.map((r, i) => (
          <button key={r} type="button" className={`sglass__dot${on !== null && RATINGS.indexOf(on) >= i ? ' sglass__dot--on' : ''}`} aria-label={RATING_LABEL[r]} aria-pressed={on === r} data-rating={r} onClick={() => rate(r)}>
            <i aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  )
}
