import '../styles/search.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { NEAREST_PICKS, nearSpots, roundToKm, savedByDistance } from '../core/knownSpots.ts'
import { distanceMeters, type LatLon } from '../core/geo.ts'
import { nicknameOf } from '../core/placeNicknames.ts'
import { askKey, geoAsk, inChip, localPool, nicknameResults, ownSpots, parseQuery, rankResults, rowQuery, type Group, type Result } from '../core/spotSearch.ts'
import { kindWord, oneList, ROWS_FIRST } from '../core/resultOrder.ts'
import type { Candidate } from '../core/spotFind.ts'
import { mapsLinkWords, parseMapsLink } from '../core/mapsLink.ts'
import { parsePasted, pastedWords } from '../core/pastedPlace.ts'
import { addRecent, clearRecents, readRecents, type Recent } from '../lib/recentSearches.ts'
import type { SpotIn } from '../core/bestSky.ts'
import { keptOsmSpots } from '../lib/bestSkyOsm.ts'
import { LOCATE_FINDING, locateInTap, locateTapWords, type TapLocateResult } from '../lib/locateOnce.ts'
import { isInstalled } from '../lib/displayMode.ts'
import { geocodeAsk, PICKER_SPOTS as OWN, type GeoAnswer } from '../lib/spotSearchData.ts'
import { Chip } from './ui.tsx'
import { distanceWords } from '../core/cloudLayerName.ts'
import { judgeFix, locatedName } from '../core/locatedSpot.ts'
import { bundledPlaceName } from '../core/nearestPlace.ts'
import { bundledPlaces } from '../lib/useBundledPlaceName.ts'
import { PINNED_PLACEHOLDER } from '../lib/search.ts'
import { PICKER_FIRST_MIDSCREEN, PICKER_LOCATE_LIST, PICKER_TABS, PICKER_TRY_CHIPS } from '../config/flags.ts'
import { spotLiveLine } from '../core/spotLiveLine.ts'
import { heldHomeLine } from '../lib/homeLine.ts'

/*
 * WHERE DO YOU SHOOT? (Batch I, Section 1; board "BATCH I · first run").
 *
 * The first run, and the spot switcher at the top of Today: no map and no
 * pin. Search a town, a beach or a zip; or use the phone's location once,
 * rounded to about a kilometre before it is kept (on this phone only); then
 * the spots the app knows near there, each with the way it faces. One tap
 * and Today is that spot's.
 */
/* KNOWN (the cams, a place once) and OWN (our spots) live in src/lib/spotSearchData.ts, so the address test searches the same lists. */
const CHIPS: readonly { id: 'all' | Group; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'spot', label: 'Spots' },
  { id: 'beach', label: 'Beaches' },
  { id: 'town', label: 'Towns' },
]
/* Batch SIMPLE-3, Section 3.3: in miles (the app's default), through src/core/cloudLayerName.ts; "here" within a mile. */
const miles = (km: number | null) => (km === null ? '' : km < 1.6 ? 'here' : distanceWords(km, true))
/* G4: the app's own spots for "nearest": the surf spots and the cams' beaches and piers, one row a place (src/lib/spotSearchData.ts). */
const CURATED = OWN.map((s) => ({ id: s.id, name: s.name, at: s.at, facing: s.facing, state: s.state }))
/* G4: the US coast, for towns when no location was given: every spot the app knows is on it. */
const COAST = OWN.map((s) => s.at)
/* SIMPLE-8, 4.14: as map apps search: from two letters, a quarter second after the last key. */
export const MIN_CHARS = 2
export const DEBOUNCE_MS = 250
/* A recent pick, searched on the phone with your own spots. */
const recentCandidate = (r: Recent, i: number): Candidate => ({ id: `recent-${i}`, name: r.name, aliases: [], where: r.where, at: r.at, note: 'recent', source: 'saved' })
/* SIMPLE-8, 4.14: each row says the town, then how it faces; a note that only repeats the kind is left out. SIMPLE-8b, 1.11: what it is is the row's small kind word (kindWord), not a section. */
const rowSub = (r: Result) => [r.where, r.note === 'pier' || r.note === 'recent' || r.note === 'your spot' ? null : r.note].filter((x) => x !== null && x !== undefined && x !== '').join(' · ')

interface SpotPickerProps {
  title: string
  /** The spots kept on this phone, offered first when switching. */
  saved: readonly { id: string; name: string; at: LatLon }[]
  /** Where to look for known spots before anything is searched (the current venue), or null. */
  around: LatLon | null
  /** Words already in the search box (a test renders the picker with them). */
  initialQuery?: string
  onPick: (at: LatLon, label: string) => void
  onClose?: () => void
  /** "Drop a pin on the map" when nothing is found: opens the map where a long press drops one. Absent: the button is not shown. */
  onDropPin?: () => void
  /** SIMPLE-6, H2: the first run's ‹ back, to the landing page. Absent: no back (the switcher has its ×). */
  onBack?: () => void
}

/* SIMPLE-6, H2.3: general first; a beach is one of the places, not the lead. */
export const PICKER_PLACEHOLDER = 'Town, address, beach or park'
/* SIMPLE-6, H2.4: the first run's empty Your spots, word for word. */
export const PICKER_EMPTY_FIRST = "No spots yet. Search above, or use your location once to see what's near you."

export function SpotPicker({ title, saved, around, initialQuery = '', onPick, onClose, onDropPin, onBack }: SpotPickerProps) {
  const [query, setQuery] = useState(initialQuery)
  /* Batch 3D, Section 2: the map's spots already kept on this phone, read once, searched by name; nothing is asked. */
  const [osm, setOsm] = useState<SpotIn[]>([])
  useEffect(() => {
    let live = true
    void keptOsmSpots().then((s) => {
      if (live) setOsm(s)
    })
    return () => {
      live = false
    }
  }, [])
  const searchBox = useRef<HTMLInputElement | null>(null)
  /* Batch SIMPLE-3, Section 0.4: a modal: Escape closes it, back to the screen it was opened over (src/lib/spotPick.ts); the first run's has no way out but a pick. */
  useEffect(() => {
    if (onClose === undefined) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  /* The geocoders' answer, kept with the words it answers: an answer to older words is not shown (E7). */
  const [online, setOnline] = useState<{ text: string; result: GeoAnswer | 'searching' } | null>(null)
  /* `name`: what a located spot is called once picked (Batch SIMPLE-4, 3.5: never "Near you", src/core/locatedSpot.ts). */
  const [centre, setCentre] = useState<{ at: LatLon; label: string; name?: string } | null>(around === null ? null : { at: around, label: 'here' })
  const [locating, setLocating] = useState<string | null>(null)
  const [chip, setChip] = useState<'all' | Group>('all')
  /* SIMPLE-8b, 1.11: eight rows, then "More" for the rest; a new search starts at eight again. */
  const [moreFor, setMoreFor] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  /* When nothing is found: a pasted maps link, read on the phone (src/core/mapsLink.ts); nothing is sent or opened. */
  const [link, setLink] = useState('')
  const linked = useMemo(() => parseMapsLink(link), [link])

  /* SIMPLE-8, 4.14: a position pasted or typed (a pair, degrees and minutes, a maps link, a plus code), read on the phone: a row of its own, nothing asked. */
  const pasted = useMemo(() => parsePasted(query), [query])
  const pastedAt = pasted !== null && !('short' in pasted) ? pasted : null
  /* SIMPLE-8, 4.14: the last 10 places picked here, on this phone only (src/lib/recentSearches.ts). */
  const [recents, setRecents] = useState<Recent[]>(() => readRecents())
  /* SIMPLE-8, 4.14: from two letters (it was three), as map apps do; under that there is nothing to search: no list, derived rather than kept. */
  const searching = query.trim().length >= MIN_CHARS && pasted === null
  /* Batch Map, Section 2: the words normalised, the region a filter (src/core/spotSearch.ts). */
  const q = useMemo(() => parseQuery(query), [query])
  const from = around ?? centre?.at ?? null
  /* Batch 3D, Section 2: our spots first and on the phone: yours, the surf spots, the starter list, the map's cached spots; fuzzy, with aliases. */
  /* SIMPLE-8c, 7: a nickname ("LBI", "OBX") is a row of its own, found on the phone before anything is asked (src/core/placeNicknames.ts). */
  const own = useMemo(() => (searching ? [...nicknameResults(query, from), ...ownSpots(q, from, OWN, [...localPool(saved, osm), ...recents.map(recentCandidate)])] : []), [searching, query, q, from, saved, osm, recents])
  /* Batch SIMPLE-1, Section 2: an address, when the words are one and nothing here matched them; the words otherwise. */
  const ownFound = own.length > 0
  /*
   * SIMPLE-8c, 7: a nickname is answered on the phone and nothing is asked: the gazetteers do not know "lbi", and
   * asked "long beach island" they read "beach" as a category and answer Long Island, NY (src/core/placeQuery.ts).
   */
  const asked = useMemo(() => (searching && nicknameOf(query) === null ? geoAsk(query, ownFound) : null), [searching, query, ownFound])
  const key = asked === null ? '' : askKey(asked)
  /* SIMPLE-8, 4.14: Enter asks at once, and asks Nominatim too (as you type only Photon is asked, Nominatim only when Photon has not the name). */
  const [enterFor, setEnterFor] = useState<string | null>(null)
  const entered = enterFor !== null && enterFor === key
  useEffect(() => {
    if (timer.current !== null) clearTimeout(timer.current)
    if (asked === null) return
    const text = askKey(asked)
    const ctl = new AbortController()
    timer.current = setTimeout(
      () => {
        setOnline({ text, result: 'searching' })
        /* Only the typed words go out, with the centre of a town if one was typed: never the venue or the map (src/lib/spotSearchData.ts), and by way of this app's function (src/lib/geoProxy.ts). */
        void geocodeAsk(asked, ctl.signal, entered).then((result) => {
          if (result.status !== 'aborted') setOnline({ text, result })
        })
      },
      entered ? 0 : DEBOUNCE_MS,
    )
    /* The older question is cancelled: its request aborted, its answer never shown (E7). */
    return () => ctl.abort()
    // `asked` is a new object on every keystroke; `key` is the question, and the same question is not asked twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, entered])
  /* SIMPLE-8, 4.14: a pick from the search is kept as a recent, on this phone only, then picked as before (SIMPLE-6, H3: straight home on it). */
  const pickPlace = (r: Recent) => {
    setRecents(addRecent(r))
    onPick(r.at, r.name)
  }

  /*
   * SIMPLE-8b 1.12: "Finding you…" at once, the phone asked inside the tap
   * itself (no await before it), and after 10 s of silence or a refusal the
   * one line that fixes it (src/lib/locateOnce.ts locateInTap). Never a silent
   * nothing. The position stays on the phone: rounded, named from the
   * bundled places, handed to onPick, nothing sent.
   */
  const stopLocate = useRef<(() => void) | null>(null)
  useEffect(() => () => stopLocate.current?.(), [])
  const askLocation = () => {
    setLocating(LOCATE_FINDING)
    /* The keyboard down, so the line under the button is seen. */
    searchBox.current?.blur()
    stopLocate.current?.()
    stopLocate.current = locateInTap((r) => void located(r))
  }
  const located = async (r: TapLocateResult) => {
    if (r.status !== 'ok') {
      setLocating(locateTapWords(r, isInstalled()))
      return
    }
    /* Batch SIMPLE-4, 3.5: a fix the phone itself says is miles out is not a spot (src/core/locatedSpot.ts). */
    const fix = judgeFix(r.accuracyMeters)
    if (!fix.ok) {
      setLocating(fix.words)
      return
    }
    const at = roundToKm(r.at)
    /* Named for the place it is, from what ships with the app; nothing is asked. */
    const named = await bundledPlaces()
      .then(({ spots, towns }) => bundledPlaceName(at, spots, towns))
      .catch(() => null)
    setLocating(null)
    /* SIMPLE-6, H3: straight to the home at the place itself; its spot ⌄ holds the spots near it (Nearby). The list step is behind PICKER_LOCATE_LIST. */
    if (!PICKER_LOCATE_LIST) {
      onPick(at, locatedName(at, named))
      return
    }
    setCentre({ at, label: 'your location', name: locatedName(at, named) })
  }

  /* G4: the six nearest of the app's own spots (src/core/knownSpots.ts), not the cams alone. */
  const near = centre === null ? [] : nearSpots(centre.at, CURATED, NEAREST_PICKS)
  const yours = savedByDistance(centre?.at ?? null, saved)
  /* G4: one live line, only from what the home already holds for its own spot (src/core/spotLiveLine.ts); otherwise none. */
  const held = heldHomeLine()
  const live = (at: LatLon) => spotLiveLine(at, held, Date.now())
  const answer = searching && online !== null && online.text === key ? online.result : null
  const got = answer !== null && answer !== 'searching' && answer.status === 'ok' ? answer : null
  const rq = asked === null ? q : rowQuery(q, asked.place)
  /* SIMPLE-8b, 1.11: ONE list, the match and the miles from here worked out on the phone (src/core/resultOrder.ts): Zeke's 8 mi away before Zekes Island, NC. */
  const results: Result[] = searching ? oneList(rq.words, rankResults(rq, own, got?.rows ?? [], from, got?.addresses ?? [], COAST), from) : []
  const shown = results.filter((r) => !PICKER_TABS || inChip(r, chip))
  const more = moreFor === query.trim()
  const list = more ? shown : shown.slice(0, ROWS_FIRST)
  const firstRun = PICKER_FIRST_MIDSCREEN && !searching && centre === null && saved.length === 0 && query === ''
  const stillLooking = searching && (answer === null || answer === 'searching')
  const lookedAndNone = searching && !stillLooking && results.length === 0 && (answer === null || answer === 'searching' || answer.status === 'ok')
  const couldNotLook = answer !== null && answer !== 'searching' && answer.status === 'failed' && results.length === 0
  /* Either way the paste-a-link way in stays: it needs no signal. */
  const nothingFound = lookedAndNone || couldNotLook

  /*
   * SIMPLE-6, H3: the home's spot ⌄ (a place to look around): Nearby first, then Your spots, then
   * the search; typing puts the answers under the box and the two lists step aside (your own spots
   * are searched with the rest). The first run keeps title, search, location once, Your spots (G4).
   */
  const switcher = around !== null
  const nearBlock =
    centre === null || (centre.label === 'here' && near.length === 0) ? null : (
      <>
        <p className="spick__label">{centre.label === 'here' ? 'Nearby' : `Spots near ${centre.label}`}</p>
        <ul className="spick__list" aria-label="Nearby" data-nearby="">
          {near.map((s) => {
            const line = live(s.spot.at)
            return (
              <li key={s.spot.id}>
                <button type="button" className="spick__row" onClick={() => onPick(s.spot.at, s.spot.name)}>
                  <span className="spick__name">{s.spot.name}</span>
                  <span className="spick__sub">
                    {s.kind} · {miles(s.km)}
                    {s.facingWord === null ? '' : ` · ${s.facingWord}`}
                  </span>
                  {line === null ? null : (
                    <span className="spick__sub spick__live" data-live-line="">
                      {line}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
          {centre.label === 'here' ? null : (
            <li>
              <button type="button" className="spick__row" onClick={() => onPick(centre.at, centre.name ?? centre.label)}>
                <span className="spick__name">{centre.label === 'your location' ? 'Right here' : centre.label}</span>
                <span className="spick__sub">{[centre.name, near.length === 0 ? 'no known spots within 25 mi' : 'the place itself'].filter((x) => x !== undefined).join(' · ')}</span>
              </button>
            </li>
          )}
        </ul>
      </>
    )
  /* G4: Your spots, always there until typing: nearest first with a location, each with its distance and live line; empty, what to do. */
  const yoursBlock = (
    <>
      <p className="spick__label">Your spots</p>
      {yours.length === 0 ? (
        <p className="spick__note spick__empty" data-empty="your-spots">
          {centre === null ? PICKER_EMPTY_FIRST : 'No spots kept yet.'}
        </p>
      ) : (
        <ul className="spick__list" aria-label="Your spots">
          {yours.slice(0, 5).map(({ spot: s, km }) => {
            const line = live(s.at)
            return (
              <li key={s.id}>
                <button type="button" className="spick__row" onClick={() => onPick(s.at, s.name)}>
                  <span className="spick__name">{s.name}</span>
                  {km === null ? null : <span className="spick__sub">{miles(km)}</span>}
                  {line === null ? null : (
                    <span className="spick__sub spick__live" data-live-line="">
                      {line}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )

  return (
    /* Batch DRONE, Section 6.6: the first run (nothing searched, saved or near): the block sits in the middle, not over an empty two-thirds. No "nearest" spots: with no location there is no nearest. */
    <div className={`spick${firstRun ? ' spick--first' : ''}${switcher ? ' spick--switch' : ''}`} role="dialog" aria-label={title}>
      {/* SIMPLE-8b, 1.11/1.12: the title row and the search box are one block pinned at the top, under the status bar; only what is below them scrolls. */}
      <div className="spick__top">
      <div className="spick__head">
        {/* SIMPLE-6, H2.1: the first run's way back to the landing page, the pages' own round ‹ (src/lib/systemBack.ts finds it, so the system Back presses it). */}
        {onBack === undefined ? null : (
          <button type="button" className="dpage__back spick__back" aria-label="Back" onClick={onBack}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        )}
        <p className="spick__title">{title}</p>
        {onClose === undefined ? null : (
          <button type="button" className="spick__x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        )}
      </div>
      <input ref={searchBox} className="spick__search" type="search" inputMode="search" placeholder={PICKER_PLACEHOLDER} enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {
          if (e.key === 'Enter' && key !== '') setEnterFor(key)
        }} aria-label={PICKER_PLACEHOLDER} />
      </div>
      {switcher && !searching ? nearBlock : null}
      {switcher && !searching ? yoursBlock : null}
      {/* SIMPLE-8b 1.12: the button itself says "Finding you…" (the keyboard can cover a line under it); what went wrong is the line under it. */}
      <button type="button" className="spick__locate" onClick={askLocation} data-locating={locating === LOCATE_FINDING ? '' : undefined}>
        {locating === LOCATE_FINDING ? LOCATE_FINDING : 'Use my location once'}
      </button>
      {locating === null || locating === LOCATE_FINDING ? null : (
        <p className="spick__note" role="status" data-locate-line>
          {locating}
        </p>
      )}
      {/* SIMPLE-8, 4.14: a pasted position first, read on the phone; a short link is not opened. */}
      {pastedAt === null ? null : (
        <section className="spick__group" aria-label="Pasted position" data-pasted="">
        <ul className="spick__list">
          <li>
            <button type="button" className="spick__row" onClick={() => pickPlace({ name: pastedAt.label ?? PINNED_PLACEHOLDER, where: '', at: pastedAt.at, type: PINNED_PLACEHOLDER })}>
              <span className="spick__tile spick__tile--place" aria-hidden="true">
                <TileGlyph group="place" />
              </span>
              <span className="spick__text">
                <span className="spick__name">{pastedAt.label ?? PINNED_PLACEHOLDER}</span>
                <span className="spick__sub">{[pastedAt.label === null ? null : PINNED_PLACEHOLDER, pastedWords(pastedAt.at)].filter((x) => x !== null).join(' · ')}</span>
              </span>
              <span className="spick__far">{from === null ? '' : miles(distanceMeters(from, pastedAt.at) / 1000)}</span>
            </button>
          </li>
        </ul>
        </section>
      )}
      {pasted !== null && 'short' in pasted ? (
        <p className="spick__note" role="status">
          {mapsLinkWords({ status: 'short' })}
        </p>
      ) : null}
      {/* SIMPLE-8, 4.14: the last places picked here, kept on this phone only, with a way to clear them. */}
      {query.trim() !== '' || recents.length === 0 ? null : (
        <section className="spick__group" aria-label="Recent" data-recents="">
          <div className="spick__labelrow">
            <p className="spick__label">Recent</p>
            <button
              type="button"
              className="spick__clear"
              onClick={() => {
                clearRecents()
                setRecents([])
              }}
            >
              Clear
            </button>
          </div>
          <ul className="spick__list">
            {recents.map((r) => (
              <li key={`${r.name}|${r.at.lat}|${r.at.lon}`}>
                <button type="button" className="spick__row" onClick={() => pickPlace(r)}>
                  <span className="spick__text">
                    <span className="spick__name">{r.name}</span>
                    <span className="spick__sub">{[r.type, r.where].filter((x) => x !== null && x !== '').join(' · ')}</span>
                  </span>
                  <span className="spick__far">{from === null ? '' : miles(distanceMeters(from, r.at) / 1000)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* Batch CORE, Section 6.5: the empty first page gets a start: a word in the search, the cursor after it for the town. */}
      {!PICKER_TRY_CHIPS || searching || centre !== null || saved.length > 0 || query !== '' ? null : (
        <div className="spick__chips spick__try" role="group" aria-label="Try">
          <span className="spick__tryword">Try</span>
          {(['Beach', 'Park', 'Lake'] as const).map((w) => (
            <Chip
              key={w}
              on={false}
              onClick={() => {
                setQuery(`${w.toLowerCase()} `)
                searchBox.current?.focus()
              }}
            >
              {w}
            </Chip>
          ))}
        </div>
      )}

      {!PICKER_TABS || !searching ? null : (
        <div className="spick__chips" role="group" aria-label="Show">
          {CHIPS.map((c) => (
            <Chip key={c.id} on={chip === c.id} onClick={() => setChip(c.id)}>
              {c.label}
            </Chip>
          ))}
        </div>
      )}
      {list.length === 0 ? null : (
        <section className="spick__group" aria-label="Results" data-results="">
          <ul className="spick__list">
            {list.map((r) => (
              <li key={r.id} data-group={r.group}>
                <button type="button" className="spick__row" onClick={() => pickPlace({ name: r.name, where: r.where, at: r.at, type: r.type ?? null })}>
                  <span className={`spick__tile spick__tile--${r.group}`} aria-hidden="true">
                    <TileGlyph group={r.group} />
                  </span>
                  <span className="spick__text">
                    <span className="spick__name">{r.name}</span>
                    <span className="spick__sub">
                      <span className="spick__kind">{kindWord(r)}</span>
                      {rowSub(r) === '' ? null : ` ${rowSub(r)}`}
                    </span>
                  </span>
                  <span className="spick__far">{miles(r.km)}</span>
                </button>
              </li>
            ))}
          </ul>
          {more || shown.length <= ROWS_FIRST ? null : (
            <button type="button" className="spick__more" onClick={() => setMoreFor(query.trim())}>
              More
            </button>
          )}
        </section>
      )}
      {stillLooking && results.length === 0 ? <p className="spick__note">Searching…</p> : null}
      {nothingFound ? (
        <div className="spick__none">
          <p className="spick__note">{lookedAndNone ? 'Nothing found by that name.' : 'The place search did not answer: no signal, or the service is busy.'}</p>
          <label className="spick__label" htmlFor="spick-link">
            Paste a Google or Apple Maps link
          </label>
          <input id="spick-link" className="spick__search spick__link" type="text" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="maps.google.com/…" value={link} onChange={(e) => setLink(e.target.value)} />
          {linked.status === 'ok' ? (
            <button type="button" className="spick__row spick__linked" onClick={() => onPick(linked.at, linked.label ?? PINNED_PLACEHOLDER)}>
              <span className="spick__name">{linked.label ?? 'The place in that link'}</span>
              <span className="spick__sub">
                {linked.at.lat.toFixed(4)}, {linked.at.lon.toFixed(4)} · read from the link, nothing was sent
              </span>
            </button>
          ) : link.trim() === '' ? null : (
            <p className="spick__note" role="status">
              {mapsLinkWords(linked)}
            </p>
          )}
          {onDropPin === undefined ? null : (
            <button type="button" className="spick__locate" onClick={onDropPin}>
              Drop a pin on the map
            </button>
          )}
        </div>
      ) : null}
      {searching ? <p className="spick__foot">Only the words you type are sent, by way of this app, never your position. Your own and our spots are found on your phone first. Businesses show when their name matches.</p> : null}

      {!switcher ? nearBlock : null}
      {switcher || (searching && yours.length === 0) ? null : yoursBlock}
      <p className="spick__foot">Kept on this phone only. Forecasts are asked for the spot rounded to about 0.7 mi.</p>
    </div>
  )
}

function TileGlyph({ group }: { group: Group }) {
  return (
    <svg viewBox="0 0 24 24" className="spick__glyph" aria-hidden="true">
      {group === 'spot' ? <path d="M3 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 3 2M4 10c3-5 9-6 13-3-3-1-6 0-7 3" /> : group === 'beach' ? <path d="M12 4v16M5 10a7 7 0 0 1 14 0zM3 20h18" /> : group === 'town' || group === 'address' || group === 'place' ? <path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" /> : <path d="M4 9h16l-1 11H5zM8 9V6a4 4 0 0 1 8 0v3" />}
    </svg>
  )
}
