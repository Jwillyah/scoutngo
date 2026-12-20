import { useRef, useState } from 'react'
import type { RadiusMi } from '../core/bestSky.ts'
import type { LatLon } from '../core/geo.ts'
import { formatClock } from '../core/timezone.ts'
import { DEFAULT_RADIUS, useBestSky } from '../lib/useBestSky.ts'
import { useBriefing } from '../lib/useBriefing.ts'
import { useSkyCalls } from '../lib/useSkyCalls.ts'
import { inlandFirst } from '../core/fogInland.ts'
import { colorEvent, colorMapChosen, colorMapTop, noSpotWords, oneSkyCall, readForEvent } from '../core/oneSkyCall.ts'
import { BestSkyList } from './BestSkyList.tsx'
import { BestSkyMap } from './BestSkyMap.tsx'
import { BestSkySpot } from './BestSkySpot.tsx'
import { PageShell } from './PageShell.tsx'
import '../styles/bestsky.css'

/*
 * WHERE'S THE COLOR? (Batch BEST SKY, Sections 3-5; boards BestSky_Map,
 * BestSky_Card, BestSky_Spot). One page, three swipe pages with dots, as the
 * Sky page: 1 the map (src/components/BestSkyMap.tsx), 2 the ranked list
 * (BestSkyList.tsx), 3 one spot (BestSkySpot.tsx). It opens on page 1; the
 * radius is shared by all three; page 3 shows the spot picked on 1 or 2 (the
 * first by default). Words are facts on a scale: Good, Some color, Flat to a little (the Sky call's steps, H12).
 */
interface Props {
  venue: LatLon
  placeName: string
  timeZone: string
  now: Date
  miles: boolean
  saved?: readonly { id: string; name: string; at: LatLon }[]
  /** SIMPLE-8, 1.4: opened from the Sky page's Color card, that card's event (its answer is the one the card read); else the next colour. */
  only?: 'sunrise' | 'sunset'
  onBack: () => void
  /** Open the map at a spot and the colour's time, the sun's line on. */
  onShowOnMap: (at: LatLon, when: Date) => void
}

const PAGES = ['Map', 'List', 'Spot'] as const

export function BestSkyPage({ venue, placeName, timeZone, now, miles, saved = [], only, onBack, onShowOnMap }: Props) {
  const [radius, setRadius] = useState<RadiusMi>(DEFAULT_RADIUS)
  const [page, setPage] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const found = useBestSky(venue, radius, now, saved, only)
  const ev = found.event
  /*
   * Batch SIMPLE-3, Section 1.3: the one sky call (src/lib/useSkyCalls.ts) for
   * this event. When it was dropped for fog on the beach, its line shows here
   * and the inland spots go first (src/core/fogInland.ts).
   */
  const one = useSkyCalls(useBriefing(venue, timeZone, now, true), venue, now, timeZone)
  const evCall = ev === null ? null : one[ev.kind]
  const fogLine = evCall !== null && ev !== null && Math.abs(evCall.event.getTime() - ev.at.getTime()) < 30 * 60_000 ? (evCall.fog?.line ?? null) : null
  /* SIMPLE-8d-1b 3.1: one colour window, the call's (src/core/oneSkyCall.ts colorEvent), on all three pages. */
  const sky = { ...found, ranked: inlandFirst(found.ranked, fogLine !== null), event: ev === null ? null : colorEvent(ev, readForEvent(one, ev)) }
  /* Sideways only, and each page from its top: the three share one vertical scroller, so a page would otherwise open at the last one's depth. */
  const toTop = () => track.current?.closest('.ppage__body')?.scrollTo({ top: 0 })
  const go = (i: number) => {
    setPage(i)
    const t = track.current
    t?.scrollTo({ left: i * t.clientWidth, behavior: 'smooth' })
    toTop()
  }
  /* SIMPLE-8c, 8: the colour where you are is the one sky call's (the home's Sky tile and the Sky page read the same, src/core/oneSkyCall.ts); the grid names only spots at its step or above. */
  const call = oneSkyCall(readForEvent(one, ev))
  const top = colorMapTop(call, sky.ranked)
  /* SIMPLE-8d-1, 3.1: page 3's spot is one the map names, never the grid's first when page 2 says no better spot. */
  const chosen = colorMapChosen(top, picked)
  const pick = (id: string) => {
    setPicked(id)
    go(2)
  }
  const when = ev === null ? 'next' : ev.kind === 'sunset' ? (sameDay(ev.at, now, timeZone) ? 'tonight' : 'tomorrow evening') : sameDay(ev.at, now, timeZone) ? 'this morning' : 'tomorrow morning'
  /* Page 1 is named as its board: "Color tonight · sunset 4:56". SIMPLE-8, 1.4: tomorrow's sunrise (the Sunrise card's door) is not "this morning". */
  /* SIMPLE-8d-1, 3.6 (8d-1b 3.1): one title on all three pages; it changed to "Where's the color?" on a swipe. */
  const title = ev === null ? 'Color tonight' : `Color ${when}`
  const sub = ev === null ? 'next sunrise or sunset' : `${ev.kind} ${formatClock(ev.at, timeZone)}`

  return (
    <PageShell kind="bsky" title={title} sub={sub} ground="night" onBack={onBack} how={<BestSkyHow asked={sky.asked} satAt={sky.satAt} timeZone={timeZone} />}>
      {fogLine === null ? null : (
        <p className="bsky__fog" data-fog-line>
          {fogLine}: the spots away from the water first.
        </p>
      )}
      <div className="bsky__dots" role="tablist" aria-label="Pages">
        {PAGES.map((p, i) => (
          <button key={p} type="button" role="tab" aria-label={p} aria-selected={page === i} className={`home__dot${page === i ? ' home__dot--on' : ''}`} onClick={() => go(i)} />
        ))}
      </div>
      <div
        className="bsky__track"
        ref={track}
        data-sideways
        onScroll={(e) => {
          const el = e.currentTarget
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
          if (i !== page) {
            setPage(i)
            toTop()
          }
        }}
      >
        <BestSkyMap venue={venue} radius={radius} sky={sky} top={top} call={call} miles={miles} timeZone={timeZone} onPick={pick} onRadius={setRadius} />
        <BestSkyList venue={venue} placeName={placeName} radius={radius} sky={sky} top={top} call={call} miles={miles} timeZone={timeZone} now={now} chosen={chosen} onPick={pick} onRadius={setRadius} onShowOnMap={onShowOnMap} />
        <BestSkySpot venue={venue} sky={sky} chosen={chosen} call={call} none={noSpotWords(when)} miles={miles} timeZone={timeZone} now={now} onShowOnMap={onShowOnMap} />
      </div>
    </PageShell>
  )
}

const sameDay = (a: Date, b: Date, timeZone: string) => a.toLocaleDateString('en-CA', { timeZone }) === b.toLocaleDateString('en-CA', { timeZone })

function BestSkyHow({ asked, satAt, timeZone }: { asked: number; satAt: Date | null; timeZone: string }) {
  return (
    <div className="bsky__how">
      <p>
        Every point of a grid round you (about 5 km apart, on the forecast cache's own grid) is scored the Sky color way: mid and high cloud 25–80% overhead or within about 50 km toward the sun to light; the low cloud toward the sun mostly clear; no thick low deck overhead. A patch toward the sun is a low glow on the horizon at most. Within 3 hours of the color, the satellite's cold cloud tops mark the real patches the models smear, carried to the color's time with the wind at 500 hPa (about 18,000 ft). After the sunset (before a sunrise) the clouds on the opposite side of the sky turn pink too: spots facing them score for it.
      </p>
      <p>
        <b>The map's wash</b>: a soft glow on every grid point that scores Some color or better, as strong as its score. No glow where the sky is clear or a low deck shuts it.
      </p>
      <p>
        <b>Who sees it</b>: cloud overhead lights up for anyone under it; the glow toward the sun needs a view open that way. When two spots score the same, the one facing the sun more directly ranks first, then the one with more of the patch in its view, then water in front, then the nearer to you.
      </p>
      <p>
        Each question names a tile of 25 points and the day, never you: {asked} {asked === 1 ? 'question' : 'questions'} for this area, each kept an hour. {satAt === null ? '' : `Satellite: GOES-East, ${formatClock(satAt, timeZone)}.`} Distances are straight lines from your spot, worked out on the phone. Good and Some color are odds, never a promise.
      </p>
    </div>
  )
}
