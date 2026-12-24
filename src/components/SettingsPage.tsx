import { useCalendarFeed } from '../lib/calendarFeedSetting.ts'
import { feedPath } from '../core/calendarFeed.ts'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { NUMERALS_NOTE } from '../core/numerals.ts'
import type { Drone } from '../core/kit.ts'
import { ACTIVITIES, type Activity } from '../core/homeDay.ts'
import { activitiesShown, ACTIVITY_LINES, ACTIVITY_WORDS, useActivities } from '../lib/activities.ts'
import { personasShown, PERSONA_LINES, PERSONA_WORDS, useHomeShow, usePersona } from '../lib/persona.ts'
import { everythingTiles, justWeather, movePickUp, showEverything, togglePick, toggleTile, type HomeTile, type Pick } from '../core/homePicks.ts'
import { ACTIVITY_MULTI, HOME_FISH_TILE, PICKER_ONE_TAP } from '../config/flags.ts'
import { versionLine, type BuildCheck } from '../lib/build.ts'
import { readHome, writeHome, type Home } from '../lib/home.ts'
import { locateOnce, locateWords, useLocateAttempts } from '../lib/locateOnce.ts'
import { formatClock } from '../core/timezone.ts'
import { GROUP_OPTIONS, usePlaceGroups, type Place } from '../lib/placeGroups.ts'
import { openPrivacy } from '../lib/privacyRoute.ts'
import { openCredits } from '../lib/creditsRoute.ts'
import { seenHosts } from '../lib/privacy.ts'
import { SURF_OPTIONS, useSurfSetting } from '../lib/surfSetting.ts'
import { useTouchDebug } from '../lib/touchDebug.ts'
import { debugMemoryLine, onIOS } from '../lib/quality3d.ts'
import { readSpeedFacts, speedLine } from '../lib/homeSpeed.ts'
import { clearErrors, ERROR_LOG_MAX, onErrors, readErrors, type LoggedError } from '../lib/errorLog.ts'
import { clearFailedFetches, failedFetchLine, FETCH_LOG_MAX, onFailedFetches, readFailedFetches } from '../lib/fetchLog.ts'
import { errorReport } from '../core/errorReport.ts'
import { copyText, gpuFacts } from '../lib/gpuInfo.ts'
import { BUILD_ID } from '../lib/build.ts'
import { useFlyOnIphone, useLabs3D } from '../lib/labs3d.ts'
import { formatWind, type Units } from '../lib/units.ts'
import { ACCURACY_EMPTY, ACCURACY_HOW, accuracyView } from '../lib/accuracyWords.ts'
import { readBoard } from '../lib/scoreboardStore.ts'
import { deletePack, loadPacks, onPacksChanged, packBytes, type VenuePack } from '../lib/venuePack.ts'
import { useNearMeSetting } from '../lib/nearMe.ts'
import { useLiveSkySetting } from '../lib/liveSkySetting.ts'
import { useForecastDetails } from '../lib/forecastDetailsSetting.ts'
import { useGoAlertSetting } from '../lib/goAlert.ts'
import { COPY_N, netCopyText, netEntries, netLines, netRow, onNet } from '../lib/netLog.ts'
import { connectivity } from '../lib/connectivity.ts'
import { API_KEY_SAY, ApiKeyField } from './ApiKeyField.tsx'
import { ActivityIcon } from './ActivityIcon.tsx'
import { BuildStamp } from './BuildStamp.tsx'
import { Page } from './Page.tsx'
import { KeptExplained, KeptSection } from './KeptSection.tsx'
import type { PlansKeep } from './PlansSection.tsx'
/*
 * SIMPLE-8b 1.5: Settings › Plans is its own download, asked for when Settings draws it. Imported here
 * directly it pulled src/lib/planKeep.ts (and the offline packs' code it shares a chunk with) into the
 * planner's own chunk, and the planner's sheet gestures failed the gesture audit (10 Dec gate).
 */
const PlansSection = lazy(() => import('./PlansSection.tsx').then((m) => ({ default: m.PlansSection })))
import { Segmented, Toggle } from './ui.tsx'
import type { ReadFile } from '../lib/scoutFile.ts'
import '../styles/settings.css'

/*
 * SETTINGS v2 (Batch Map, Section 6; board docs/mockups/SettingsV2.png), in
 * the one style (src/components/ui.tsx): glass groups on the sky, coloured
 * icon tiles, real toggles, segmented units. In this order:
 *
 *   What I do        the five activities, each a tile and a toggle
 *   My spot          Home spot, Use my location
 *   Units            Wind kt / mph / km/h, Height ft / m, Temp, Time
 *   My gear          Camera + lenses, the drone with its rated wind
 *   Alerts           Sky calls in my calendar, Special light near me
 *   Labs             3D and Fly (testing): off by default on an iPhone, on elsewhere (Batch SIMPLE-4, Section 0)
 *   My data · on this phone only
 *                    Back up to a file, What leaves my phone, More ›,
 *                    About, Debug, Last errors
 *   the version      a tap shows About, a long press Debug
 *
 * More › holds what left the main list: restore, export, clear, storage and
 * what is kept when space runs short, the AI key, wind in m/s, the coast and
 * inland overrides (Auto stays the behaviour), the numbers on the map and
 * the saved venues. The map's own rows (imagery, terrain, labels, the wind
 * drawing) are in the map's sheet. Everything is kept on this phone.
 */
interface Props {
  /** Batch H: the venue for the opt-in calendar feed's address (rounded there to 2 decimals). */
  feedPlace?: { lat: number; lon: number } | null
  units: Units
  onUnits: (next: Units) => void
  showNumbers: boolean
  onShowNumbers: (on: boolean) => void
  /** The venue as it stands, for "Make this home". */
  venue: { lat: number; lon: number; name: string } | null
  place: Place
  drone: Drone | null
  showTerrain: boolean
  onShowTerrain: (on: boolean) => void
  showLabels: boolean
  onShowLabels: (on: boolean) => void
  newBuild: BuildCheck
  onHow: () => void
  onAbout: () => void
  /** Settings › About › Show the home page (Batch F): the cover again, as on a first run. */
  onShowHome: () => void
  onKit: () => void
  onExport: () => void
  /** An older "Export everything" file (kit, units, spots), read back by Restore (src/lib/scoutFile.ts). */
  onImport?: (file: ReadFile) => string
  /** SIMPLE-8b 1.5: Settings › Plans, Back up plans and Restore (src/components/PlansSection.tsx). */
  plans?: PlansKeep
  onClose: () => void
}

/* The calendar feed's address: webcal, so the phone offers to subscribe (src/core/calendarFeed.ts). */
function feedAddress(place: { lat: number; lon: number } | null | undefined): string | null {
  if (place == null || typeof window === 'undefined') return null
  return `webcal://${window.location.host}${feedPath(place.lat, place.lon)}`
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="set2__sec" aria-label={title}>
      <p className="set2__title">{title}</p>
      <div className="set2__card">{children}</div>
    </section>
  )
}

function Row({ label, sub, value, onClick, lead, end }: { label: string; sub?: string; value?: ReactNode; onClick?: () => void; lead?: ReactNode; end?: ReactNode }) {
  const inner = (
    <>
      {lead}
      <span className="set2__text">
        <span className="set2__label">{label}</span>
        {sub === undefined ? null : <span className="set2__sub">{sub}</span>}
      </span>
      {value === undefined ? null : <span className="set2__value">{value}</span>}
      {onClick === undefined ? null : <span className="set2__chev" aria-hidden="true">›</span>}
      {end}
    </>
  )
  return onClick === undefined ? <div className="set2__row">{inner}</div> : <button type="button" className="set2__row set2__row--tap" onClick={onClick}>{inner}</button>
}

const mb = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`

/** The board's units: wind without m/s (that is under More). */
const MAIN_WIND = [
  { id: 'kt', label: 'kt' },
  { id: 'mph', label: 'mph' },
  { id: 'kmh', label: 'km/h' },
] as const
const HEIGHT = [
  { id: 'ft', label: 'ft' },
  { id: 'm', label: 'm' },
] as const
const TEMP = [
  { id: 'F', label: '°F' },
  { id: 'C', label: '°C' },
] as const
const CLOCK = [
  { id: '12', label: '12 h' },
  { id: '24', label: '24 h' },
] as const

function WhatIDo() {
  const [picked, setPicked] = useActivities()
  const on = (a: Activity) => picked === null || picked.includes(a)
  const toggle = (a: Activity, next: boolean) => {
    const now = picked ?? [...ACTIVITIES]
    const list = next ? [...now.filter((x) => x !== a), a] : now.filter((x) => x !== a)
    /* At least one stays: nothing picked is everything shown, which a last toggle off would not say. */
    if (list.length > 0) setPicked(list)
  }
  return (
    <>
      {activitiesShown().map((a) => (
        <Row
          key={a}
          label={ACTIVITY_WORDS[a]}
          sub={ACTIVITY_LINES[a]}
          lead={
            <span className={`set2__tile set2__tile--${a}`}>
              <ActivityIcon activity={a} className="set2__icon" />
            </span>
          }
          end={<Toggle on={on(a)} label={ACTIVITY_WORDS[a]} onChange={(n) => toggle(a, n)} />}
        />
      ))}
    </>
  )
}

/*
 * Batch SIMPLE-2, Section 2: WHAT I DO, ONE ANSWER. The five, as rows; a
 * tap makes that one the persona (src/lib/persona.ts): the home's tile
 * order and its moment. Batch M's toggles (WhatIDo above) are behind
 * ACTIVITY_MULTI.
 */
function MyPersona() {
  const [persona, setPersona] = usePersona()
  return (
    <>
      {/* Batch SIMPLE-5, addendum 6, G3: Fish only with its flag on (src/lib/persona.ts personasShown). */}
      {personasShown().map((p) => (
        <Row
          key={p}
          label={PERSONA_WORDS[p]}
          sub={PERSONA_LINES[p]}
          lead={
            <span className={`set2__tile set2__tile--${p}`}>
              <ActivityIcon activity={p} className="set2__icon" />
            </span>
          }
          value={persona === p ? <span data-persona-on={p}>✓ first</span> : ''}
          onClick={persona === p ? undefined : () => setPersona(p)}
        />
      ))}
    </>
  )
}

/*
 * Batch SIMPLE-6, H4.6 and H1.3: WHAT I DO, PICK ALL THAT APPLY. The
 * picker's toggles (Surf, Shoot, Drone, Just weather; Fish with its flag),
 * in the order picked, each picked one with ↑ to move it up: the home's
 * order follows. Then "Show on home", one on/off per tile: the same stored
 * list (src/lib/persona.ts HOME_SHOW_KEY), so the two never disagree.
 * Weather is always on. Every tap is kept at once and the home redraws from
 * the store (useSyncExternalStore), no Save.
 */
const TILE_WORDS: Record<HomeTile, string> = { sky: 'Sky', drone: 'Drone', wind: 'Wind', tide: 'Tide', surf: 'Surf', fish: PERSONA_WORDS.fish }

function MyPicks() {
  const [stored, setShow] = useHomeShow()
  /* Never asked: the home shows everything, and so does this. */
  const show = stored ?? showEverything(HOME_FISH_TILE)
  const picks = personasShown().filter((p): p is Pick => p !== 'weather')
  const ordered = [...show.picks, ...picks.filter((p) => !show.picks.includes(p))]
  const just = justWeather(show)
  const tiles = everythingTiles(HOME_FISH_TILE)
  return (
    <>
      {ordered.map((p) => {
        const on = show.picks.includes(p)
        const rank = show.picks.indexOf(p)
        return (
          <Row
            key={p}
            label={PERSONA_WORDS[p]}
            sub={on ? `${rank === 0 ? 'leads home' : `${rank + 1}${rank === 1 ? 'nd' : rank === 2 ? 'rd' : 'th'} on home`} · ${PERSONA_LINES[p]}` : PERSONA_LINES[p]}
            lead={
              <span className={`set2__tile set2__tile--${p}`}>
                <ActivityIcon activity={p} className="set2__icon" />
              </span>
            }
            end={
              <>
                {on && rank > 0 ? (
                  <button type="button" className="set2__up" data-pick-up={p} aria-label={`Move ${PERSONA_WORDS[p]} up`} onClick={() => setShow(movePickUp(show, p))}>
                    ↑
                  </button>
                ) : null}
                <Toggle on={on} label={PERSONA_WORDS[p]} feature={`pick-${p}`} onChange={(n) => setShow(togglePick(show, p, n))} />
              </>
            }
          />
        )
      })}
      <Row
        label={PERSONA_WORDS.weather}
        sub="the home is the Weather page"
        lead={
          <span className="set2__tile set2__tile--weather">
            <ActivityIcon activity="weather" className="set2__icon" />
          </span>
        }
        end={<Toggle on={just} label={PERSONA_WORDS.weather} feature="pick-weather" onChange={(n) => setShow(n ? { picks: [], tiles: [] } : showEverything(HOME_FISH_TILE))} />}
      />
      <p className="set2__sub set2__subhead">Show on home</p>
      <Row label="Weather" sub="always on" end={<span className="set2__value" data-tile-on="weather">On</span>} />
      {tiles.map((t) => (
        <Row key={t} label={TILE_WORDS[t]} end={<Toggle on={show.tiles.includes(t)} label={`${TILE_WORDS[t]} on home`} feature={`home-${t}`} onChange={(n) => setShow(toggleTile(show, t, n))} />} />
      ))}
    </>
  )
}

export function SettingsPage(props: Props) {
  const { units, onUnits, venue, drone } = props
  const [more, setMore] = useState(false)
  /* SIMPLE-8, 4.2: How accurate are we?, a page of its own. */
  const [accuracy, setAccuracy] = useState(false)
  /* Batch 3D, Section 0.3: Debug is its own page, from a plain row under About, Last errors, or a long press on the version. */
  const [debug, setDebug] = useState(false)
  const [labs3D, setLabs3D] = useLabs3D()
  const [flyOnIphone, setFlyOnIphone] = useFlyOnIphone()
  const errorCount = useErrors().length
  const [nearMe, setNearMe] = useNearMeSetting()
  const [liveSky, setLiveSky] = useLiveSkySetting()
  const [details, setDetails] = useForecastDetails()
  const [goOn, setGoOn, goPerm] = useGoAlertSetting()
  const [feed, setFeed] = useCalendarFeed()
  const [feedHow, setFeedHow] = useState(false)
  const feedHref = feedAddress(props.feedPlace)
  const [home, setHome] = useState<Home | null>(readHome)
  const [locateLine, setLocateLine] = useState<string | null>(null)
  const locate = () => {
    setLocateLine('Finding you…')
    void locateOnce().then((r) => setLocateLine(r.status === 'ok' ? `Found, ±${Math.round(r.accuracyMeters)} m, not kept` : locateWords(r)))
  }
  /*
   * The version line: a long press (600 ms) shows Debug. On the iPhone (17 Nov)
   * the click that follows the lift opened About on top of it; a press that
   * became a long one swallows its click.
   */
  const press = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressed = useRef(false)
  const down = () => {
    longPressed.current = false
    press.current = setTimeout(() => {
      longPressed.current = true
      setDebug(true)
    }, 600)
  }
  const up = () => {
    if (press.current !== null) clearTimeout(press.current)
    press.current = null
  }

  if (more) return <MorePage {...props} onBack={() => setMore(false)} />
  if (accuracy && venue !== null) return <AccuracyPage venue={venue} units={units} onBack={() => setAccuracy(false)} />
  if (debug) return <DebugPage {...props} onBack={() => setDebug(false)} />

  return (
    <Page title="Settings" className="setpage set2" back brand onClose={props.onClose}>
      <Group title="What I do">
        {ACTIVITY_MULTI ? <WhatIDo /> : PICKER_ONE_TAP ? <MyPersona /> : <MyPicks />}
      </Group>

      <Group title="My spot">
        <Row
          label="Home spot"
          value={home === null ? (venue === null ? 'Not set' : `Make ${venue.name} home`) : home.name}
          onClick={
            venue === null
              ? undefined
              : () => {
                  const next = { lat: venue.lat, lon: venue.lon, name: venue.name }
                  writeHome(next)
                  setHome(next)
                }
          }
        />
        <Row label="Use my location" value={locateLine ?? 'Ask each time'} onClick={locate} />
        {/* SIMPLE-8, 4.2: the phone's own scoreboard for this spot (src/lib/scoreboardStore.ts). */}
        <Row label="How accurate are we?" value={venue === null ? 'No spot yet' : undefined} onClick={venue === null ? undefined : () => setAccuracy(true)} />
      </Group>

      <Group title="Units">
        <Row label="Wind" end={<Segmented label="Wind" value={units.wind === 'ms' ? 'kt' : units.wind} options={MAIN_WIND} onChange={(wind) => onUnits({ ...units, wind })} />} />
        <Row label="Height" end={<Segmented label="Height" value={units.distance} options={HEIGHT} onChange={(distance) => onUnits({ ...units, distance })} />} />
        <Row label="Temp" end={<Segmented label="Temp" value={units.temperature} options={TEMP} onChange={(temperature) => onUnits({ ...units, temperature })} />} />
        <Row label="Time" end={<Segmented label="Time" value={units.clock === 24 ? '24' : '12'} options={CLOCK} onChange={(c) => onUnits({ ...units, clock: c === '24' ? 24 : 12 })} />} />
        {units.wind === 'ms' ? <p className="set2__note">Wind is in m/s (More ›).</p> : null}
        {/* SIMPLE-8, 3.4: "kt" stays across the app, said once here in full. */}
        {units.wind === 'kt' ? <p className="set2__note" data-kt-note>kt = knots, about 1.15 mph each.</p> : null}
      </Group>

      <Group title="My gear">
        <Row label="Camera + lenses" value="Kit" onClick={props.onKit} />
        <Row label="Drone" value={drone === null ? 'Add your drone' : `${drone.name}${drone.maxWindMps === null ? '' : ` · rated ${formatWind(drone.maxWindMps, units.wind)}`}`} onClick={props.onKit} />
      </Group>

      <Group title="Alerts">
        {/* Batch Beach, Section 6: one line for what it does and what it sends; the detail under How it works. */}
        <Row label="Sky calls in my calendar" sub={`Puts sunrise/sunset calls in your calendar · sends your spot rounded to ${units.distance === 'ft' ? '~0.7 mi' : '~1 km'}`} end={<Toggle on={feed} label="Sky calls in my calendar" onChange={setFeed} />} />
        <Row label="How it works" onClick={() => setFeedHow((v) => !v)} />
        {feedHow ? (
          <p className="set2__note" data-feed-how>
            Off unless you switch it on. Your calendar app sends this spot, rounded to {units.distance === 'ft' ? 'about 0.7 mi' : 'about a kilometre'} (0.01° of latitude and longitude), to this app’s server each time it refreshes, about hourly. The server asks the forecast, and in the three hours before a sunrise or sunset the weather stations by their ids, so a call that changes from Maybe to Go or Skip changes in your calendar too; it logs nothing. Vercel’s own request logs keep the request line for an hour. Turn it off here and remove the calendar in your calendar app to stop it.
          </p>
        ) : null}
        {!feed || feedHref === null ? null : (
          <>
            <a className="set2__row set2__row--tap" href={feedHref}>
              <span className="set2__text">
                <span className="set2__label">Subscribe in Calendar</span>
              </span>
              <span className="set2__chev" aria-hidden="true">›</span>
            </a>
            <p className="set2__note">
              Sends {props.feedPlace?.lat.toFixed(2)}, {props.feedPlace?.lon.toFixed(2)} each time your calendar refreshes.
            </p>
          </>
        )}
        <Row label="Special light near me" sub="fog, rainbows, color within 25 mi" end={<Toggle on={nearMe} label="Special light near me" onChange={setNearMe} />} />
        {/* Batch CORE, Section 1.4: local only, opt-in; the phone shows it while the app is open or just put away. */}
        <Row
          label="Go alert"
          sub={goPerm === 'denied' ? 'Notifications are off for this app in the phone’s settings' : goPerm === 'unsupported' ? 'This browser cannot show notifications; add the app to the home screen' : 'When the sky call reaches Likely, 45 min before · while the app is open'}
          end={<Toggle on={goOn} label="Go alert" onChange={setGoOn} />}
        />
        {/* Batch DRONE, Section 6.8: it fires only while the app is open (docs/go-alert.md). */}
        <p className="set2__note" data-go-alert-note>
          Keep ScoutNGo open for Go alerts
        </p>
        {/* Batch LIVE, Section 7.4: the sky at the spot behind the page; the home only until it is approved everywhere. */}
        <Row
          label="Live sky"
          sub="The sky at your spot, drawn behind the page"
          end={
            <span className="ui-seg set2__seg" role="radiogroup" aria-label="Live sky">
              {(['home', 'all', 'off'] as const).map((w) => (
                <button key={w} type="button" role="radio" aria-checked={liveSky === w} className={`ui-seg__opt${liveSky === w ? ' ui-seg__opt--on' : ''}`} onClick={() => setLiveSky(w)}>
                  {w === 'home' ? 'Home' : w === 'all' ? 'All' : 'Off'}
                </button>
              ))}
            </span>
          }
        />
        {/* Batch SIMPLE-4, Section 5.8: the Sky color page's extras, off by default (src/lib/forecastDetailsSetting.ts). */}
        <Row label="Show forecast details" sub="Sky: the model checks, the 5 forecasts, the week of skies, the side view" end={<Toggle on={details} label="Show forecast details" onChange={setDetails} />} />
      </Group>

      {/* Batch 3D, Section 0.1; Batch SIMPLE-1, Section 4: on by default everywhere while 3D and Fly are tested; this switch turns them off. */}
      <Group title="Labs">
        <Row label="3D and Fly (testing)" sub="The 3D map and flying the drone in it. Off on an iPhone until it passes its tests there; switch it on to try it." end={<Toggle on={labs3D} label="3D and Fly (testing)" onChange={setLabs3D} />} />
        {/* SIMPLE-8 (9 Dec, Jwilly): an iPhone is not given Test flight unless this is on (src/core/threeDGuard.ts flyStart); off by default, shown on an iPhone only. */}
        {onIOS() && <Row label="Test flight on iPhone" sub="Try flying the drone in 3D here · may close the app on a phone with less memory" end={<Toggle on={flyOnIphone} label="Test flight on iPhone" onChange={setFlyOnIphone} />} />}
      </Group>

      {props.plans === undefined ? null : (
        <Group title="Plans">
          <Suspense fallback={null}>
            <PlansSection {...props.plans} />
          </Suspense>
        </Group>
      )}

      <Group title="My data · on this phone only">
        <Row label="Back up to a file" value="One file" onClick={props.onExport} />
        <Row label="What leaves my phone" onClick={openPrivacy} />
        <Row label="Data & credits" onClick={openCredits} />
        <Row label="More" sub="restore, export, clear, storage, AI key" onClick={() => setMore(true)} />
        {/* Batch QA, Section 1: About was a tap on the version line only; it is a row. */}
        <Row label="About" value={versionLine()} onClick={props.onAbout} />
        {/* Batch 3D, Section 0.3 (Jwilly, 17 Nov): neither way into Debug worked on the iPhone; a plain row. */}
        <Row label="Debug" onClick={() => setDebug(true)} />
        {/* Batch CORE, Section 2: the phone's own error log, on the Debug page; this row only while it holds any. */}
        {errorCount === 0 ? null : <Row label="Last errors" value={String(errorCount)} onClick={() => setDebug(true)} />}
      </Group>

      <button
        type="button"
        className="set2__version"
        onPointerDown={down}
        onPointerUp={up}
        onPointerLeave={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (longPressed.current) longPressed.current = false
          else props.onAbout()
        }}
      >
        {versionLine()}
      </button>
    </Page>
  )
}

/* ------------------------------------------------- How accurate are we? */

/*
 * SIMPLE-8, 4.2 (docs/our-record.md A): this spot's mean miss, ours at each
 * lead, the blend and each model, the last 7 days, from the phone's own
 * scoreboard. Under 24 scored hours, "Not enough yet" and the count.
 */
function AccuracyPage({ venue, units, onBack }: { venue: { lat: number; lon: number; name: string }; units: Units; onBack: () => void }) {
  const [view] = useState(() => accuracyView(readBoard(venue), new Date(), units))
  return (
    <Page title="How accurate are we?" className="setpage set2" back onClose={onBack}>
      <Group title={venue.name}>
        <p className="set2__note set2__acc-head" data-accuracy-head>
          {view.headline}
        </p>
        {view.enough ? (
          <div className="set2__acc" role="table" aria-label="Mean miss">
            <div className="set2__acc-row set2__acc-row--head" role="row">
              <span role="columnheader" />
              <span role="columnheader">{view.heads.temp}</span>
              <span role="columnheader">{view.heads.wind}</span>
              <span role="columnheader">{view.heads.sky}</span>
            </div>
            {view.rows.map((r) => (
              <div key={r.label} className="set2__acc-row" role="row" data-accuracy-row>
                <span role="rowheader" className="set2__acc-label">
                  {r.label}
                </span>
                {[r.temp, r.wind, r.sky].map((c, i) => (
                  <span key={i} role="cell" className="set2__acc-cell">
                    <span className="set2__acc-miss">{c.miss}</span>
                    <span className="set2__acc-n">{c.n}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <p className="set2__note" data-accuracy-empty>
            {ACCURACY_EMPTY}
          </p>
        )}
        <p className="set2__note" data-accuracy-blend>
          {view.blendLine}
        </p>
      </Group>
      <p className="set2__note">{ACCURACY_HOW}</p>
    </Page>
  )
}

/* ------------------------------------------------------------- More › */

function MorePage(props: Props & { onBack: () => void }) {
  const { units, onUnits, place } = props
  const [groups, setGroups] = usePlaceGroups()
  const [surf, setSurf] = useSurfSetting()
  const [packs, setPacks] = useState<VenuePack[]>(loadPacks)
  useEffect(() => onPacksChanged(() => setPacks(loadPacks())), [])
  const [deleting, setDeleting] = useState<string | null>(null)
  return (
    <Page title="More" className="setpage set2" back onClose={props.onBack}>
      <Group title="Back up and restore">
        <KeptSection onImportScout={props.onImport} />
        <Row label="Export everything" value="One file" onClick={props.onExport} />
        <Row label="Clear this phone" onClick={openPrivacy} />
      </Group>
      <Group title="Storage">
        <div className="set2__note">
          <KeptExplained />
        </div>
        {packs.length === 0 ? <Row label="Saved venues" value="None" /> : null}
        {packs.map((p) => (
          <Row
            key={p.id}
            label={p.name}
            value={mb(packBytes(p))}
            end={
              deleting === p.id ? (
                <button type="button" className="ui-round ui-round--words set2__del" onClick={() => void deletePack(p.id).then(() => setDeleting(null))}>
                  Delete it
                </button>
              ) : (
                <button type="button" className="ui-round ui-round--words set2__del" onClick={() => setDeleting(p.id)}>
                  Delete
                </button>
              )
            }
          />
        ))}
      </Group>
      <Group title="AI key and model">
        <p className="set2__note">{API_KEY_SAY}</p>
        <ApiKeyField compact />
      </Group>
      <Group title="Units, more">
        <Row label="Wind in m/s" end={<Toggle on={units.wind === 'ms'} label="Wind in m/s" onChange={(on) => onUnits({ ...units, wind: on ? 'ms' : 'kt' })} />} />
      </Group>
      <Group title="Coast and inland">
        <Row label="Here" value={place === 'coast' ? 'Coast' : place === 'inland' ? 'Inland' : 'Not known yet'} />
        <Row label="Water cards" end={<Segmented label="Water cards" value={groups.water} options={GROUP_OPTIONS} onChange={(water) => setGroups({ ...groups, water })} />} />
        <Row label="Land cards" end={<Segmented label="Land cards" value={groups.land} options={GROUP_OPTIONS} onChange={(land) => setGroups({ ...groups, land })} />} />
        <Row label="Surf" end={<Segmented label="Surf" value={surf} options={SURF_OPTIONS} onChange={setSurf} />} />
        <p className="set2__note">Auto: Water within 2 km of the sea or a big lake, Land anywhere else.</p>
      </Group>
      <Group title="On the map">
        <Row label="Numbers on the map" sub={NUMERALS_NOTE} end={<Toggle on={props.showNumbers} label="Numbers on the map" onChange={props.onShowNumbers} />} />
      </Group>
    </Page>
  )
}

/* ------------------------------------------------------------- Debug */

/** The phone's last errors, newest first (src/lib/errorLog.ts): for a screenshot; nothing is sent. */
function useErrors(): LoggedError[] {
  const [list, setList] = useState(readErrors)
  useEffect(() => onErrors(() => setList(readErrors())), [])
  return list
}

/*
 * Batch 3D, Section 0.4: each row opens to its whole message and stack, and
 * Copy all puts the lot on the clipboard as plain text (src/core/errorReport.ts)
 * with the build, the browser and what the graphics said. Nothing is sent.
 */
function LastErrors({ zone }: { zone: string }) {
  const list = useErrors()
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const copyAll = () => {
    const text = errorReport({ build: BUILD_ID, userAgent: navigator.userAgent, gpu: gpuFacts(), errors: list, at: new Date() })
    void copyText(text).then((ok) => setCopied(ok ? 'yes' : 'no'))
  }
  return (
    <div className="set2__errors" aria-label="Last errors">
      <p className="set2__note">Last errors · kept on this phone only · {list.length} of {ERROR_LOG_MAX}</p>
      <ul className="set2__log set2__errlog">
        {list.length === 0 ? <li>None kept</li> : null}
        {[...list].reverse().map((e, i) => (
          <li key={i}>
            <details className="set2__err">
              <summary>
                <b>
                  {new Date(e.at).toLocaleDateString('en-US', { timeZone: zone, month: 'short', day: 'numeric' })} {formatClock(new Date(e.at), zone)} · {e.where}
                </b>{' '}
                <span className="set2__errmsg">{e.message}</span>
              </summary>
              <p className="set2__errfull">{e.message}</p>
              <p className="set2__errbuild">Build {e.build}</p>
              {e.stack === undefined ? null : <pre className="set2__errstack">{e.stack}</pre>}
            </details>
          </li>
        ))}
      </ul>
      <div className="set2__erracts">
        <button type="button" className="btn btn--small" onClick={copyAll}>
          Copy all
        </button>
        {list.length === 0 ? null : (
          <button type="button" className="btn btn--small" onClick={clearErrors}>
            Clear the list
          </button>
        )}
      </div>
      {copied === null ? null : <p className="set2__note" role="status">{copied === 'yes' ? 'Copied: paste it into a message. Nothing was sent.' : 'This browser would not copy. Press and hold an error to select its text.'}</p>}
    </div>
  )
}

/*
 * Batch SIMPLE-5, Section 0.8: the requests that failed, kept on this phone
 * (src/lib/fetchLog.ts): when, the endpoint (decimals masked, no query), the
 * HTTP status or the error, and whether the phone said it was online.
 */
function FailedRequests({ zone }: { zone: string }) {
  const [list, setList] = useState(readFailedFetches)
  useEffect(() => onFailedFetches(() => setList(readFailedFetches())), [])
  return (
    <div className="set2__errors" aria-label="Requests that failed" data-failed-requests={list.length}>
      <p className="set2__note">Requests that failed · kept on this phone only · {list.length} of {FETCH_LOG_MAX}</p>
      <ul className="set2__log set2__errlog">
        {list.length === 0 ? <li>None kept</li> : null}
        {[...list].reverse().map((e, i) => (
          <li key={i} className="set2__errmsg">
            {failedFetchLine(e, (d) => `${d.toLocaleDateString('en-US', { timeZone: zone, month: 'short', day: 'numeric' })} ${formatClock(d, zone)}`)}
          </li>
        ))}
      </ul>
      {list.length === 0 ? null : (
        <div className="set2__erracts">
          <button type="button" className="btn btn--small" onClick={clearFailedFetches}>
            Clear the requests
          </button>
        </div>
      )}
    </div>
  )
}

/*
 * SIMPLE-8c, P0 (a): THE NETWORK LOG, the last COPY_N requests this session
 * made (src/lib/netLog.ts), newest first: how long ago, the host, the status
 * or the error, its kind (timeout, abort, offline, network), how long it took,
 * and whether the service worker answered. Hosts and timings only: no path,
 * no query, no coordinate. Copy puts the same lines on the clipboard, with the
 * phone's network as the first line. Nothing is sent.
 */
function NetworkLog() {
  /* Redrawn as the log grows; "12s ago" counts from then. */
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => onNet(() => setNow(Date.now())), [])
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const list = [...netEntries()].reverse().slice(0, COPY_N)
  const head = () => netLines(Date.now(), navigator.onLine !== false, connectivity.isOnline(), navigator.serviceWorker?.controller != null, null, 0)[0]
  const copy = () => void copyText(netCopyText(Date.now(), head())).then((ok) => setCopied(ok ? 'yes' : 'no'))
  return (
    <div className="set2__errors" aria-label="Network log" data-net-log={list.length}>
      <p className="set2__note">Network log · this session · last {list.length} of {COPY_N} · hosts and timings only</p>
      <ul className="set2__log set2__errlog">
        {list.length === 0 ? <li>No requests yet</li> : null}
        {list.map((e, i) => (
          <li key={i} className="set2__errmsg">
            {netRow(e, now)}
          </li>
        ))}
      </ul>
      <div className="set2__erracts">
        <button type="button" className="btn btn--small" onClick={copy}>
          Copy
        </button>
      </div>
      {copied === null ? null : <p className="set2__note" role="status">{copied === 'yes' ? 'Copied: paste it into a message. Nothing was sent.' : 'This browser would not copy. Press and hold a line to select its text.'}</p>}
    </div>
  )
}

function DebugPage(props: Props & { onBack: () => void }) {
  const [debugTouch, setDebugTouch] = useTouchDebug()
  const attempts = useLocateAttempts()
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return (
    <Page title="Debug" className="setpage set2" back onClose={props.onBack}>
    <section className="set2__sec set__debug" aria-label="Debug">
      <LastErrors zone={zone} />
      <FailedRequests zone={zone} />
      <div className="set2__card">
        <Row label="Touch log" sub="A box over the map; nothing is sent." end={<Toggle on={debugTouch} label="Touch log" onChange={setDebugTouch} />} />
        {/* Batch FIX, Section 0.3: what the 3D view put on the GPU at its last count, by the app's own count (src/core/gpuBudget.ts). */}
        <Row label={debugMemoryLine()} sub="Our own count of the 3D view's pictures and shapes; the phone's own use is more." />
        {/* Batch SIMPLE-6, H7: how fast this open was (src/lib/homeSpeed.ts), from the page's start. */}
        <Row label={`Speed · ${speedLine(readSpeedFacts())}`} sub="This open, from the page's start: first paint, the home's first number, every tile drawn, requests and size. Nothing is sent." />
        <Row label="Show the home page" onClick={props.onShowHome} />
        <Row label="How it works" onClick={props.onHow} />
      </div>
      <BuildStamp deployed={props.newBuild} />
      <p className="set2__note">Location attempts</p>
      <ul className="set2__log">
        {attempts.length === 0 ? <li>None this session</li> : null}
        {attempts.map((a, i) => (
          <li key={i}>
            {formatClock(new Date(a.at), zone)} {a.words}
          </li>
        ))}
      </ul>
      <NetworkLog />
      <ul className="set2__log">
        <li>Hosts this session: {seenHosts().join(', ') || 'none yet'}</li>
      </ul>
    </section>
    </Page>
  )
}
