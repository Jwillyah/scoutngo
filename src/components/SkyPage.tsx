import '../styles/sky.css'
import { stationSaysClear } from '../core/briefing.ts'
import { twilightEdge } from '../core/lastLight.ts'
import { colourNowWords } from '../core/skyCall.ts'
import { fogSay, fogWords as fogWords_ } from '../core/fogRisk.ts'
import { skyPlace, useSkyCalls } from '../lib/useSkyCalls.ts'
import { useFogRain } from '../lib/useFogRain.ts'
import { stationNowAnswered } from '../lib/useStationNow.ts'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getPosition } from 'suncalc'
import { eventSkyCams, type CamEntry } from '../core/camPick.ts'
import { compassPoint } from '../core/field.ts'
import type { LatLon } from '../core/geo.ts'
import { leadLayer } from '../core/fireOutlook.ts'
import { colorWords, groundOf } from '../core/homeDay.ts'
import type { CloudGroup } from '../core/metar.ts'
import { moonNightTab, tonightMoon } from '../core/moonNights.ts'
import { colorHeadline, lightMarks, lightTimeline, rareRows, RARE_WAIT_MS, type RareRow } from '../core/skyPage.ts'
import { skyPicture } from '../core/skyPicture.ts'
import { deckOf, eventFace, nowSky } from '../core/skyFace.ts'
import { distanceWords } from '../core/cloudLayerName.ts'
import { DECK_HEIGHT_M } from '../core/skyFire.ts'
import { eventDayWord, SKY_TAB_LABEL, skyDayTimes, skyOpenTab, type SkyTabId } from '../core/skyTabs.ts'
import type { Special } from '../core/specialLight.ts'
import { dayRangeWords } from '../core/sunMoonNight.ts'
import { fullMoonHeadline } from '../core/fullMoonHeadline.ts'
import { formatClock, formatShortHour, wallClock } from '../core/timezone.ts'
import { callStrip, skyStep } from '../core/skyStep.ts'
import { oneSkyCall } from '../core/oneSkyCall.ts'
import { peakOf, skyTrend } from '../core/skyTrend.ts'
import { stepMarks, stepsKey } from '../lib/skyCallSteps.ts'
import { CallStrip, StepMeter } from './SkyStep.tsx'
import { SKY_GLASS_PAGE, SKY_PICTURE_FLAT, SKY_SUN_MOON_NIGHT_PAGE } from '../config/flags.ts'
import { skyNowCams, camKind, type SkyNowCams } from '../lib/skyNowCams.ts'
import { fetchGlassWeek, fetchSpecialWeek, specialsFrom } from '../lib/specialLightData.ts'
import { hourlyAt } from '../lib/tideSheetData.ts'
import { CAM_MAX_KM } from '../core/skyCams.ts'
import { useLiveSky } from '../lib/useLiveSky.ts'
import { gapClosingAt, satFor, useBriefing } from '../lib/useBriefing.ts'
import { useKeptBestSky } from '../lib/bestSkyKept.ts'
import { betterAt, betterHeadline, pinkOverOcean } from '../core/colorTonightLines.ts'
import { colorWindowOf, windowEdge } from '../core/colorWindow.ts'
import { freezePhase, freezeWords, frozenStepOf } from '../core/skyFreeze.ts'
import { freezeCall, frozenCall } from '../lib/frozenCalls.ts'
import { useStationNow } from '../lib/useStationNow.ts'
import { stationWord } from '../core/skyWord.ts'
import { nowHeadline, rareRowShown, skyNow, STATION_FRESH_MS } from '../core/skyNow.ts'
import { afterglowNow, clearsWords } from '../core/skyNowWords.ts'
import { SkyPicture } from './SkyPicture.tsx'
import { SkyScene } from './SkyScene.tsx'
import { SkyPreview } from './SkyPreview.tsx'
import { eventDetails } from '../core/skyEventDetails.ts'
import { useForecastDetails } from '../lib/forecastDetailsSetting.ts'
import { SkyNightMoments, SkyNightMoon, SkyNightStrip } from './SkyNightTab.tsx'
import { TapInPage, type TapInRow } from './TapInPage.tsx'
import { getTimes } from 'suncalc'
import { SkyGlass } from './SkyGlass.tsx'
import { useSkyGlassNow } from '../lib/useSkyGlassNow.ts'
import { lightBar } from '../core/skyLightBar.ts'
import { darkOf, nightHead } from '../core/skyNightHead.ts'
import { tonightDate } from '../core/moonNights.ts'
import { stepRecorded } from '../core/skyStep.ts'
import { LAYER_WORD } from '../core/skyColour.ts'
import { MoonDrawing } from './MoonDrawing.tsx'
import { ColorTonightCard, HowWasIt, LightBarCard, SkyTiles, type SkyTile } from './SkyGlassParts.tsx'
import { skyStation } from '../core/stationNames.ts'

/*
 * THE SKY PAGE (Batch SIMPLE-2, Section 4; mockups Sky_Now, Sky_Tonight,
 * Sky_Night), on the one page skeleton (src/components/TapInPage.tsx).
 *
 *   Now       the sky now: the sky cams (the big one picked in code,
 *             src/lib/skyNowCams.ts; every cam today is a link out to its
 *             owner, nothing is fetched or kept by us), then Clouds (the
 *             station's report and its age) · Moving (the deck's way and
 *             speed, the models' clearing time only when they clear it) ·
 *             Rare light (now, and the week's list one tap in) · Next
 *   Tonight   the one sky call (src/core/skyCall.ts, with the station's doubt,
 *   Sunrise   src/core/skyNow.ts) and a drawing of the sky from the computed
 *             state (src/core/skyPicture.ts: the deck's height, the gap, the
 *             sun), then Golden · Color · Blue hour · Moon, and "Best spot
 *             near me ›" · "Viewfinder ›"
 *   Night     tonight's moon drawn, the 14 nights, the moment cards with
 *             "Plan ›", then Next full · Next new · Darkest nights · Milky
 *             Way · Next shower (src/core/moonNights.ts)
 *
 * It opens on the tab src/core/skyTabs.ts skyOpenTab says. The old Sun · Moon
 * · Night page folds into Tonight and Night (src/config/flags.ts
 * SKY_SUN_MOON_NIGHT_PAGE, off). Facts only: nothing here says the sky or a
 * place is clear or safe.
 */
interface SkyPageProps {
  venue: LatLon
  placeName: string
  timeZone: string
  now: Date
  onBack: () => void
  /** The round Map button (Batch Flow, Section 2). The tap-in skeleton has none; kept so the call keeps working. */
  onMap?: () => void
  onViewfinder?: () => void
  /** Kept so the call keeps working: the month is Menu › Calendar now (Batch SIMPLE-2, Section 3). */
  onCalendar: () => void
  /** "More details ›": the Sky color page in full (the colour clock, your log); 'now' the old Sun · Moon · Night page, with its flag on. */
  onDetail?: (view: 'fire' | 'now') => void
  /** Batch BEST SKY: "Best spot near me ›". */
  /** SIMPLE-8, 1.4: with the tab's event, so Color tonight opens on the answer the card read (one asking, src/lib/useBestSky.ts askBestSky). */
  onBestSky?: (kind?: 'sunrise' | 'sunset') => void
  /** Batch SIMPLE-2: open on this tab rather than the rule's (the home's Moon tile: Night). */
  initialTab?: SkyTabId
  /** Batch SIMPLE-2, Section 0: Night's moment cards' "Plan ›" (App: openPlanner('sky-night')). Without it there is no Plan button. */
  onPlan?: (door: 'sky-night', date: Date) => void
  /** Cam distances in miles (the app's feet-and-miles setting); kilometres otherwise. */
  miles?: boolean
  /** Your saved spots, ranked with the starter list on the Color card's map (as the Best Sky page does). */
  saved?: readonly { id: string; name: string; at: LatLon }[]
}

type Kind = 'sunset' | 'sunrise'
const NO_SAVED: readonly { id: string; name: string; at: LatLon }[] = []

const AMOUNT_WORD: Record<CloudGroup['amount'], string> = { FEW: 'Few', SCT: 'Scattered', BKN: 'Broken', OVC: 'Overcast', VV: 'Sky hidden' }
const ft = (n: number) => `${(Math.round(n / 100) * 100).toLocaleString('en-US')} ft`
const KT_PER_MPS = 1 / 0.514444
/** SIMPLE-8, 1.4: Call today shows from two kept calls for the event (callStrip: at least one earlier hour, and now). */
export const CALL_TILE_MIN = 2
const RARE_NOW = { rays: 'Light rays', iridescence: 'Iridescence', halo: 'A halo' } as const

export function SkyPage({ venue, placeName, timeZone, now, onBack, onViewfinder, onDetail, onBestSky, initialTab, onPlan, miles = true, saved = NO_SAVED }: SkyPageProps) {
  const brief = useBriefing(venue, timeZone, now, true)
  /* Batch Polish 2, Section 1: the nearest station's sky is this page's (a station reports now). */
  const station = useStationNow(venue, now, typeof navigator === 'undefined' ? false : navigator.onLine)
  const stationAsked = stationNowAnswered(venue, now, typeof navigator === 'undefined' ? false : navigator.onLine)
  const clock = (d: Date | null) => (d === null ? '—' : formatClock(d, timeZone))
  /* The clock is App's, put right whenever the app comes back to the front. */
  const realNow = now
  /* Batch CORE, Section 1.1 and 1.3: the one sky call (src/core/skyCall.ts); an event holds the page through its colour. */
  const one = useSkyCalls(brief, venue, realNow, timeZone)
  /* Batch SIMPLE-3, Section 1.2: the spot's one fog line (src/lib/useFogRain.ts, the same the home and the call read). */
  const fogLineNow = useFogRain(venue, realNow, timeZone, { facing: brief.facing }).fog?.line ?? null
  /* Batch SIMPLE-7, S2.9: Color tonight's kept answer (src/lib/bestSkyKept.ts), read, never asked: the pink over the ocean and "Better at". */
  const kept = useKeptBestSky(venue, realNow)
  const soonest: Kind = one.now?.kind ?? 'sunset'
  const stationAt = station === null || station.at === '' ? null : new Date(station.at)
  const fresh = station !== null && stationAt !== null && realNow.getTime() - stationAt.getTime() <= STATION_FRESH_MS ? { sky: station.sky, at: stationAt, via: station.via } : null
  const wxWhen = (n: string, t: Date) => (brief.wx === null ? null : hourlyAt(brief.wx, n, t))
  /* Batch CORE, Section 1.6: the deck's motion (the wind at 500 hPa). */
  const aloft = wxWhen('wind_speed_500hPa', realNow)
  const aloftFrom = wxWhen('wind_direction_500hPa', realNow)
  const motion = aloft === null || aloftFrom === null ? null : { fromDeg: aloftFrom, mps: aloft }

  /* ONE CALL PER EVENT (Batch SIMPLE-3, Section 0.2): the one sky call object, the station's doubt already on it, the home's too (src/lib/useSkyCalls.ts). */
  const callFor = (kind: Kind) => {
    const c = one[kind]
    const event = c?.event ?? null
    const verdict = c?.verdict ?? null
    const sun = event === null ? null : getPosition(event, venue.lat, venue.lon)
    return { kind, event, verdict, read: c?.read ?? null, doubt: c?.doubt ?? null, clearsAt: c?.clearsAt ?? null, fog: c?.fog ?? null, sun, lead: verdict === null ? null : leadLayer(verdict) }
  }
  const calls = { sunset: callFor('sunset'), sunrise: callFor('sunrise') }

  /* THE TAB: the rule's (src/core/skyTabs.ts), once, when the page opens; a row that names another tab moves there. */
  const [opened] = useState<SkyTabId>(() => initialTab ?? skyOpenTab(realNow, skyDayTimes(realNow, venue.lat, venue.lon, timeZone)))
  const [tab, setTab] = useState<SkyTabId>(opened)
  const [jump, setJump] = useState(0)
  const goTab = (t: SkyTabId) => {
    setTab(t)
    setJump((j) => j + 1)
  }
  const [weekOpen, setWeekOpen] = useState(false)
  /* Batch SIMPLE-6, H9: the dramatic sky's "why" (its evidence and the cloud's name), shown on a tap of its row. */
  const [dramaWhy, setDramaWhy] = useState(false)
  const [showRoad, setShowRoad] = useState(false)
  /* Batch SIMPLE-4, Section 5.8: Sunrise / Sunset's "More details" opens one short section on this page; the old Sky color page only with Settings › Show forecast details. */
  const [moreOpen, setMoreOpen] = useState(false)
  const [forecastDetails] = useForecastDetails()
  const moreRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (moreOpen) moreRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [moreOpen, tab])

  /* The week's rare light: five models' rules and the glassy mornings (at a coast). */
  const [rare, setRare] = useState<{ key: string; rows: RareRow[] | null; all: RareRow[] } | null>(null)
  const key = `${venue.lat},${venue.lon}`
  useEffect(() => {
    let live = true
    /* Batch LIVE, Section 10.7: after RARE_WAIT_MS it says the forecast did not arrive. */
    const late = window.setTimeout(() => live && setRare((r) => (r !== null && r.key === key ? r : { key, rows: null, all: [] })), RARE_WAIT_MS)
    void (async () => {
      const week = await fetchSpecialWeek(venue).catch(() => null)
      const list: Special[] = week === null ? [] : specialsFrom(week.week, venue, week.seaCAt)
      const glass = brief.facing === null ? [] : await fetchGlassWeek(venue, new Date()).catch(() => [])
      const found = [...list, ...glass]
      window.clearTimeout(late)
      if (live) setRare({ key, rows: week === null && glass.length === 0 ? null : rareRows(found, new Date(), venue), all: rareRows(found, new Date(), venue, Infinity) })
    })()
    return () => {
      live = false
      window.clearTimeout(late)
    }
  }, [key, brief.facing]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = rare === null || rare.key !== key ? 'loading' : rare.rows
  const dayWord = (d: Date) => {
    const iso = (x: Date) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(x)
    return iso(d) === iso(now) ? 'Today' : new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(d)
  }

  /* Sky › Now's cams: src/data/cams.json, its own chunk, loaded the first time Now is shown. */
  const [camList, setCamList] = useState<readonly CamEntry[] | null>(null)
  /* SIMPLE-8, 1.4: a list that did not load is not "no sky cam within 9 mi": it says it did not load. */
  const [camsFailed, setCamsFailed] = useState(false)
  useEffect(() => {
    if ((SKY_GLASS_PAGE ? tab === 'night' : tab !== 'now') || camList !== null || camsFailed) return
    let live = true
    void import('../data/cams.json').then(
      (m) => live && setCamList(m.default as unknown as CamEntry[]),
      () => live && setCamsFailed(true),
    )
    return () => {
      live = false
    }
  }, [tab, camList, camsFailed])
  const minute = Math.floor(realNow.getTime() / 60_000)
  const cams = useMemo<SkyNowCams | null>(() => (camList === null ? null : skyNowCams(venue, camList, new Date(minute * 60_000))), [camList, venue, minute])

  /* Sky › Night: every number src/core/moonNights.ts's, worked out when the tab is shown, again each 10 minutes. */
  const tenMin = Math.floor(realNow.getTime() / 600_000)
  const night = useMemo(() => (tab === 'night' ? moonNightTab(new Date(tenMin * 600_000), venue.lat, venue.lon, timeZone) : null), [tab, tenMin, venue.lat, venue.lon, timeZone])

  const wxAt = (n: string) => wxWhen(n, now)
  /* Batch LIVE, Section 7: the live sky's ground here with Settings › Live sky on everywhere. */
  const live = useLiveSky('sky', venue, now, wxAt('weather_code'), { low: wxAt('cloud_cover_low'), mid: wxAt('cloud_cover_mid'), high: wxAt('cloud_cover_high') }, station === null ? null : stationWord(station.sky))
  const sunNow = getPosition(now, venue.lat, venue.lon)
  const ground = tab === 'night' ? 'night' : (live?.ground ?? groundOf(sunNow.altitude, wxAt('weather_code'), false))
  /*
   * SIMPLE-7, S2.10: W1's sky engine behind the page (src/lib/useSkyGlassNow.ts), the Weather page's own: the sky now;
   * on Night, tonight's sky once the sun is 18° down (stars), its cloud not claimed.
   */
  const darkTonight = darkOf(now, getTimes(now, venue.lat, venue.lon) as { night?: Date; nightEnd?: Date })
  const nightSky = tab === 'night' && darkTonight instanceof Date
  const glass = useSkyGlassNow(venue, darkTonight instanceof Date && nightSky ? darkTonight : now, nightSky ? null : wxAt('weather_code'), nightSky || brief.wx === null ? null : { low: wxAt('cloud_cover_low'), mid: wxAt('cloud_cover_mid'), high: wxAt('cloud_cover_high') }, nightSky || station === null ? null : stationWord(station.sky))

  const how = (
    <>
      <p>Now: the nearest airport station&rsquo;s cloud report and its age; the deck&rsquo;s way and speed are the models&rsquo; wind at 500 hPa, and &ldquo;clears&rdquo; is said only when the models clear it here before the event. The big cam faces the sun within 90 minutes of sunrise or sunset, else it is the nearest; every cam opens on its owner&rsquo;s site, and nothing of it passes through ours.</p>
      <p>The call: the same read as the home&rsquo;s Sky card, from six weather models along the line toward the sun, and from the stations in the hours before. The picture draws the deck at its height, the gap toward the sun when the models read one, and the sun where it sets or rises.</p>
      <p>The light: the sun&rsquo;s height, golden from +6°, blue from −4°, last light at −6° (civil dusk, the sun’s centre with no refraction); the colour window is the call&rsquo;s own, else the 20 minutes round the event.</p>
      <p>Rare light: five models&rsquo; hours, by written rules. Fog: the one fog rule (sea fog at a beach: the dew point at the water&rsquo;s temperature less 1°F, the wind onshore at 12 kt or under; radiation fog: the air within 2°F of its dew point, wind 4 kt or under, a clear-ish sky at night or early), confirmed by any visibility of 2 mi or under within 15 mi. At a beach, a high fog risk at the event drops the call a step and says the color is above the fog inland. Rainbow: showers within {miles ? '16 mi' : '25 km'} opposite the sun, the sun under 42°. Light rays: low cloud 30–80% with the sun under 15°. Mirror water: a low tide within 90 minutes of sunrise and a light wind. A rule, not a promise.</p>
      <p>Night: the moon&rsquo;s rise, set and bearing on this place&rsquo;s own day, held to the US Naval Observatory&rsquo;s answers within 5 minutes; full and new moon to the minute (Meeus). Big moonrise: within a day of full, rising within 45 minutes of sunset. The full moon line: 95% lit or more at its rise, rising within 90 minutes of sunset. Moonset at sunrise: 95% lit or more, setting within 30 minutes of sunrise. Darkest nights: the new moon ±3 days. The Milky Way: the core 5° up with the sun 18° down and the moon down or under half lit.</p>
    </>
  )

  /* ------------------------------------------------------------ the tabs */
  /* Batch SIMPLE-3, Section 3.1: fixed pills; the day the event is on is the eyebrow's (eventDayWord). */
  const tabs = (['now', 'sunrise', 'sunset', 'night'] as const).map((id) => ({ id, label: SKY_TAB_LABEL[id] }))

  const page = (() => {
    if (tab === 'now') return weekOpen ? weekView() : nowView()
    if (tab === 'night') return nightView()
    return eventView(tab)
  })()
  /*
   * SIMPLE-8d-2c, 6.2: the full moon headline (src/core/fullMoonHeadline.ts), the home's own line, on every tab
   * of a day the full moon rises within 90 min of sunset; elsewhere a tap goes to Night, where the next big
   * moonrise is. Worked out once a minute.
   */
  const fullMoon = useMemo(() => fullMoonHeadline(new Date(minute * 60_000), venue.lat, venue.lon, timeZone), [minute, venue.lat, venue.lon, timeZone])
  const fullMoonLine: ReactNode =
    fullMoon === null ? null : tab === 'night' ? (
      <p className="tipage__card sky__fullmoon" data-full-moon>
        {fullMoon.text}
      </p>
    ) : (
      <button type="button" className="tipage__card sky__fullmoon" data-full-moon onClick={() => goTab('night')}>
        {fullMoon.text} ›
      </button>
    )
  const pageKids: ReactNode = (
    <>
      {fullMoonLine}
      {'children' in page ? page.children : null}
    </>
  )

  /* Back closes the week's list first, then the page. */
  const back = () => (weekOpen ? setWeekOpen(false) : onBack())

  return (
    <TapInPage
      key={jump}
      title="Sky"
      spot={placeName}
      ground={ground}
      kind={`spage spage--${tab}${SKY_GLASS_PAGE ? ' sglass' : ''}`}
      onBack={back}
      how={how}
      /* SIMPLE-5 addendum 4, E4.4: the first 5 lines of "How we got this", the rest behind "Read all". */
      howLines={5}
      /* SIMPLE-8d-2c, 6.3: the sky call's forecast, its fetch time and the models it holds (src/lib/useBriefing.ts skyModels); Night is the phone's own sums. */
      fresh={tab === 'night' ? null : { fetchedAt: brief.checkedAt, models: brief.skyModels ?? [], now: realNow }}
      tabs={tabs}
      initialTab={tab}
      onTab={(id) => {
        setTab(id as SkyTabId)
        setWeekOpen(false)
        setMoreOpen(false)
      }}
      {...page}
    >
      {/* SIMPLE-7, S2.10: W1's drawn sky behind the page (fixed, full-bleed, under everything in the page's own layer). */}
      {SKY_GLASS_PAGE ? (
        <>
          <SkyGlass scene={glass} />
          {pageKids}
        </>
      ) : (
        pageKids
      )}
    </TapInPage>
  )

  /* ------------------------------------------------------------- Now */
  function nowView() {
    const model = brief.wx === null ? null : { low: wxAt('cloud_cover_low'), mid: wxAt('cloud_cover_mid'), high: wxAt('cloud_cover_high') }
    /*
     * Batch SIMPLE-6, H13.3 (6 Dec 4:57 PM: "Overcast" over "Scattered 7,500 ft · KNTU 62 min"): a report over
     * 45 min old does not say the sky now (src/core/skyFace.ts nowSky); the satellite's frame over you does, else
     * the forecast. The Clouds row keeps the report, its age said.
     */
    const satNow = one.now === null ? null : (satFor(venue.lat, venue.lon, one.now.event.getTime())?.read ?? null)
    const sky = nowSky(fresh, satNow === null || one.now === null ? null : { read: satNow, event: one.now.event }, model, realNow)
    const nowSt = sky.station
    const nowDeckOverhead = nowSt !== null && nowSt.sky.groups.some((g) => (g.amount === 'BKN' || g.amount === 'OVC') && g.baseFt < 20_000)
    const read = skyNow(nowSt?.sky ?? null, model, sunNow.altitude, compassPoint(sunNow.azimuth))
    const named = nowHeadline(read.worth)
    const colourNow = colourNowWords(one.now, realNow, nowDeckOverhead)
    /* Batch SIMPLE-6, H10: now or wait, one phrase from the sun and the call's peak (src/core/skyTrend.ts); the home Sky tile says the same. */
    /* Batch SIMPLE-6, H9: "Dramatic sky now" only on the computed evidence, all of it (src/core/dramaticSky.ts via src/lib/dramaNow.ts). */
    const drama = brief.drama ?? null
    const trend = one.now === null ? null : skyTrend({ kind: one.now.kind, event: one.now.event, step: skyStep(one.now.read), peak: peakOf(one.now.read, one.now.verdict), lat: venue.lat, lon: venue.lon, closing: gapClosingAt(venue.lat, venue.lon, one.now.event.getTime()), dramatic: drama !== null, color: { from: one.now.read?.colorFrom ?? null, to: one.now.read?.colorTo ?? null } }, realNow, clock)
    /* Batch SIMPLE-4, Section 4.3: the afterglow on show is named, never "Nothing special now" (src/core/skyNowWords.ts). The call is the event's only within the hour round it. */
    const nearCall = one.now !== null && Math.abs(one.now.event.getTime() - realNow.getTime()) <= 3_600_000 ? one.now : null
    const glow = afterglowNow({ sunAltDeg: sunNow.altitude, stationDeck: nowSt === null ? null : nowDeckOverhead, model: model === null ? null : { mid: model.mid, high: model.high }, call: nearCall?.call ?? null, afterglowFires: nearCall?.verdict?.afterglow?.sky.fires ?? null, layerFires: nearCall?.verdict == null ? null : nearCall.verdict.sky.layers.some((l) => l.fires) })
    const word = sky.word
    const deck = fresh === null ? null : deckOf(fresh.sky.groups)
    const nowDeck = nowSt === null ? null : deck
    const moving = motion === null ? null : compassPoint(motion.fromDeg + 180)
    const next = calls[soonest]
    const nowRare = read.worth.find((w) => w.kind !== 'texture') ?? null
    const firstWeek = rows === 'loading' || rows === null ? null : (rows[0] ?? null)
    const out: TapInRow[] = [
      fresh === null
        ? /* Batch SIMPLE-3, Section 0.5: "no station report" only once the station has answered; while it is asked, that is what it says. */
          { label: 'Clouds', value: word ?? '—', detail: !stationAsked ? `${sky.from === 'satellite' ? 'satellite' : 'forecast'} · asking the station` : word === null ? 'no station report, no forecast for this hour' : `${sky.from === 'satellite' ? 'satellite' : 'forecast'} · no station report in 75 min` }
        : { label: 'Clouds', value: deck === null ? (fresh.sky.clear ? 'None under 12,000 ft' : (stationWord(fresh.sky) ?? '—')) : `${AMOUNT_WORD[deck.amount]} ${ft(deck.baseFt)}`, detail: sky.stationDetail ?? fresh.sky.station },
      motion === null || moving === null
        ? { label: 'Moving', value: '—', detail: 'the forecast did not say' }
        : { label: 'Moving', value: `${moving} ${Math.round(motion.mps * KT_PER_MPS)} kt`, detail: clearsWords(next.clearsAt, next.event, realNow, clock) ?? 'wind aloft' },
      drama !== null
        ? { label: 'Rare light', value: drama.head, detail: dramaWhy ? drama.why : `${drama.line} · why ›`, onClick: () => setDramaWhy((w) => !w) }
        : {
        label: 'Rare light',
        value: nowRare === null ? 'None now' : `${RARE_NOW[nowRare.kind as keyof typeof RARE_NOW]} now`,
        detail: rows === 'loading' ? 'reading the week…' : rows === null ? "the week's forecast did not arrive" : firstWeek === null ? 'none this week' : `next: ${firstWeek.name} ${dayWord(firstWeek.at)} ${clock(firstWeek.at)}`,
        ...(rows === 'loading' || rows === null || rows.length === 0 ? {} : { onClick: () => setWeekOpen(true) }),
      },
      next.event === null
        ? { label: 'Next', value: '—', detail: 'no sunrise or sunset ahead' }
        : { label: 'Next', value: `${soonest === 'sunset' ? 'Sunset' : 'Sunrise'} ${clock(next.event)}`, detail: colorHeadline(next.read), onClick: () => goTab(soonest) },
    ]
    /* SIMPLE-7, S2.10: "Rare light" when it fires (the dramatic sky, or a rare light the station's read finds now); SIMPLE-8: or when the week holds one ahead, its door to the week's list (src/core/skyNow.ts rareRowShown). */
    const firing = drama !== null || nowRare !== null
    /* SIMPLE-5 addendum 4, E4.3: a rare light now shows its rule when tapped (src/core/skyNow.ts's own line), facts only. */
    const ruled = (r: TapInRow): TapInRow => (drama === null && nowRare !== null && r.label === 'Rare light' ? { ...r, detail: dramaWhy ? nowRare.line : 'why', onClick: () => setDramaWhy((w) => !w) } : r)
    const shownRows = SKY_GLASS_PAGE ? (firing ? out.map(ruled) : rareRowShown(false, rows) ? out : out.filter((r) => r.label !== 'Rare light')) : out
    return {
      hero: {
        eyebrow: sky.from === 'satellite' ? 'Looking like · now · satellite' : sky.from === 'forecast' ? 'Looking like · now · forecast' : 'Looking like · now',
        value: word ?? '—',
        sub: `${fogLineNow === null ? '' : `${fogLineNow} · `}${colourNow !== null ? `Color now · ${colourNow}${trend === null ? '' : ` · ${trend.rest}`}` : trend !== null ? trend.text : glow !== null ? `${glow.head} · ${glow.line}` : (named?.head ?? 'Nothing special now')}${moving === null || nowDeck === null ? '' : ` · deck moving ${moving}`}`,
        subData: { 'data-now-head': '', ...(trend === null ? {} : { 'data-sky-trend': trend.phase }) },
      },
      /* Batch SIMPLE-5, C2: the conditions first, then the cams in a row; no cam is the hero. */
      rowsFirst: true,
      children: <NowCams cams={cams} failed={camsFailed} miles={miles} showRoad={showRoad} onShowRoad={() => setShowRoad((s) => !s)} />,
      rows: shownRows,
      ...(onDetail === undefined ? {} : { onMore: () => onDetail('fire') }),
      safety: 'Cams by their owners · look up too',
    }
  }

  /* The week's rare light, one tap in from Now's Rare light row. */
  function weekView() {
    return {
      hero: { eyebrow: 'Rare light', value: 'This week', sub: 'Only what the numbers found' },
      children: (
        <section className="tipage__card spage__rare" aria-label="Rare light this week">
          <p className="dcard__label">Rare light this week</p>
          {rows === 'loading' ? (
            <p className="spage__none">Reading five forecasts for the week…</p>
          ) : rows === null ? (
            <p className="spage__none">The week's forecast did not arrive.</p>
          ) : rows.length === 0 ? (
            <p className="spage__none">Nothing rare in the forecast this week.</p>
          ) : (
            <ul className="spage__rows">
              {rows.map((r) => (
                <li key={`${r.kind}${r.at.getTime()}`} className="spage__row">
                  <span className="spage__when num">
                    {dayWord(r.at)} {clock(r.at)}
                  </span>
                  <span className="spage__what">
                    <b>{r.name}</b>
                    <span>{r.why}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ),
      rows: [],
      safety: 'A rule, not a promise',
    }
  }

  /* --------------------------------------------------- Tonight, Sunrise */
  function eventView(kind: Kind) {
    const c = calls[kind]
    const { event, read, doubt, verdict, sun, lead, fog } = c
    const az = sun === null ? null : sun.azimuth
    /* Batch SIMPLE-5, A2: where to look is the sun at the event, always. */
    const look = az
    const word = kind === 'sunset' ? 'Sunset' : 'Sunrise'
    const peak = read?.peak ?? null
    /* The deck the call speaks for: the station's when its report is fresh and the event within 3 hours, else the models' lead layer when it is cloud to light. */
    const near = fresh !== null && event !== null && event.getTime() - realNow.getTime() <= 3 * 3_600_000 ? deckOf(fresh.sky.groups) : null
    const deck = near !== null && near.amount !== 'FEW' ? { baseFt: near.baseFt, lit: lead?.fires === true, by: fresh?.sky.station ?? null } : lead !== null && lead.canvas ? { baseFt: lead.heightM * 3.28084, lit: lead.fires, by: null } : null
    const gap = read?.confirmed === true ? 'open' : (lead?.gap ?? null)
    /*
     * ONE STATE (Batch SIMPLE-6, H13; src/core/skyFace.ts): the picture, its sentence, the why line and the
     * opposite sky's line all come from the one call. A layer is lit only under a call that stands.
     */
    const face = eventFace({ kind, event, read, verdict, doubt, fog, sun: sun === null ? null : { azimuth: sun.azimuth, altitude: sun.altitude }, station: near === null || fresh === null ? null : { sky: fresh.sky }, stationClear: stationSaysClear(fresh, realNow), facingDeg: brief.facing ?? null, miles, loading: brief.status === 'loading', clock: (d) => clock(d), now: realNow })
    const scene = face.scene
    const pic = SKY_PICTURE_FLAT ? skyPicture({ sunAzDeg: az, sunAltDeg: sun?.altitude ?? null, deck, gap }) : null
    const marks = event === null ? [] : lightMarks(kind, event, (t) => getPosition(t, venue.lat, venue.lon).altitude, twilightEdge(kind, event, venue.lat, venue.lon))
    /* SIMPLE-8d-2c 2.4: with high or mid cloud present, the colour opens (or ends) with the sun at −8° (src/core/colorWindow.ts). */
    const early = event === null ? null : windowEdge(kind, event, venue, verdict?.windowUpper)
    const segs = event === null ? [] : lightTimeline(kind, event, marks, read?.colorFrom ?? null, read?.colorTo ?? null)
    const seg = (k: 'golden' | 'color' | 'blue') => segs.find((s) => s.key === k) ?? null
    const span = (k: 'golden' | 'color' | 'blue') => {
      const s = seg(k)
      return s === null ? '—' : `${clock(s.from)}–${clock(s.to)}`
    }
    const moon = event === null ? null : tonightMoon(event, venue.lat, venue.lon, timeZone)
    const moonRow: TapInRow =
      moon === null
        ? { label: 'Moon', value: '—' }
        : {
            label: 'Moon',
            value: `${Math.round(moon.lit * 100)}% · ${moon.up ? 'up' : 'down'}`,
            detail: moon.up ? (moon.set === null ? undefined : `sets ${clock(moon.set.at)} ${moon.set.compass}`) : moon.rise === null ? undefined : `rises ${clock(moon.rise.at)} ${moon.rise.compass}`,
          }
    /* Batch SIMPLE-3, Section 1.2: the fog at the event, when there is any to say, takes the Moon row's place (mockup Sky_Sunrise2). */
    const fogHigh = fog !== null && (fog.hour.level === 'high' || fog.hour.level === 'moderate')
    const fogRow: TapInRow | null = !fogHigh || fog === null ? null : { label: 'Fog', value: `${fogSay(fog.hour) === 'now' ? 'Now' : 'Possible'}${fog.hour.coastal && fog.hour.kind === 'sea' ? ', on the water' : ''}`, /* A visibility only when it confirms the fog (2 mi or under): an inland airport's 10 mi says nothing of a bank on the beach (src/core/fogRisk.ts). */ detail: fog.hour.visMi === null || fog.hour.visMi > 2 ? undefined : `vis ${fog.hour.visMi >= 1 ? Math.round(fog.hour.visMi * 10) / 10 : 'under 1'} mi` }
    const golden: TapInRow = { label: 'Golden', value: span('golden'), detail: 'soft light' }
    /* The colour span is the afterglow, sunset to −4° (src/core/sunBand.ts): its peak when the call has one, else which side of the event it is. */
    /* SIMPLE-8d-2c 2.4: the colour window, opened at −8° with high or mid cloud (src/core/colorWindow.ts); The light bar keeps the sun's phases. */
    const colorWin = colorWindowOf(kind, seg('color'), early)
    const colour: TapInRow = { label: 'Color', value: colorWin === null ? '—' : `${clock(colorWin.from)}–${clock(colorWin.to)}`, detail: peak !== null ? `peak ${clock(peak)}` : kind === 'sunset' ? 'after sunset' : 'before sunrise' }
    const blue: TapInRow = { label: 'Blue hour', value: span('blue') }
    const shared = { key: kind === soonest ? 'skycall' : 'skycall-picked', value: colorWords(read) ?? '' }
    const actions = [
      ...(onBestSky === undefined ? [] : [{ label: 'Best spot near me', onClick: () => onBestSky(kind), primary: true }]),
      ...(onViewfinder === undefined ? [] : [{ label: 'Viewfinder', onClick: onViewfinder }]),
    ]
    /* Addendum 6, G8: "fog on the beach" only when seen (src/core/fogRisk.ts fogWords); a forecast at the event is possible. */
    const fogWords = fog === null || !fogHigh ? null : (fogWords_(fog.hour) ?? 'Fog possible').toLowerCase()
    const sub =
      event === null
        ? 'No sunrise or sunset ahead in the forecast'
        : [peak !== null ? `Peak ~${clock(peak)}` : `${word} ${clock(event)}`, look === null ? null : `look ${compassPoint(look)}`, fogWords].filter((x) => x !== null).join(' · ')
    /*
     * Batch SIMPLE-5, C2: answer first. The word, the time and where to look (the hero), the colour, golden and blue
     * rows, then ONE plain why line: the fog's drop, else the gap the call was refused on, else the station's doubt,
     * else the picture's own sentence. Then the picture.
     */
    const whyLine = face.why
    /* Batch SIMPLE-7, S2.9 (src/core/colorTonightLines.ts): from Color tonight's own computation, for this event only. */
    const sameEvent = kept.event !== null && event !== null && kept.event.kind === kind && Math.abs(kept.event.at.getTime() - event.getTime()) <= 30 * 60_000
    const pink = !sameEvent || kept.event === null || kind !== 'sunset' ? null : pinkOverOcean({ event: kept.event.at, here: kept.here, facing: brief.facing ?? null, at: venue, now: realNow }, (a, b) => `${clock(a)}–${clock(b)}`)
    const better = !sameEvent ? null : betterAt(kept.ranked, skyStep(read), venue, miles)
    /*
     * SIMPLE-8d-2c 2.2 and 2.3 (src/core/colorTonightLines.ts betterHeadline, src/core/skyFreeze.ts): the headline
     * names a better spot near, and once the colour window opens the call is frozen, kept on this phone
     * (src/lib/frozenCalls.ts) and said as called.
     */
    const colorSeg = colorWin
    const place = skyPlace(venue)
    const nowStep = skyStep(read)
    const kept0 = event === null ? null : frozenCall(place, kind, event)
    const frozen = event === null || colorSeg === null ? null : (kept0?.call ?? frozenStepOf(stepMarks(stepsKey(place, kind, event)), colorSeg.from) ?? (freezePhase(colorSeg, realNow) === 'during' ? nowStep : null))
    if (event !== null && colorSeg !== null && kept0 === null && frozen !== null && freezePhase(colorSeg, realNow) !== 'before') {
      freezeCall({ date: new Intl.DateTimeFormat('en-CA', { timeZone }).format(event), event: kind, at: event.getTime(), spot: place, call: frozen, window: { from: colorSeg.from.getTime(), to: colorSeg.to.getTime() } })
    }
    const frozenHead = event === null || colorSeg === null ? null : freezeWords(kind, colorSeg, frozen, nowStep, realNow)
    const headValue = brief.status === 'loading' && read === null ? '…' : (frozenHead ?? betterHeadline(colorHeadline(read), better))
    const whyFrom = face.whyFrom
    /* Batch SIMPLE-6, H12: how the call moved, from the steps this phone showed (src/lib/skyCallSteps.ts); none kept, no strip. */
    const hourStart = (d: Date) => new Date(Math.floor(d.getTime() / 60_000) * 60_000 - (wallClock(d, timeZone)?.minute ?? 0) * 60_000)
    const strip = event === null ? [] : callStrip(stepMarks(stepsKey(skyPlace(venue), kind, event)), skyStep(read), realNow, (d) => formatShortHour(d, timeZone), hourStart)
    const label = scene === null ? 'No sun position for this event' : `The sky toward the ${kind}: ${scene.layers.map((l) => `${l.label}${l.lit ? ', lit' : ''}`).join('; ') || 'no cloud to light'}${scene.fog === null ? '' : '; fog on the horizon'}, the sun ${scene.sun.label}`
    const callWhy = (glassy: boolean) => (
      <div className="spage__callwhy">
        {glassy ? null : <CallStrip cells={strip} />}
        {whyLine === null ? null : (
          <p className="spage__why" data-scene-sentence data-why={whyFrom} {...(whyFrom === 'doubt' ? { 'data-doubt': '' } : whyFrom === 'fog' ? { 'data-fog-line': '' } : {})}>
            {whyLine}
          </p>
        )}
        {/* Batch SIMPLE-6, H13.2: the opposite sky, a line of its own, only when its own rule holds and the call stands. */}
        {face.behind === null ? null : (
          <p className="spage__why spage__behind" data-opposite-sky>
            <span className="spage__behindlabel">Behind you</span> {face.behind}
          </p>
        )}
        {glassy || pink === null ? null : (
          <p className="spage__why spage__behind" data-pink-ocean>
            {pink.text}
          </p>
        )}
        {glassy || better === null || onBestSky === undefined ? null : (
          <button type="button" className="spage__better" data-better-at onClick={() => onBestSky(kind)}>
            {better.text} ›
          </button>
        )}
      </div>
    )
    const picture = SKY_PICTURE_FLAT ? <SkyPicture pic={pic} label={`The sky toward the ${kind}: ${pic?.deck?.label ?? 'no deck to light'}`} /> : <SkyScene scene={scene} label={label} caption={false} />
    const lightRows = kind === 'sunset' ? [golden, colour, blue, fogRow ?? moonRow] : [blue, colour, golden, fogRow ?? moonRow]
    if (SKY_GLASS_PAGE) {
      /*
       * SIMPLE-7, S2.10 (mockup sky_A.png): the call (word, dots, "Peak ~ · look", the range and the cloud), the
       * Color tonight card, The light, the Why · Call today · Moon · Cams tiles, "How was it?". The light rows, the
       * drawing, the why lines and the station's rows are in More details, nothing dropped.
       */
      const cloudType = lead !== null && lead.canvas ? (lead.layer === 'high' ? 'thin high cloud' : LAYER_WORD[lead.layer]) : null
      /* The light is the sun's alone: with no call yet, the event's time is suncalc's (the next one, or one still colouring). */
      const sunEvent =
        event ??
        [0, 1].map((d) => getTimes(new Date(realNow.getTime() + d * 86_400_000), venue.lat, venue.lon)[kind] as Date | undefined).find((t): t is Date => t instanceof Date && !Number.isNaN(t.getTime()) && t.getTime() > realNow.getTime() - 20 * 60_000) ??
        null
      const sunSegs = sunEvent === null ? [] : event !== null ? segs : lightTimeline(kind, sunEvent, lightMarks(kind, sunEvent, (t) => getPosition(t, venue.lat, venue.lon).altitude, twilightEdge(kind, sunEvent, venue.lat, venue.lon)), null, null)
      const bar = sunEvent === null ? null : lightBar(kind, sunEvent, sunSegs, peak)
      const moonAt = moon ?? (sunEvent === null ? null : tonightMoon(sunEvent, venue.lat, venue.lon, timeZone))
      const trendWord = strip.length < 2 ? null : strip[strip.length - 1].step > strip[0].step ? 'building' : strip[strip.length - 1].step < strip[0].step ? 'fading' : 'steady'
      /* SIMPLE-8, 1.4: this event's cams, the ones facing its sun within 60° (src/core/camPick.ts eventSkyCams), not the sky now's. */
      const camsHere = camList === null || sunEvent === null ? null : eventSkyCams(venue, camList, sunEvent).cams
      const tiles: (SkyTile | null)[] = [
        /* SIMPLE-8, 4.4: with nothing seen toward the sun after first light, no why at all (src/core/skyFace.ts). */
        whyLine === null ? null : { k: 'why', label: 'Why', body: <p className="sglass__tileline sglass__why">{whyLine}</p> },
        /* SIMPLE-8, 1.4: Call today only once this phone kept two calls for the event (an earlier hour and now). */
        strip.length < CALL_TILE_MIN ? null : {
          k: 'call',
          label: 'Call today',
          body:
            strip.length === 0 ? (
              <p className="sglass__tileline">— · no earlier call kept on this phone</p>
            ) : (
              <>
                <CallStrip cells={strip} />
                {trendWord === null ? null : <p className="sglass__tileline">{trendWord}</p>}
              </>
            ),
        },
        {
          k: 'moon',
          label: 'Moon',
          body:
            moonAt === null ? (
              <p className="sglass__tileline">—</p>
            ) : (
              <>
                <span className="sglass__moon" aria-hidden="true">
                  <MoonDrawing lit={moonAt.lit} waxing={moonAt.waxing} size={36} />
                </span>
                <p className="sglass__tileline">
                  <b>
                    {Math.round(moonAt.lit * 100)}% · {moonAt.up ? 'up' : 'down'}
                  </b>
                  {moonAt.up ? (moonAt.set === null ? null : <span> sets {clock(moonAt.set.at)} {moonAt.set.compass}</span>) : moonAt.rise === null ? null : <span> rises {clock(moonAt.rise.at)} {moonAt.rise.compass}</span>}
                </p>
              </>
            ),
        },
        {
          k: 'cams',
          label: 'Cams',
          body:
            camsHere === null ? (
              <p className="sglass__tileline">{camsFailed ? 'The cam list didn’t load' : 'Finding the cams…'}</p>
            ) : camsHere.length === 0 ? (
              <p className="sglass__tileline">No cam facing the {kind} within {distanceWords(CAM_MAX_KM, miles)}</p>
            ) : (
              <>
                {/* SIMPLE-8, 4.4: one line per cam, its name and the arrow out; where it faces is in its label. */}
                {camsHere.slice(0, 2).map((x) => (
                  <a key={x.cam.id} className="sglass__cam" href={x.cam.url} target="_blank" rel="noopener noreferrer" aria-label={`${x.cam.name}, faces ${compassPoint(x.cam.facing as number)}, opens its owner's page`} data-event-cam={x.cam.id}>
                    <b>{x.cam.name}</b>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
                {camsHere.length <= 2 ? null : (
                  <button type="button" className="sglass__more" onClick={() => goTab('now')}>
                    {camsHere.length - 2} more ›
                  </button>
                )}
              </>
            ),
        },
      ]
      return {
        hero: {
          eyebrow: event === null ? word : `${eventDayWord(kind, event, realNow, timeZone)} · ${word} ${clock(event)}`,
          value: headValue,
          /* The cloud the call speaks of, on the line with the peak and the look (never the pink: that is its own line). */
          sub: cloudType === null || event === null ? sub : `${sub} · ${cloudType}`,
          shared,
          after: <StepMeter read={read} />,
        },
        children: (
          <>
            <ColorTonightCard venue={venue} now={realNow} kind={kind} event={event ?? sunEvent} call={oneSkyCall(read)} miles={miles} timeZone={timeZone} pink={pink?.text ?? null} saved={saved} onOpen={onBestSky === undefined ? undefined : () => onBestSky(kind)} />
            {better === null || onBestSky === undefined ? null : (
              <button type="button" className="spage__better" data-better-at onClick={() => onBestSky(kind)}>
                {better.text} ›
              </button>
            )}
            <LightBarCard bar={bar} clock={(d) => clock(d)} />
            <SkyTiles label={`The ${kind}`} tiles={tiles.filter((t): t is SkyTile => t !== null)} callsKept={strip.length} />
            <HowWasIt venue={venue} timeZone={timeZone} placeName={placeName} kind={kind} event={event} now={realNow} forecast={stepRecorded(read)} />
          </>
        ),
        rows: [],
        onMore: () => setMoreOpen((o) => !o),
        actions: onViewfinder === undefined ? [] : [{ label: 'Viewfinder', onClick: onViewfinder }],
        after: moreOpen ? moreSection(kind, { rows: lightRows, why: callWhy(true), picture }) : undefined,
        safety: 'Forecasts can be wrong · look first',
      }
    }
    return {
      hero: {
        eyebrow: event === null ? word : `${eventDayWord(kind, event, realNow, timeZone)} · ${word} ${clock(event)}`,
        value: headValue,
        sub,
        shared,
        after: <StepMeter read={read} />,
      },
      children: callWhy(false),
      rowsFirst: true,
      chart: picture,
      rows: lightRows,
      onMore: () => setMoreOpen((o) => !o),
      actions,
      after: moreOpen ? moreSection(kind) : undefined,
      safety: 'Forecasts can be wrong · look first',
    }
  }

  /*
   * "MORE DETAILS" (Batch SIMPLE-4, Section 5.8): one short section on this
   * page, the numbers src/core/skyEventDetails.ts words. The old Sky color page
   * is a row in it only with Settings › Show forecast details on.
   */
  function moreSection(kind: Kind, moved?: { rows: readonly TapInRow[]; why: ReactNode; picture: ReactNode }) {
    const c = calls[kind]
    const { event, read, verdict, sun, lead } = c
    const near = fresh !== null && event !== null && event.getTime() - realNow.getTime() <= 3 * 3_600_000 ? deckOf(fresh.sky.groups) : null
    const deck =
      near !== null && near.amount !== 'FEW'
        ? { baseFt: near.baseFt, measured: true, by: fresh?.sky.station ?? null, coverPct: null, reachKm: null }
        : lead !== null && lead.canvas
          ? { baseFt: lead.heightM * 3.28084, measured: lead.heightM !== DECK_HEIGHT_M[lead.layer], by: null, coverPct: lead.cover, reachKm: lead.reachKm }
          : null
    const stationDeck = fresh === null ? null : deckOf(fresh.sky.groups)
    const details = eventDetails({
      colorFrom: read?.colorFrom ?? null,
      colorTo: read?.colorTo ?? null,
      deepest: read?.peak ?? lead?.times?.deepest ?? null,
      forecast: verdict !== null || read !== null,
      deck,
      sunDeg: sun === null ? null : sun.azimuth,
      gap: read?.confirmed === true ? 'open' : (lead?.gap ?? null),
      station:
        fresh === null
          ? null
          : {
              name: skyStation(fresh.sky),
              at: fresh.at,
              words: `${stationDeck === null ? (fresh.sky.clear ? 'none under 12,000 ft' : (stationWord(fresh.sky) ?? '—')) : `${AMOUNT_WORD[stationDeck.amount].toLowerCase()} ${ft(stationDeck.baseFt)}`}`,
              ageMin: Math.max(0, Math.round((realNow.getTime() - fresh.at.getTime()) / 60_000)),
            },
      stationAsked,
      miles,
      clock: (d) => clock(d),
    })
    return (
      <section ref={moreRef} className="tipage__card spage__more" aria-label="More details" data-sky-more>
        {/* SIMPLE-7, S2.10: what the page used to show under the call, moved here whole: the light rows, the why lines, the drawing. */}
        {moved === undefined ? null : (
          <>
            {moved.rows.map((r) => (
              <div key={r.label} className="tipage__row" data-sky-more-row={r.label}>
                <span className="tipage__label">{r.label}</span>
                <span className="tipage__val">
                  <b>{r.value}</b>
                  {r.detail === undefined ? null : <span className="tipage__detail"> {r.detail}</span>}
                </span>
              </div>
            ))}
            {moved.why}
            <div className="spage__morepic">{moved.picture}</div>
          </>
        )}
        <p className="spage__morewin num">{details.window}</p>
        {event === null ? null : <SkyPreview venue={venue} timeZone={timeZone} at={event} now={() => realNow} kind={kind} show="strip" miles={miles} />}
        <ul className="spage__morewhy">
          {details.why.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        {forecastDetails && onDetail !== undefined ? (
          <button type="button" className="tipage__row tipage__row--tap" data-forecast-details onClick={() => onDetail('fire')}>
            <span className="tipage__label">Forecast details</span>
            <span aria-hidden="true">›</span>
          </button>
        ) : null}
      </section>
    )
  }

  /* -------------------------------------------------------------- Night */
  function nightView() {
    if (night === null) return { hero: { eyebrow: 'Moon tonight', value: '…' }, rows: [], safety: 'Moon times computed on this phone' }
    const m = night.tonight
    const r = night.rows
    const date = (d: Date) => new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(d).replace(',', '')
    const mw = r.milkyWay
    const sub = [
      m.up ? (m.rise === null ? 'Up now' : `Up since ${clock(m.rise.at)}`) : m.rise === null ? 'No moonrise in the next two days' : `Rises ${clock(m.rise.at)} ${m.rise.compass}`,
      m.set === null ? null : `sets ${clock(m.set.at)} ${m.set.compass}`,
    ]
      .filter((x) => x !== null)
      .join(' · ')
    const out: TapInRow[] = [
      { label: 'Next full', value: date(r.nextFull.at), detail: clock(r.nextFull.at) },
      { label: 'Next new', value: date(r.nextNew.at), detail: clock(r.nextNew.at) },
      { label: 'Darkest nights', value: dayRangeWords(r.darkest.from, r.darkest.to), detail: 'new moon ±3 days' },
      mw.tonight.window !== null
        ? { label: 'Milky Way', value: 'Core up tonight', detail: `${clock(mw.tonight.window.from)}–${clock(mw.tonight.window.to)}` }
        : { label: 'Milky Way', value: 'Core not up', detail: mw.next?.window == null ? 'not in the next 150 nights' : `back ${date(mw.next.window.from)}` },
      r.shower === null ? { label: 'Next shower', value: '—' } : { label: 'Next shower', value: r.shower.shower.name, detail: `peak ${dayRangeWords(r.shower.nights[0], r.shower.nights[1])}` },
    ]
    if (SKY_GLASS_PAGE) {
      /*
       * SIMPLE-7, S2.10 (mockup sky_night_A.png): one answer from the moon and the sun's height
       * (src/core/skyNightHead.ts), the next moment, the two weeks, then four tiles. Every number is
       * src/core/moonNights.ts's; no cloud is read here, so nothing says the night is clear.
       */
      const head = nightHead(night, tonightDate(realNow, venue.lat, venue.lon, timeZone), darkTonight, (d) => clock(d))
      const sh = r.shower
      const tiles: SkyTile[] = [
        { k: 'dark', label: 'Dark nights', body: <p className="sglass__tileline"><b>{dayRangeWords(r.darkest.from, r.darkest.to)}</b> new moon ±3 days</p> },
        { k: 'meteors', label: 'Meteors', body: sh === null ? <p className="sglass__tileline">—</p> : <p className="sglass__tileline"><b>{sh.shower.name}</b> peak {dayRangeWords(sh.nights[0], sh.nights[1])} · moon {Math.round(sh.lit * 100)}%</p> },
        {
          k: 'milkyway',
          label: 'Milky Way',
          body:
            mw.tonight.window !== null ? (
              <p className="sglass__tileline"><b>Core up tonight</b> {clock(mw.tonight.window.from)}–{clock(mw.tonight.window.to)}</p>
            ) : (
              <p className="sglass__tileline"><b>Core not up</b> {mw.next?.window == null ? 'not in the next 150 nights' : `back ${date(mw.next.window.from)}`}</p>
            ),
        },
        { k: 'full', label: 'Full moon', body: <p className="sglass__tileline"><b>{date(r.nextFull.at)}</b> {clock(r.nextFull.at)}</p> },
      ]
      return {
        hero: { eyebrow: 'Tonight', value: head.word, sub: head.line, subData: { 'data-night-head': '' } },
        children: (
          <>
            {night.moments.length === 0 ? (
              <section className="tipage__card snight__moments" aria-label="Next moment">
                <p className="snight__label">Next moment</p>
                <p className="sglass__line">— · no big moonrise or moonset at sunrise in the next 30 days</p>
              </section>
            ) : (
              <SkyNightMoments night={night} venue={venue} now={realNow} clock={(d) => clock(d)} onPlan={onPlan === undefined ? undefined : (at) => onPlan('sky-night', at)} max={1} title="Next moment" />
            )}
            <SkyNightStrip night={night} />
            <SkyTiles label="The nights ahead" tiles={tiles} />
          </>
        ),
        rows: [],
        ...(SKY_SUN_MOON_NIGHT_PAGE && onDetail !== undefined ? { onMore: () => onDetail('now') } : {}),
        safety: 'Computed on this phone',
      }
    }
    return {
      hero: { eyebrow: `Moon tonight · ${m.waxing ? 'waxing' : 'waning'}`, value: `${Math.round(m.lit * 100)}% lit`, sub },
      children: (
        <>
          <SkyNightMoon night={night} />
          <SkyNightStrip night={night} />
          <SkyNightMoments night={night} venue={venue} now={realNow} clock={(d) => clock(d)} onPlan={onPlan === undefined ? undefined : (at) => onPlan('sky-night', at)} />
        </>
      ),
      rows: out,
      ...(SKY_SUN_MOON_NIGHT_PAGE && onDetail !== undefined ? { onMore: () => onDetail('now') } : {}),
      safety: 'Moon times computed on this phone',
    }
  }
}

/* --------------------------------------------------------- Now's cams */
const WHY_WORD = { sun: 'faces the sun', deck: 'faces the deck', nearest: 'nearest' } as const

function NowCams({ cams, failed = false, miles, showRoad, onShowRoad }: { cams: SkyNowCams | null; failed?: boolean; miles: boolean; showRoad: boolean; onShowRoad: () => void }) {
  /* Batch SIMPLE-3, Sections 3.3 and 3.7: whole miles (or km), "here" under a kilometre, never "0 ft" (src/core/cloudLayerName.ts). */
  const dist = (km: number) => (km < 1 ? 'here' : distanceWords(km, miles))
  if (cams === null && failed) return <p className="snow__none">The cam list didn’t load. It is asked again when you next open Sky.</p>
  if (cams === null) return <p className="snow__none">Finding the cams near you…</p>
  const big = cams.big
  return (
    <section className="snow" aria-label="Sky cams">
      {/*
       * Batch SIMPLE-5, C2: the cams in a row under the call, the one facing the sun first; none is the hero.
       * Batch SIMPLE-3, Section 3.7: every cam is a link out to its owner's page; nothing of it is fetched, shown or kept here.
       */}
      {big === null && cams.strip.length === 0 ? (
        <p className="tipage__card snow__none">No sky cam within {distanceWords(CAM_MAX_KM, miles)}.</p>
      ) : (
        <ul className="snow__strip">
          {[...(big === null ? [] : [big]), ...cams.strip].map((x, i) => (
            <li key={x.cam.id}>
              <a className="snow__small" href={x.cam.url} target="_blank" rel="noopener noreferrer" title={x.cam.name} data-embed={String(x.cam.embed)} {...(i === 0 && big !== null ? { 'data-cam': x.cam.id } : {})}>
                <b>{x.cam.name}</b>
                <span>
                  {i === 0 && big !== null && cams.bigWhy !== null ? `${WHY_WORD[cams.bigWhy]} · ` : ''}
                  {camKind(x.cam).replace(' cam', '')} · {x.cam.facing === null ? dist(x.km) : compassPoint(x.cam.facing)} ↗
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {cams.hiddenRoadOnlyCount === 0 ? null : (
        <button type="button" className="snow__showall" aria-expanded={showRoad} onClick={onShowRoad}>
          {showRoad ? 'Hide the road-only cams' : `${cams.hiddenRoadOnlyCount} road-only cam${cams.hiddenRoadOnlyCount === 1 ? '' : 's'} hidden · Show all`}
        </button>
      )}
      {!showRoad ? null : (
        <ul className="snow__road">
          {cams.road.map((x) => (
            <li key={x.cam.id}>
              <a href={x.cam.url} target="_blank" rel="noopener noreferrer" data-embed={String(x.cam.embed)}>
                {x.cam.name} · {dist(x.km)} ↗
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
