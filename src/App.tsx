import { useBundledPlaceName } from './lib/useBundledPlaceName.ts'
import { lazyPage, preloadPages } from './lib/lazyPage.ts'
import { afterHomeDrawn } from './lib/homeSpeed.ts'
import { afterPaint, installTilePress, takeTileTap } from './lib/tapGuard.ts'
import { seaReach } from './lib/coast.ts'
import { placeKeyOf, resolveReach } from './lib/placeMemory.ts'
import { showSurf, SURF_COAST_M, useSurfSetting } from './lib/surfSetting.ts'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type ConeMode } from './lib/coneMode.ts'
import type { MapHandle } from './components/MapView.tsx'
import { NewBuildNotice } from './components/NewBuildNotice.tsx'
import { NUMERALS_DEFAULT } from './core/numerals.ts'
import { keepMinute } from './core/clockMinute.ts'
import { NumeralsProvider } from './lib/numerals.tsx'
import type { LatLon } from './core/geo.ts'
import { planFramePoints } from './core/planFrame.ts'
import { DEFAULT_ALTITUDE_FEET } from './core/air.ts'
import type { ShotType } from './core/shotType.ts'
import type { ShootKind } from './core/shootWindow.ts'
import { chipWindow, type WindowSource } from './lib/chipWindow.ts'
import {
  allowedPlatforms,
  DEFAULT_PLATFORM_FILTER,
  placeBlockedBy,
  platformCounts,
  showsPlatform,
  type PlatformFilter,
} from './core/platformFilter.ts'
import { DEFAULT_KIT, kitCounts, type KitProfile } from './core/kit.ts'
import { defaultOpticFor } from './core/optics.ts'
import { sharedOptic } from './core/mapLabel.ts'
import { skyLayerOn, type MapPanel } from './core/mapPanel.ts'
import {
  canPackAir,
} from './core/kitPacking.ts'
import { EMPTY_LANDCOVER, type Landcover } from './core/landcover.ts'
import { getSunArc, getSunPosition } from './core/sun.ts'
import { extremesAround, tideStateAt } from './core/tide.ts'
import type { NearItem } from './lib/nearMe.ts'
import { readHome } from './lib/home.ts'
import { yoursChanged, YOURS_CHANGED } from './lib/yoursChanged.ts'
import { useNewBuild } from './lib/useNewBuild.ts'
import { useSkyFrames } from './lib/useSkyFrames.ts'
import { useWind } from './lib/useWind.ts'
import {
  defaultSelection,
  KIT_PROFILE_STORAGE_KEY,
  KIT_STORAGE_KEY,
  reviveKitProfile,
  reviveSelection,
  reviveShelved,
  setShelved,
  SHELVED_STORAGE_KEY,
  withoutShelved,
  type KitSelection,
} from './lib/kitSelection.ts'
import { applyAmendments, readApplied, writeApplied } from './lib/kitAmendments.ts'
import {
  addPosition,
  duplicatePosition,
  movePosition,
  removePosition,
  setAltitude,
  setOptic,
  setShotType,
  setYaw,
} from './lib/positions.ts'
import type { CameraPosition } from './lib/plan.ts'
import {
  GENERATE_STAGES,
  stageIndex,
  stageLabel,
  type GenerationState,
} from './lib/generation.ts'
import {
  mergeSpots,
  newSpotId,
  reviveSpots,
  SPOTS_STORAGE_KEY,
  type Spot,
} from './lib/spots.ts'
import {
  buildPack,
  fingerprintPlan,
  loadPack,
  packMatches,
  savePack,
  windowKeyOf,
  type FieldPack,
} from './lib/fieldPack.ts'
import type { PackBuildState } from './components/FieldPackControl.tsx'
import { parseShotList, type DesiredShot } from './lib/shotList.ts'
import { clampRadius, nextWalkStep, RADIUS_DEFAULT_METERS } from './core/radius.ts'
import { doneSuggests } from './core/shootDone.ts'
import { nextLight } from './core/afterDark.ts'
import { spotNameAt } from './core/spotName.ts'
import { formatClock, formatSpan, formatWallTime, setClockHours, loadZoneTable, venueTimeZone, ZONE_NOT_KNOWN, zoneStandIn } from './core/timezone.ts'
import { useZoneTable } from './lib/useZoneTable.ts'
import { usePersistentState } from './lib/usePersistentState.ts'
import { DEFAULT_UNITS, reviveUnits, type Units } from './lib/units.ts'
import {
  placeKey,
  shortVenueLabel,
  venueLabel,
  venueNameFor,
} from './core/venueName.ts'
import { useTide } from './lib/useTide.ts'
import { lowTideNearest } from './lib/lowTide.ts'
import { useVenueCache } from './lib/useVenueCache.ts'
import { atPrivacy, closePrivacy } from './lib/privacyRoute.ts'
import { atCredits, closeCredits } from './lib/creditsRoute.ts'
import { diedIn } from './lib/errorLog.ts'
import { BACK_TO_2D, failedWords, MEMORY_TITLE } from './core/threeDGuard.ts'
import { ScreenBoundary, ScreenFailCard } from './components/ScreenBoundary.tsx'
import { buildScoutFile, saveScoutFile, scoutFilename, type FileKit, type ReadFile } from './lib/scoutFile.ts'
import { openPlanLink, SHARE_PREFIX } from './lib/planShare.ts'
import { replaceUrlNow } from './lib/urlWrite.ts'
import type { MenuRows, MenuTarget } from './components/Menu.tsx'
import type { HomeTarget } from './components/Home.tsx'
import { TileHome as TileHomeView, type TileTarget } from './components/TileHome.tsx'
import { steady } from './lib/steady.tsx'
import { LAST_LAYER_KEY, parseLastLayer, type WeatherMapLayer } from './core/weatherMapRoute.ts'
import { mapDoor } from './core/mapDoor.ts'
import { useFogRain } from './lib/useFogRain.ts'
import { followSurface, openSpotPick, openSpotPickClosing, spotPickShown, spotSurface, type SpotPick } from './lib/spotPick.ts'
import { spotKey } from './core/spotSkill.ts'
import { pickerDue, useHomeShow, usePersona } from './lib/persona.ts'
import { homeToast, showEverything, showForPicks } from './core/homePicks.ts'
import { HOME_TOAST_MS, homeToastOnce } from './lib/homeToast.ts'
import { useHomePlanDoor } from './lib/homePlanDoor.ts'
import { doneTileHint, markTileHintDue, tileHintDue } from './lib/tileHint.ts'
import { savedHere } from './core/savedHere.ts'
import { OPEN_SKY_EVENT, OPEN_WEATHER_EVENT } from './lib/pageEvents.ts'
import { weatherDoor, type WeatherLanding } from './lib/weatherDoor.ts'
import { homeOrder, showsDrone, showsPhotoTools, useActivities } from './lib/activities.ts'
import { homeCardsShown } from './core/homeCards.ts'
import { viewfinderPreset } from './core/viewfinderPreset.ts'
import { shouldOpenBriefing } from './lib/briefingOpen.ts'
import { backToNow, openingScrub, resumeGoesToNow } from './lib/backToNow.ts'
import { retrying } from './lib/retrying.ts'
import { planForNow } from './lib/planForNow.ts'
import { useNow } from './lib/useNow.ts'
import { pathToMenuItem, type MenuItem } from './lib/menu.ts'
import { keepsHome, menuDrawer, returnsHome, type DrawerKind } from './lib/settingsNav.ts'
import { askPlanner, FIELD, MAP, planOnMap, plannerOnMap, setupFor, shownMode, spent, startView, whilePlanning, type PlannerDoor, type View } from './lib/planner.ts'
import { ACTIVITY_MULTI, DAY_SHEET_FIRST, HOME_FISH_TILE, HOME_OLD, PICKER_ONE_TAP, PLANNER_EXTRA_DOORS, PLAN_SHOOT_V2, PLAN_V2_BY_HAND, WHAT_BEFORE_WHERE } from './config/flags.ts'
import { droneDoor, skyNightDoor, type PlanDoorFrom } from './core/planDoor.ts'
import { deviceTimeZone, zoneForScreen } from './core/timezone.ts'
import { mapHandoff, momentDate, momentOnMap, newPlan, pickMoment, revivePlan, type PlanMoment, type PlanPosition, type ShootPlan } from './core/shootPlan.ts'
import { cameraPositions } from './lib/planHandoff.ts'
import { momentChips } from './core/shotMoments.ts'
import { SHOOT_PLAN_STORAGE_KEY } from './lib/shootPlanStore.ts'
import { readKitAsked, writeKitAsked } from './lib/kitAsked.ts'
import { readKitFile } from './lib/kitImport.ts'
import { placeOf, shownGroups, usePlaceGroups } from './lib/placeGroups.ts'
import {
  blockedReason,
  setupGap,
  type Mode,
  type ModeAvailability,
  type SetupTarget,
} from './lib/mode.ts'
import {
  CALIBRATION_VENUE,
  defaultVenue,
  hasErrors,
  resolveWindow,
  subjectAcrossMeters,
  validateVenue,
  laancHere,
  withLaanc,
  withApprovedCeiling,
  approvedCeilingHere,
  venueLatLon,
  withCoordinates,
  type VenueDraft,
} from './lib/venue.ts'
import {
  addMark,
  allMarks,
  makeMark,
  MARKS_STORAGE_KEY,
  removeMark,
  reviveMarks,
  updateMark,
} from './lib/marks.ts'
import type { MarkKind, SiteMark } from './core/siteMark.ts'
import { kitLine } from './core/kitLine.ts'
import { windHeightFor } from './core/windHeight.ts'
import type { SkyLayerKind } from './core/skyLayer.ts'
import { revivalNote, revivePositions } from './lib/revivePositions.ts'
import { generateBlock } from './lib/generateGate.ts'
import { readLastSetup, writeLastSetup, type LastSetup } from './lib/lastSetup.ts'
import { installSystemBack, systemBackEnv } from './lib/systemBack.ts'
import { installEdgeSwipeBack } from './lib/edgeSwipeBack.ts'
import { isIphoneInstalled } from './lib/displayMode.ts'

/*
 * Batch Polish, Section 1, step 3: the screens past the home are their own
 * downloads, asked for when first opened (the map and 3D, setup, field, the
 * viewfinder, the weather, sky, drone, privacy and Now screens). The home and
 * the menu come with the app.
 */
/*
 * Batch Polish 2, Section 4: not in the first paint's JavaScript. The spot
 * picker carries the coast cams' list and opens on a tap or on the very
 * first run; the landing and the activity picker are first-run screens; Near
 * you is the plan's; the menu opens on a tap (fetched at the first touch).
 */
/** Batch CORE, Section 6.1: what the landing asked to open once first run is done. */
const AFTER_FIRST_RUN_KEY = 'scoutngo.afterFirstRun.v1'
/* Batch DRONE, Section 6.1: long enough for the first screen's own requests to go first. */
const PRELOAD_AFTER_MS = 3000
/*
 * Batch SIMPLE-6, H7: when the app opens on the home, the pages' code waits
 * for every tile drawn and an idle moment (src/lib/homeSpeed.ts
 * afterHomeDrawn), at most this long: on slow 4G it was asked 3 s in, while
 * the home's own forecast was still on the way.
 */
const PRELOAD_HOME_CAP_MS = 20_000
/* Batch SIMPLE-5, C1: a home tile is drawn pressed the moment a finger is on it. */
installTilePress()
/* Batch SIMPLE-5, C1: the home is not rebuilt in the same task as the page opening over it (src/lib/steady.tsx). */
const TileHome = steady(TileHomeView)
/* A zone not known yet waits, as a coordinate with no zone always did (src/lib/chipWindow.ts). */
const notYet = (zone: string | null | typeof ZONE_NOT_KNOWN): string | null => (zone === ZONE_NOT_KNOWN ? null : zone)
const Landing = lazyPage(() => import('./components/Landing.tsx').then((m) => ({ default: m.Landing })))
const NearYou = lazyPage(() => import('./components/NearYou.tsx').then((m) => ({ default: m.NearYou })))
const ActivityPicker = lazyPage(() => import('./components/ActivityPicker.tsx').then((m) => ({ default: m.ActivityPicker })))
const PersonaPicker = lazyPage(() => import('./components/ActivityPicker.tsx').then((m) => ({ default: m.PersonaPicker })))
const PicksPicker = lazyPage(() => import('./components/ActivityPicker.tsx').then((m) => ({ default: m.PicksPicker })))
/* Batch SIMPLE-2, Section 2: the Batch M home, behind HOME_OLD (src/config/flags.ts); loaded only when that flag is on. */
const Home = lazyPage(() => import('./components/Home.tsx').then((m) => ({ default: m.Home })))
const FishPage = lazyPage(() => import('./components/FishPage.tsx').then((m) => ({ default: m.FishPage })))
const FieldReportCard = lazyPage(() => import('./components/FieldReportCard.tsx').then((m) => ({ default: m.FieldReportCard })))
const loadMenu = () => import('./components/Menu.tsx').then((m) => ({ default: m.Menu }))
const Menu = lazyPage(loadMenu)
const SpotPicker = lazyPage(() => import('./components/SpotPicker.tsx').then((m) => ({ default: m.SpotPicker })))
/* Pages that read a venue's zone by its coordinate open once the zone table is in (Batch SIMPLE-8, H7; src/core/timezone.ts). */
const withZones = <T,>(page: Promise<T>): Promise<T> => Promise.all([page, loadZoneTable()]).then(([m]) => m)
/*
 * THE PLANNER'S ARITHMETIC, NOT THE HOME'S (Batch SIMPLE-8, H7): cones,
 * lighting, framing and siting (src/lib/plan.ts and what it imports) are
 * their own download, asked for with the planner and, when a plan is held,
 * once the home is drawn. Held once here so App and the planner's loader
 * share it; App re-renders when it lands (planLibWaiters).
 */
type PlanLib = typeof import('./lib/plan.ts')
let planLibHeld: PlanLib | null = null
const planLibWaiters = new Set<(lib: PlanLib) => void>()
const loadPlanLib = (): Promise<PlanLib> =>
  import('./lib/plan.ts').then((lib) => {
    planLibHeld = lib
    for (const tell of [...planLibWaiters]) tell(lib)
    return lib
  })
const PlanMode = lazyPage(() => withZones(Promise.all([import('./components/PlanMode.tsx'), loadPlanLib()]).then(([m]) => m)).then((m) => ({ default: m.PlanMode })))
const FieldMode = lazyPage(() => Promise.all([import('./components/FieldMode.tsx'), loadPlanLib()]).then(([m]) => m).then((m) => ({ default: m.FieldMode })))
const NowScreen = lazyPage(() => withZones(import('./components/NowScreen.tsx')).then((m) => ({ default: m.NowScreen })))
const SetupMode = lazyPage(() => withZones(import('./components/SetupMode.tsx')).then((m) => ({ default: m.SetupMode })))
/* Batch SIMPLE-5, addendum 6, G2: Kit and Saved over whatever is on screen, not the planner's (src/lib/settingsNav.ts). */
const KitSavedDrawer = lazyPage(() => import('./components/KitSavedDrawer.tsx').then((m) => ({ default: m.KitSavedDrawer })))
const PrivacyPage = lazyPage(() => import('./components/PrivacyPage.tsx').then((m) => ({ default: m.PrivacyPage })))
const CreditsPage = lazyPage(() => import('./components/CreditsPage.tsx').then((m) => ({ default: m.CreditsPage })))
const Viewfinder = lazyPage(() => withZones(Promise.all([import('./components/Viewfinder.tsx'), loadPlanLib()]).then(([m]) => m)).then((m) => ({ default: m.Viewfinder })))
const ViewfinderNeedsPlace = lazyPage(() => import('./components/Viewfinder.tsx').then((m) => ({ default: m.ViewfinderNeedsPlace })))
const DaySheetPage = lazyPage(() => withZones(import('./components/DaySheetPage.tsx')).then((m) => ({ default: m.DaySheetPage })))
const PickShotPage = lazyPage(() => withZones(import('./components/PickShotPage.tsx')).then((m) => ({ default: m.PickShotPage })))
const KitSheet = lazyPage(() => import('./components/KitSheet.tsx').then((m) => ({ default: m.KitSheet })))
const PlanPage = lazyPage(() => withZones(import('./components/PlanPage.tsx')).then((m) => ({ default: m.PlanPage })))
const WeatherPage = lazyPage(() => import('./components/WeatherPage.tsx').then((m) => ({ default: m.WeatherPage })))
const SkyPage = lazyPage(() => import('./components/SkyPage.tsx').then((m) => ({ default: m.SkyPage })))
const SunMoonNightPage = lazyPage(() => import('./components/SunMoonNightPage.tsx').then((m) => ({ default: m.SunMoonNightPage })))
const BestSkyPage = lazyPage(() => import('./components/BestSkyPage.tsx').then((m) => ({ default: m.BestSkyPage })))
const DronePage = lazyPage(() => import('./components/DronePage.tsx').then((m) => ({ default: m.DronePage })))

/*
 * The calibration venue is a DEVELOPER SHORTCUT and means nothing to anyone
 * else, so it is off the screen entirely.
 *
 * Chosen: a query parameter, `?calibration=1`, over a long press on the
 * wordmark. A hidden gesture is undiscoverable for the one person who needs it
 * and is a surprise for everyone else who finds it by accident; a URL is typed
 * deliberately, survives a reload, and is trivially reachable from a test
 * harness, which is where this actually gets used.
 */
const wantsCalibration = (): boolean =>
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('calibration') === '1'

/* The menu without Surf, away from the sea. */

function App() {
  /*
   * THE LAST SETUP, read once at launch: the app opens on the last venue,
   * with last time's answers (src/lib/lastSetup.ts). Null on a first run and
   * in calibration, which has its own venue.
   */
  const [lastSetup] = useState<LastSetup | null>(() => (wantsCalibration() ? null : readLastSetup()))
  const [venue, setVenue] = useState<VenueDraft>(() => {
    if (wantsCalibration()) return CALIBRATION_VENUE
    const fresh = defaultVenue(new Date())
    if (lastSetup === null) return fresh
    const placed = withCoordinates(fresh, lastSetup.at)
    /* The name only if it was resolved for exactly this coordinate. */
    const named = lastSetup.name !== null && lastSetup.name.key === placeKey(placed.latitude, placed.longitude)
    return { ...placed, name: named ? lastSetup.name : null }
  })
  /*
   * Which of the date and window values are still the app's choice rather than
   * the shooter's. Shown on the pills so a default is never mistaken for a
   * decision, and cleared the moment either is edited or a venue is loaded.
   */
  const [defaults, setDefaults] = useState(() => ({
    date: !wantsCalibration(),
    window: !wantsCalibration(),
    /* The venue name, while it is a reverse geocode or a placeholder. */
    name: false,
  }))
  const [positions, setPositions] = useState<CameraPosition[]>([])
  /* Done's ask for Suggest (SIMPLE-8d-1b, 2): set by Done, spent by the effect beside onGenerate. */
  const suggestOnDone = useRef(false)
  const [suggestAsk, setSuggestAsk] = useState(0)

  /*
   * What loading a saved plan had to change to make sense of it, or null.
   * Shown rather than done quietly: silently correcting saved work is how a
   * plan changes under the shooter between one visit and the next.
   */
  /*
   * WHETHER A NAME LOOKUP IS IN FLIGHT.
   *
   * Not part of the venue: it is a fact about the network, not about the
   * place. It only decides whether an absent name reads as "looking" (show
   * the coordinate) or "unknown" (say so).
   */
  const [lookingUpName, setLookingUpName] = useState(false)

  const [positionNote, setPositionNote] = useState<string | null>(null)

  /*
   * WHAT IS DANGEROUS AND WHAT IS IN THE WAY, marked by the shooter.
   *
   * PERSISTED, unlike positions, because a position belongs to a plan and a
   * wire belongs to a place. The wire is still there next year.
   */
  const [marks, setMarks] = usePersistentState<SiteMark[]>(
    MARKS_STORAGE_KEY,
    [],
    (raw) => reviveMarks(raw),
  )

  /*
   * What OSM had mapped of the power network, last time a generate read the
   * area. NOT PERSISTED: it belongs to a bounding box and a moment, and a
   * stale copy would draw wires from a box the shooter has since left.
   */
  const [osmPower, setOsmPower] = useState<SiteMark[]>([])

  /** Everything drawn and everything computed with. OSM first, so mine draw over. */
  const siteMarks = useMemo(() => allMarks(marks, osmPower), [marks, osmPower])

  /*
   * ONE PANEL OVER THE MAP, AT MOST. Two booleans had four states and only
   * three were legal; this type has three and all three are. See
   * src/core/mapPanel.ts for why that is the fix rather than each button
   * remembering to close the other.
   */
  const [mapPanel, setMapPanel] = useState<MapPanel>('none')

  /*
   * The shooter's own choice about the control row, remembered for the
   * session. Null means the rule in src/core/hud.ts decides.
   */
  const showSky = skyLayerOn(mapPanel)

  /*
   * THE LAYERS LIST is a map panel like the other two, so it cannot be open
   * beside them by construction. See src/core/mapPanel.ts.
   */

  /*
   * MARKING MODE. Unlike placing a position, it stays on until it is turned
   * off: a car park with wires down two sides is six marks in a row, and a
   * mode that disarmed between each would be six trips to the button.
   */
  const marking = mapPanel === 'hazards'
  const [markKind, setMarkKind] = useState<MarkKind>('power-line')
  const [markDrawing, setMarkDrawing] = useState<'point' | 'line'>('point')
  const [markDraft, setMarkDraft] = useState<LatLon[]>([])
  const [selectedMarkId, setSelectedMarkId] = useState<string | null>(null)

  const selectedMark = useMemo(
    () => siteMarks.find((mark) => mark.id === selectedMarkId) ?? null,
    [siteMarks, selectedMarkId],
  )

  /** A tap while marking: a point lands straight away, a line gathers vertices. */
  const onMarkAt = useCallback(
    (at: LatLon) => {
      if (markDrawing === 'line') {
        setMarkDraft((current) => [...current, at])
        return
      }
      const mark = makeMark(markKind, { kind: 'point', at })
      setMarks(addMark(marks, mark))
      setSelectedMarkId(mark.id)
    },
    [markDrawing, markKind, marks, setMarks],
  )

  const onFinishLine = useCallback(() => {
    if (markDraft.length < 2) return
    const mark = makeMark(markKind, { kind: 'line', path: markDraft })
    setMarks(addMark(marks, mark))
    setMarkDraft([])
    setSelectedMarkId(mark.id)
  }, [markDraft, markKind, marks, setMarks])

  /*
   * EDITING AN OSM MARK MAKES IT YOURS. Giving a height to a wire OSM mapped
   * is the shooter saying "I have looked at this one", which is a stronger
   * claim than the database made, and it should stop being drawn as a dashed
   * guess. Nothing is lost: the original is still in OSM.
   */
  const onChangeMark = useCallback(
    (id: string, change: Parameters<typeof updateMark>[2]) => {
      if (marks.some((mark) => mark.id === id)) {
        setMarks(updateMark(marks, id, change))
        return
      }
      const adopted = osmPower.find((mark) => mark.id === id)
      if (adopted === undefined) return
      setMarks(updateMark(addMark(marks, { ...adopted, source: 'manual' }), id, change))
    },
    [marks, osmPower, setMarks],
  )

  const onDeleteMark = useCallback(
    (id: string) => {
      setMarks(removeMark(marks, id))
      setSelectedMarkId(null)
    },
    [marks, setMarks],
  )
  const [generation, setGeneration] = useState<GenerationState>({ status: 'idle' })
  /* Real OSM shapes for the generated view. Empty until Overpass answers. */
  const [land, setLand] = useState<Landcover>(EMPTY_LANDCOVER)
  const [siteNote, setSiteNote] = useState<string | null>(null)

  /*
   * WHETHER THE PLAN ON SCREEN WAS GENERATED FROM A FLATTENED MAP.
   *
   * Held from the moment of capture rather than derived from whether terrain
   * is on NOW, because turning terrain on afterwards does not make the plan
   * any better informed about the ridge. See src/core/captureTerrain.ts.
   */
  const [terrainNote, setTerrainNote] = useState<string | null>(null)
  /* 0 at the start of the window, 1 at the end. Starts at the midpoint. */
  const [scrub, setScrub] = useState(0.5)

  /*
   * THE KIT IS THE SHOOTER'S, NOT OURS.
   *
   * It shipped as a constant taken from the brief, which meant buying a lens
   * and being unable to use it. It is now editable state on the device, and
   * DEFAULT_KIT is only the starting point. Every field of view, frame width
   * and standoff band is computed from whatever is in here.
   */
  const [kitProfile, setKitProfile] = usePersistentState<KitProfile>(
    KIT_PROFILE_STORAGE_KEY,
    DEFAULT_KIT,
    (raw) => reviveKitProfile(raw),
  )

  /*
   * REVIVED AGAINST THE SHOOTER'S OWN KIT, not against DEFAULT_KIT.
   *
   * DEFAULT_KIT is only the starting point; the profile above is editable, so
   * a drone or a lens somebody added themselves has an id that DEFAULT_KIT has
   * never heard of. Reviving against the shipped profile stripped those ids on
   * every reload, which left a selection that counted as empty and a Drone chip
   * that could not make an air position. Same bug as the stale spot id, from
   * the other direction: the thing validated against has to be the thing the
   * app actually computes with.
   */
  /*
   * SHELVED GEAR: the shooter's, never offered. Its own list, because it is a
   * fact about owning the gear and not about one shoot; see SHELVED_STORAGE_KEY.
   */
  const [shelved, setShelvedIds] = usePersistentState<string[]>(SHELVED_STORAGE_KEY, [], (raw) =>
    reviveShelved(raw, kitProfile),
  )

  const [kit, setKitStored] = usePersistentState<KitSelection>(
    KIT_STORAGE_KEY,
    /* With no stored bag, everything owned is packed: the stored kit's, not the shipped (empty) one's. */
    defaultSelection(kitProfile, shelved),
    (raw) => reviveSelection(raw, kitProfile, shelved),
  )
  /*
   * EVERY WRITE OF THE BAG GOES THROUGH THE SHELF. Nothing shelved can be put
   * in it, by a toggle, a reset, a spot loading, or a file importing.
   */
  const setKit = useCallback(
    (next: KitSelection) => setKitStored(withoutShelved(next, shelved)),
    [setKitStored, shelved],
  )
  const onShelve = useCallback(
    (id: string, on: boolean) => {
      const next = setShelved(shelved, id, on)
      setShelvedIds(next)
      if (on) setKitStored(withoutShelved(kit, next))
    },
    [shelved, setShelvedIds, setKitStored, kit],
  )

  /*
   * KIT CHANGES ASKED FOR BY NAME, applied to the stored kit once per device.
   * See src/lib/kitAmendments.ts for why this is not an edit to DEFAULT_KIT.
   */
  /* The plan (src/core/shootPlan.ts): its moment is the one "when" the map is handed. On this phone only. */
  const [shootPlan, setShootPlan] = usePersistentState<ShootPlan | null>(SHOOT_PLAN_STORAGE_KEY, null, revivePlan)
  const [kitNote, setKitNote] = useState<string | null>(null)
  useEffect(() => {
    const result = applyAmendments(kitProfile, shelved, readApplied())
    writeApplied(result.applied)
    if (result.said.length === 0) return
    const added = result.profile.lenses
      .filter((lens) => !kitProfile.lenses.some((l) => l.id === lens.id))
      .map((lens) => lens.id)
    /* oxlint-disable react/set-state-in-effect -- a one-time migration of stored state */
    setKitProfile(result.profile)
    setShelvedIds(result.shelved)
    /* A lens added by name is in the bag, like the one it replaces was. */
    setKitStored(
      withoutShelved({ ...kit, lensIds: [...kit.lensIds, ...added] }, result.shelved),
    )
    setKitNote(result.said.join(' '))
    /* oxlint-enable react/set-state-in-effect */
    /* Once, on load: the stored values above are what it reads. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /*
   * THE ONE NAVIGATION STATE. Three modes on a time axis, replacing five tabs
   * plus three sheet detents plus accordions. The sheet keeps its own state
   * inside PlanMode, because it is a detail of that mode rather than of the app.
   */
  /*
   * Batch SIMPLE-1, Section 0: THE PLANNER NEVER OPENS BY ITSELF. A start with
   * no home over it (a link, a reload) used to land in setup, the planner;
   * it lands on the map now. Setup is Menu › Plan a shoot (/setup) or a
   * button that names it. With no place yet there is no map to show, and
   * setup is where the pin goes (src/lib/mode.ts startMode).
   */
  /*
   * Batch SIMPLE-2, Section 0: the view, not a bare mode word. Setup is a
   * PlannerAsk that only a tap makes (src/lib/planner.ts), so a first run's
   * leftover, a URL or anything stored cannot put the planner on screen. The
   * mode on screen is derived: the first run's setup only while there is no
   * place (where the pin goes, as startMode said), otherwise setup only for a
   * real ask.
   */
  const [view, setView] = useState<View>(() => startView(venueLatLon(venue) !== null))
  const mode: Mode = shownMode(view, venueLatLon(venue) !== null)
  /** The map or Field. Setup is never set by name: openPlanner, from a tap. */
  const setMode = useCallback((next: 'plan' | 'field') => setView(next === 'field' ? FIELD : MAP), [])
  /*
   * The first run's setup lasts only while there is no place. A pin set in it
   * (dropped or confirmed) is a tap on the planner, so
   * the wizard carries on to its When and Window steps instead of giving way
   * to the map the moment the place exists.
   */
  const keepFirstRun = useCallback(() => {
    setView((v) => (v.mode === 'setup' && v.ask === null ? setupFor(askPlanner('first-pin'), v) : v))
  }, [])
  /** A tap asked for the planner, at this door. A shut door (PLANNER_EXTRA_DOORS) does nothing. */
  const openPlanner = useCallback((door: PlannerDoor) => {
    const ask = askPlanner(door)
    setView((v) => setupFor(ask, v))
  }, [])
  const [selectedId, setSelectedId] = useState<string | null>(null)

  /*
   * THE ONE INPUT AT THE FRONT OF SETUP. What the shooter typed, what came back,
   * which fields it filled, and any geocoding choice still to be made. The form
   * underneath is filled from this; it is never replaced by it.
   */
  /*
   * How far the shooter can get from the venue, dragged on the setup map. A real
   * constraint, so it becomes a hard ceiling in the prompt and a check on every
   * returned position. See src/core/radius.ts.
   */
  const [reachMeters, setReachMeters] = useState(lastSetup?.reachMeters ?? RADIUS_DEFAULT_METERS)
  const onReach = (meters: number) => setReachMeters(clampRadius(meters))

  /*
   * Whether the first run hint under the pin has been retired. Kept on the
   * device: it answers "can I move this", and once you know, you know.
   */

  /*
   * Preferences, kept on the device. Small on purpose: a setting is a decision
   * the app could not make for you, and every one of these had to earn its
   * place by being genuinely a matter of taste rather than a default we dodged.
   */
  const [settings, setSettings] = usePersistentState<{
    showNumbers: boolean
    showLabels: boolean
    showTerrain: boolean
    showBuildings: boolean
    /*
     * WHICH UNITS EVERY NUMBER RENDERS IN, the chips included. A preference
     * persisting itself, which is the one direction a view control is allowed
     * to write: see docs/failure-modes.md on the kit and the filter.
     */
    units: Units
  }>(
    'scoutngo.settings',
    {
      showNumbers: NUMERALS_DEFAULT,
      showLabels: false,
      showTerrain: false,
      units: DEFAULT_UNITS,
      showBuildings: false,
    },
    (raw) => {
      const stored = raw as { showNumbers?: unknown; showCoords?: unknown } | null
      /*
       * MIGRATED FROM showCoords, WHICH THIS REPLACES RATHER THAN JOINS.
       *
       * The old setting printed the venue's latitude and longitude and
       * nothing else. It was the same idea at one call site, so it becomes
       * this one rather than sitting beside it: two switches for "how much
       * detail" is exactly the two-modes problem in miniature. Anybody who
       * had coordinates on wanted the receipts, so they keep them.
       */
      /*
       * Labels default OFF: the clean image is the point while reading a
       * venue. Remembered, because which job somebody is doing does not
       * change between launches.
       */
      const showLabels = (stored as { showLabels?: unknown } | null)?.showLabels === true
      /*
       * TERRAIN DEFAULTS OFF AND IS REMEMBERED. Off because it costs tiles and
       * frames and most venues are flat enough not to need it; remembered
       * because somebody shooting ridgelines is shooting ridgelines every time.
       */
      const showTerrain = (stored as { showTerrain?: unknown } | null)?.showTerrain === true
      const showBuildings =
        (stored as { showBuildings?: unknown } | null)?.showBuildings === true
      /*
       * UNITS, REVIVED FIELD BY FIELD. A stored object from before units
       * existed has none, and a half-written one could have a wind unit this
       * build does not know; either way the default stands rather than a
       * string nothing can convert reaching a readout.
       */
      const units: Units = reviveUnits((stored as { units?: unknown } | null)?.units)
      if (typeof stored?.showNumbers === 'boolean') {
        return { showNumbers: stored.showNumbers, showLabels, showTerrain, showBuildings, units }
      }
      return {
        showNumbers: stored?.showCoords === true,
        showLabels,
        showTerrain,
        showBuildings,
        units,
      }
    },
  )

  /*
   * THE CLOCK THE WHOLE APP WRITES IN, set from the stored units during
   * render rather than in an effect, so the first paint is already in the
   * shooter's clock. Idempotent. See formatClock in src/core/timezone.ts.
   */
  setClockHours(settings.units.clock)

  const [pinHintDone, setPinHintDone] = usePersistentState<boolean>(
    'scoutngo.pinHintDone',
    false,
    (raw) => raw === true,
  )

  /* The setup map has its own handle; PLAN keeps mapHandle for its capture. */
  const setupMap = useRef<MapHandle>(null)

  /*
   * A PIN IS NEVER ACCEPTED AUTOMATICALLY.
   *
   * Searching "atlantic park virginia beach" returned exactly one Nominatim
   * result, a neighbourhood four kilometres inland, and the app took it. One
   * result is not one right answer. Every geocoded pin now lands here first, is
   * flown to, and has to be confirmed, with dragging as the real correction.
   */
  const [pendingPin, setPendingPin] = useState<{ at: LatLon; label: string } | null>(null)


  /* A pasted shot list, if one was sent. Editable lines. */
  const [shotListText, setShotListText] = useState('')
  const [desiredShots, setDesiredShots] = useState<DesiredShot[]>([])
  const [showSun, setShowSun] = useState(true)
  const [showArc, setShowArc] = useState(false)
  const [coneMode, setConeMode] = useState<ConeMode>('none')
  /* Multi select. Empty means no filter, which shows every lens. */
  const [lensFilters, setLensFilters] = useState<string[]>([])
  const [isolatedId, setIsolatedId] = useState<string | null>(null)

  const [spots, setSpots] = usePersistentState<Spot[]>(SPOTS_STORAGE_KEY, [], reviveSpots)

  /*
   * THE ONE FILE, OUT AND IN. Kit, shelved gear, units and spots. Kit and
   * units replace what is here, because a backup is the kit; spots are added,
   * because two devices' spots are both worth keeping. See src/lib/scoutFile.ts.
   */
  const onExportAll = () =>
    saveScoutFile(
      buildScoutFile({
        kit: { profile: kitProfile, selection: kit, shelved },
        units: settings.units,
        spots,
      }),
      scoutFilename('backup'),
    )
  /* Batch SIMPLE-5 G1: Kit › Import kit reads the same file shape as Restore, kit part only. */
  const importKit = (fileKit: FileKit): string => {
    setKitProfile(fileKit.profile)
    setShelvedIds(fileKit.shelved)
    setKitStored(withoutShelved(fileKit.selection, fileKit.shelved))
    return 'kit replaced'
  }
  const onImportFile = (file: ReadFile): string => {
    const did: string[] = []
    if (file.kit !== null) did.push(importKit(file.kit))
    if (file.units !== null) {
      setSettings({ ...settings, units: file.units })
      did.push('units replaced')
    }
    if (file.spots.length > 0) {
      setSpots(mergeSpots(spots, file.spots))
      did.push(`${file.spots.length} ${file.spots.length === 1 ? 'spot' : 'spots'} added`)
    }
    return `Imported: ${did.join(', ')}.`
  }

  const mapHandle = useRef<MapHandle>(null)

  const errors = useMemo(() => validateVenue(venue), [venue])
  /* Batch SIMPLE-8, H7: the zone table comes after the first paint; until then no window (src/lib/venue.ts resolveWindow), and every clock in the stand-in zone is a dash. */
  const zoneReady = useZoneTable()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const venueWindow = useMemo(() => resolveWindow(venue), [venue, zoneReady])
  /* The zone the screens print in: the venue's; the phone's where the venue has none (as before); the stand-in, which prints no clock, while the table is on its way. */
  const shownZone = venueWindow?.timeZone ?? (zoneReady ? Intl.DateTimeFormat().resolvedOptions().timeZone : zoneStandIn())
  /*
   * KEYED ON THE COORDINATE, NOT THE VENUE OBJECT. Anything else about the
   * venue changing (its name filled in, its window) made a new centre with
   * the same numbers, and the 3D view, keyed on it, tore down its engine and
   * built it again while it was open: a second white flash and a second load.
   */
  const point = venueLatLon(venue)
  const centre = useMemo(() => (point === null ? null : { lat: point.lat, lon: point.lon }), [point?.lat, point?.lon]) // eslint-disable-line react-hooks/exhaustive-deps
  /*
   * ONE PIN. It is the thing being shot: it centres the map, it anchors the sun
   * and tide and timezone, and every cone bearing is measured to it. There used
   * to be a second "subject" coordinate that defaulted to this one and could be
   * moved separately, which put two near-identical white marks a few metres
   * apart with nothing to say which was which.
   */
  const aim = centre

  /*
   * THE PLACE AROUND THE VENUE, in one Overpass request (src/lib/place.ts):
   * the coastline the elevation both views read is cleaned against, and the
   * buildings and trees the 3D view draws. Saved on the phone once fetched.
   */
  useEffect(() => {
    /* Batch Polish, Section 1: the place's code (buildings, the tile reader) is its own download, not the home's. */
    let live = true
    void import('./lib/place.ts').then((m) => {
      if (!live) return
      if (centre === null) m.clearPlace()
      else void m.loadPlace(centre)
    })
    return () => {
      live = false
    }
  }, [centre])

  /*
   * THE TIME BAR OPENS AT NOW on the shoot day, and in the middle of the
   * window on any other (src/lib/backToNow.ts openingScrub). Again whenever
   * the place, the day or the window changes.
   */
  /* A day picked on the Tide sheet: the bar opens at its sunrise, not at now. */
  const jumpTo = useRef<number | null>(null)
  useEffect(() => {
    const target = jumpTo.current
    jumpTo.current = null
    if (target !== null) {
      const w = resolveWindow(venue)
      if (w !== null) {
        setScrub((target - w.start.getTime()) / Math.max(60_000, w.end.getTime() - w.start.getTime()))
        return
      }
    }
    setScrub(openingScrub(venue, new Date()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venue.latitude, venue.longitude, venue.date, venue.startTime, venue.endTime, zoneReady])

  /*
   * "PLAN FOR NOW" when the saved window is over or in the other half of the
   * day (src/lib/planForNow.ts). Offered, never applied without a tap.
   */
  const clockNow = useNow(60_000)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const planNowOffer = useMemo(() => planForNow(venue, clockNow), [venue, clockNow, zoneReady])
  /*
   * SIMPLE-8d-1b, 2: AFTER DARK, NO "PLAN FOR NOW". Now is not a shoot once
   * the light is over; the wizard defaulted to the next light and the map
   * says "Sun's down · next light 7:07a" instead (src/core/afterDark.ts).
   */
  const nextLightNow = useMemo(
    () => (centre === null || venueWindow === null ? null : nextLight(clockNow, centre.lat, centre.lon, venueWindow.timeZone)),
    [centre, venueWindow, clockNow],
  )
  const planNowShown = nextLightNow === null ? planNowOffer : null
  /*
   * PLAN A SHOOT v2 (plan2-12): the plan map's first chip is the plan's
   * moment ("Wed 23 · 4:22p"), not the next sunrise after now, while the map
   * is on the moment's spot and day (src/core/shootPlan.ts momentOnMap).
   */
  const momentChip = useMemo(() => {
    const m = momentOnMap(shootPlan, centre, venue.date)
    if (m === null || centre === null) return null
    const chips = momentChips(m, centre.lat, centre.lon)
    return { value: chips[0].text, spoken: chips.map((c) => c.text).join(', ') }
  }, [shootPlan, centre, venue.date])
  const onPlanForNow = useCallback(() => {
    if (planNowOffer === null) return
    setVenue((current) => ({ ...current, ...planNowOffer }))
  }, [planNowOffer])

  /* The moment the scrubber is sitting on. */
  const scrubbedAt = useMemo(() => {
    if (venueWindow === null) return null
    const span = venueWindow.end.getTime() - venueWindow.start.getTime()
    return new Date(venueWindow.start.getTime() + span * scrub)
  }, [venueWindow, scrub])

  const sun = useMemo(
    () =>
      scrubbedAt === null || centre === null
        ? null
        : getSunPosition(scrubbedAt, centre.lat, centre.lon),
    [scrubbedAt, centre],
  )

  /* Sunrise and sunset bearings for the overlay, also straight from core. */
  const sunOverlay = useMemo(() => {
    if (sun === null || scrubbedAt === null || centre === null) return null
    return {
      azimuth: sun.azimuth,
      shadowBearing: sun.shadowBearing,
      arc: getSunArc(scrubbedAt, centre.lat, centre.lon),
    }
  }, [sun, scrubbedAt, centre])

  /*
   * HOW WIDE THE SUBJECT IS, OR NULL BECAUSE NOBODY SAID.
   *
   * Null travels all the way down. classifyFraming makes no comparison, the
   * card prints the frame width on its own and the map carries no flag. The
   * alternative, which is what this replaced, was a hidden 60 m and a red badge
   * on every position of a drone shoot.
   */
  const subjectMeters = useMemo(() => subjectAcrossMeters(venue), [venue])

  /*
   * The planner's arithmetic, once it is here (loadPlanLib above). Every
   * screen that shows the plan loads it with its own code (the planner, the
   * field, the viewfinder), and the pages' preload after the home
   * is drawn brings it too; App hears it land.
   */
  const [planLib, setPlanLib] = useState<PlanLib | null>(() => planLibHeld)
  useEffect(() => {
    if (planLib !== null) return
    let live = true
    const tell = (lib: PlanLib) => {
      if (live) setPlanLib(() => lib)
    }
    planLibWaiters.add(tell)
    if (planLibHeld !== null) tell(planLibHeld)
    return () => {
      live = false
      planLibWaiters.delete(tell)
    }
  }, [planLib])

  /* Cones, bearings, lighting, framing and siting, all from src/core/. */
  const plan = useMemo(
    () =>
      aim === null || sun === null || planLib === null
        ? []
        : planLib.planPositions(
            positions,
            aim,
            sun,
            land,
            kit.bodyIds,
            reachMeters,
            centre,
            kitProfile,
            subjectMeters,
            { marks: siteMarks, date: venue.date },
          ),
    [
      positions,
      aim,
      sun,
      land,
      kit.bodyIds,
      reachMeters,
      centre,
      kitProfile,
      subjectMeters,
      siteMarks,
      venue.date,
      planLib,
    ],
  )

  /*
   * Coverage is computed from the PLANNED positions, so it is live. Drag the one
   * position that was on the far bank back across the river and the cluster
   * warning comes back, which is the honest behaviour.
   */
  const planCoverage = useMemo(() => (planLib === null ? null : planLib.assessPlan(plan)), [plan, planLib])

  /*
   * Tide for the venue and the shoot date. Fetched once per day and venue, not
   * per scrubber drag: see the dependency note in useTide.
   */
  const tide = useTide(centre, venueWindow?.middle ?? null)

  /* Turns falling inside the window, for the scrubber marks and the prompt. */
  const tideExtremes = useMemo(() => {
    if (tide.status !== 'ok' || venueWindow === null) return []
    return extremesAround(tide.predictions.extremes, venueWindow.start, venueWindow.end)
      .inWindow
  }, [tide, venueWindow])

  /*
   * THE LOW WATER THE CHIP SHOWS: the one nearest the window, not only one
   * inside it. See src/lib/lowTide.ts for why "inside" read "no data".
   */
  const lowTide = useMemo(() => {
    if (tide.status !== 'ok' || venueWindow === null) return null
    return lowTideNearest(tide.predictions.extremes, venueWindow.start, venueWindow.end)
  }, [tide, venueWindow])

  /* The tide at the scrubbed moment. Computed in core, never asserted. */
  const tideNow = useMemo(() => {
    if (tide.status !== 'ok' || scrubbedAt === null) return null
    return tideStateAt(tide.predictions.curve, tide.predictions.extremes, scrubbedAt)
  }, [tide, scrubbedAt])

  /*
   * THE FIELD PACK. Loaded once at startup, rebuilt only on an explicit press.
   * The fingerprint is recomputed from the live plan every render, so a pack
   * that no longer describes what is on screen is reported as stale rather than
   * used: a pack from a different plan is worse than no pack.
   */
  const [pack, setPack] = useState<FieldPack | null>(() => loadPack())
  const [packState, setPackState] = useState<PackBuildState>({ status: 'idle' })

  const fingerprint = useMemo(
    () => fingerprintPlan(centre, windowKeyOf(venueWindow), plan),
    [centre, venueWindow, plan],
  )
  const packIsCurrent = packMatches(pack, fingerprint)

  const preparePack = async () => {
    if (centre === null || plan.length === 0) return
    setPackState({ status: 'working', done: 0, total: plan.length })

    const built = await buildPack(
      centre,
      fingerprint,
      plan,
      tide.status === 'ok' ? tide.predictions : undefined,
      (done, total) => setPackState({ status: 'working', done, total }),
    )

    /*
     * Held in memory whatever storage does, so Field mode works this session
     * even if the browser refused to persist it. The failure is still reported.
     */
    setPack(built)
    const saved = savePack(built)
    setPackState(
      saved.status === 'ok' ? { status: 'idle' } : { status: 'error', reason: saved.reason },
    )
  }

  const selected = plan.find((p) => p.position.id === selectedId) ?? null

  /* Markers respect the lens filter; cones additionally respect isolate. */
  /*
   * GROUND, AIR OR BOTH. One choice, applied to what the map shows AND to what
   * a generate is allowed to come back with, through the same predicate in
   * src/core/platformFilter.ts. Two copies of that rule drift, and the way it
   * shows up is a position in the plan that never appears on the map.
   */
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>(lastSetup?.platform ?? DEFAULT_PLATFORM_FILTER)

  const visiblePlan = useMemo(() => {
    const byPlatform = plan.filter((p) => showsPlatform(platformFilter, p.position.platform))
    return lensFilters.length === 0
      ? byPlatform
      : byPlatform.filter((p) => lensFilters.includes(p.position.lensId))
  }, [plan, lensFilters, platformFilter])

  /** How many the platform choice is hiding, so the control can say so. */
  const hiddenByPlatform = useMemo(
    () => plan.length - plan.filter((p) => showsPlatform(platformFilter, p.position.platform)).length,
    [plan, platformFilter],
  )
  const platformTally = useMemo(
    () => platformCounts(plan.map((p) => ({ platform: p.position.platform }))),
    [plan],
  )
  /*
   * ISOLATING ONE CONE NO LONGER DELETES THE OTHERS; IT OUTLINES THEM.
   *
   * It used to filter the list down to the isolated position, so the other
   * cones vanished. That answers "what does this one see" and loses the
   * question people are actually asking when they isolate, which is "what
   * does this one see THAT THE OTHERS DO NOT". An outline costs nothing to
   * read and keeps the comparison on screen.
   *
   * It is also what three overlapping translucent cones need. Stacked fills
   * at 0.22 compound into one green mass with no edges in it; one fill and
   * two outlines reads as a plan with a subject.
   *
   * The filled/outlined split is a PROPERTY on the feature, not two sources:
   * one collection, and the paint decides. Two sources would be two places
   * for one set of cones to get out of step.
   */
  const conePlan = useMemo(() => {
    if (isolatedId !== null) return visiblePlan
    return coneMode === 'all' ? visiblePlan : []
  }, [visiblePlan, isolatedId, coneMode])

  /*
   * MANUAL PLACEMENT IS THE PRIMARY WAY TO BUILD A PLAN.
   *
   * `placing` arms the map: the next tap drops a position rather than clearing
   * the selection. It disarms itself afterwards, because a mode that stays on
   * is a mode you forget you are in and then wonder why the map stopped
   * behaving.
   */
  /* Whether a newer build is deployed. Reports only; never reloads by itself. */
  const newBuild = useNewBuild()
  /* Batch DRONE, Section 6.1: every page's code, fetched in the background a moment after the app opens with signal (src/lib/lazyPage.ts). */
  useEffect(() => {
    const go = () => {
      if (navigator.onLine) void preloadPages()
    }
    if (briefOpen) return afterHomeDrawn(go, PRELOAD_HOME_CAP_MS)
    const t = window.setTimeout(go, PRELOAD_AFTER_MS)
    return () => window.clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- how the app opened, once

  /*
   * THE LANDING PAGE, SHOWN ONCE.
   *
   * A returning shooter goes straight to the map. An app that explains itself
   * every time is an app that does not trust you to have read it, and this one
   * is used at six in the morning in a car park.
   *
   * Persisted like everything else: in this browser, on this device. Clearing
   * site data shows it again, which is the correct behaviour for something
   * whose whole claim is that it keeps nothing anywhere else.
   */
  /*
   * Whether the browser is sitting on /how. Kept in state rather than read on
   * every render so a popstate (the back button) re-renders the app.
   */
  const [atHowPath, setAtHowPath] = useState(
    () => typeof window !== 'undefined' && window.location.pathname === '/how',
  )
  /* /privacy: the same way, a real address over whatever is under it (src/lib/privacyRoute.ts). */
  const [privacyOpen, setPrivacyOpen] = useState(atPrivacy)
  /* /credits: Data & credits, the same way (src/lib/creditsRoute.ts; Batch DRONE, Section 0.4). */
  const [creditsOpen, setCreditsOpen] = useState(atCredits)
  useEffect(() => {
    const onPop = () => setCreditsOpen(atCredits())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  useEffect(() => {
    const onPop = () => setPrivacyOpen(atPrivacy())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  useEffect(() => {
    const onPop = () => setAtHowPath(window.location.pathname === '/how')
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  /* Batch SIMPLE-5, B2: Android's system Back presses the on-screen Back of the screen on top; it never leaves the app from a page (src/lib/systemBack.ts). */
  useEffect(() => installSystemBack(systemBackEnv(window)).remove, [])
  /* SIMPLE-8, 4.7: in the installed iPhone app (no swipe back of its own there), a swipe from the left edge presses the page's ‹ (src/lib/edgeSwipeBack.ts). Not in a Safari tab, not on Android. */
  useEffect(() => (isIphoneInstalled() ? installEdgeSwipeBack(window).remove : undefined), [])

  const [landingSeen, setLandingSeen] = usePersistentState<boolean>(
    'scoutngo.landing.v1',
    false,
    (raw) => raw === true,
  )

  /*
   * THE SKY LAYER, off by default.
   *
   * It is a different kind of thing from everything else on the map: observed
   * weather rather than computed geometry, and it covers the imagery. Nobody
   * planning a client event shoot needs it, so it is asked for.
   */

  /*
   * WHAT THE SKY LAYER PAINTS. Cloud decides whether there is light; wind
   * decides whether the aircraft leaves the bag. See src/core/skyLayer.ts.
   */
  const [skyLayer, setSkyLayer] = useState<SkyLayerKind>('cloud')

  /*
   * WHAT THE SKY LAYER SHOWS FOR THE SCRUBBED MOMENT. Past and now get a real
   * GOES frame; the future gets the Open-Meteo cloud grid. Frames live in
   * memory for the session only and never reach a field pack.
   */
  const sky = useSkyFrames(aim, scrubbedAt, venueWindow?.timeZone ?? null, showSky, skyLayer)

  /*
   * THE SHOOT CHIPS. One tap sets the platform filter and the window, with no
   * model call: see src/core/shootWindow.ts for the arithmetic and
   * src/lib/shootPreset.ts for the glue.
   */
  const [shootKind, setShootKind] = useState<ShootKind | null>(lastSetup?.shootKind ?? null)

  /* Kept for next launch whenever an answer changes; only once there is a pin. */
  useEffect(() => {
    if (centre === null || wantsCalibration()) return
    writeLastSetup({ at: centre, name: venue.name, shootKind, platform: platformFilter, reachMeters })
  }, [centre, venue.name, shootKind, platformFilter, reachMeters])

  /*
   * THE CHIP SETS THE WINDOW IN EITHER ORDER.
   *
   * It used to be done in the tap handler, which runs once, so a chip tapped
   * before the pin existed left a note saying it had done nothing and nothing
   * ever came back to finish it. "That ordering trap is on me to remember and
   * it should not be."
   *
   * So the tap only records the choice, and the rule is a CONDITION watched by
   * the effect below: whenever a kind and a pin and a date all exist, the
   * window follows the chip. See src/lib/chipWindow.ts.
   */
  const onShootKind = useCallback((kind: ShootKind) => {
    setShootKind(kind)
  }, [])

  /*
   * WHERE THE WINDOW CAME FROM, which "has it changed" cannot tell you once a
   * chip has changed it once. A window the app chose is a guess waiting to be
   * improved; a window the shooter typed is an instruction.
   */
  const [windowSource, setWindowSource] = useState<WindowSource>('default')

  /*
   * DERIVED DURING RENDER, not stored. What the chip would do is a function of
   * the chip, the pin and the date, so holding it in state would mean two
   * answers to one question, which is the shape of most of the bugs in this
   * file's history.
   */
  const chipOutcome = useMemo(
    () =>
      chipWindow({
        kind: shootKind,
        source: windowSource,
        centre,
        date: venue.date,
        timeZone: venueWindow?.timeZone ?? (centre === null ? null : notYet(venueTimeZone(centre.lat, centre.lon))),
      }),
    [shootKind, windowSource, centre, venue.date, venueWindow],
  )
  const shootLine = chipOutcome.line

  /*
   * THE ONE SIDE EFFECT: writing the times the chip decided on.
   *
   * WHY AN EFFECT AND NOT THE EVENT HANDLERS, which is what the lint rule
   * below would prefer. The condition depends on three things that arrive
   * independently: the chip, the pin and the date. Doing it from the event
   * means doing it from every event that can change any of them, which today
   * is the chip, a pin drag, a map tap, a search result, the date field,
   * loading a saved spot, and a parsed brief. Seven call sites for one rule is
   * the shape that produced the bug this fixes, and the eighth one added next
   * month is the one that would be forgotten.
   *
   * So the rule lives in one place and watches the condition. The write is
   * guarded above, so it fires once and does not loop.
   */
  /* oxlint-disable react/set-state-in-effect -- one rule, one place; see above */
  useEffect(() => {
    if (chipOutcome.action !== 'apply') return
    /*
     * Already says this, so there is nothing to write. The source is left
     * alone deliberately: marking it here would be a state write that changes
     * nothing, and the next render re-derives the same answer anyway.
     */
    if (venue.startTime === chipOutcome.startTime && venue.endTime === chipOutcome.endTime) return
    setVenue((current) => ({
      ...current,
      startTime: chipOutcome.startTime,
      endTime: chipOutcome.endTime,
    }))
    setWindowSource('chip')
    setDefaults((current) => ({ ...current, window: false }))
  }, [chipOutcome, venue.startTime, venue.endTime])
  /* oxlint-enable react/set-state-in-effect */

  /*
   * Wind at the venue, for the hour the scrubber is on. Feeds the readout and
   * the cam ranking; every failure is null and both say so.
   */
  const {
    wind,
    levels: windLevels,
    gustMps,
    at: windAt,
    past: windPast,
    cloud: venueCloud,
    provenance: forecastProvenance,
    reason: forecastReason,
  } = useWind(aim, scrubbedAt, venueWindow?.timeZone ?? null)

  /*
   * THE HEIGHT TO READ THE WIND AT.
   *
   * The highest air position in the plan, or the default flight height when
   * the shoot is set to Drone and nothing is placed yet, or the ground. The
   * rule is in src/core/windHeight.ts and the panel says which of the three it
   * gave: an assumed height that reads like a planned one is the app putting
   * words in the shooter's mouth about how high they are going.
   */
  const windHeight = useMemo(
    () =>
      windHeightFor(
        positions.filter((p) => p.platform === 'air').map((p) => p.altitudeFeet),
        platformFilter,
      ),
    [positions, platformFilter],
  )

  /*
   * The published wind rating of the aircraft actually coming, when there is
   * one. Null is left null: an invented wind limit is something somebody could
   * fly on. See src/core/kit.ts.
   */
  const rated = useMemo(() => {
    const drones = kitProfile.drones.filter((d) => kit.droneIds.includes(d.id))
    const withRating = drones.filter((d) => d.maxWindMps !== null)
    if (withRating.length === 0) return { mps: null, source: '' }
    /* The most limiting aircraft in the bag, which is the one that decides. */
    const lowest = withRating.reduce((a, b) =>
      (a.maxWindMps ?? Infinity) <= (b.maxWindMps ?? Infinity) ? a : b,
    )
    return { mps: lowest.maxWindMps, source: lowest.maxWindSource }
  }, [kit.droneIds, kitProfile])

  /* The drone for the briefing: the most limiting one in the bag, as above; null with none. */
  const briefDrone = useMemo(() => {
    const drones = kitProfile.drones.filter((d) => kit.droneIds.includes(d.id))
    if (drones.length === 0) return null
    const d = drones.reduce((a, b) => ((a.maxWindMps ?? Infinity) <= (b.maxWindMps ?? Infinity) ? a : b))
    return { name: d.name, maxWindMps: d.maxWindMps }
  }, [kit.droneIds, kitProfile])

  const [placing, setPlacing] = useState(false)

  /*
   * WHERE THE PILOT STANDS. One position for the whole plan, because the pilot
   * stands somewhere and the aircraft moves between hover points.
   *
   * Placed by tapping the map, like a position, and draggable afterwards. It
   * is used for exactly one thing: measuring the distance to each air
   * position. It is not a check and it does not gate anything.
   */
  const [pilotAt, setPilotAt] = useState<LatLon | null>(null)
  const [placingPilot, setPlacingPilot] = useState(false)
  const onPilotMove = useCallback((at: LatLon) => {
    setPlacingPilot(false)
    setPilotAt(at)
  }, [])

  /*
   * THE ALTITUDE THE LAANC PANEL ANSWERS AGAINST.
   *
   * ONLY A PLANNED ONE, never the assumed drone default. windHeightFor also
   * answers with a default height when the shoot is set to Drone and nothing
   * is placed yet, which is right for reading the wind off a forecast and
   * wrong here: that panel compares the map's ceiling against "the altitude I
   * have set", and an assumed height would produce a paperwork route that
   * looked computed from a number the shooter never chose.
   */
  const plannedAltitudeFeet = windHeight.source === 'position' ? windHeight.feet : null

  /*
   * WHAT THE REVERSE SUN SEARCH IS POINTED AT.
   *
   * Tapped on the map, and used for exactly one thing: deriving the bearing
   * from the venue to it, so "when is the sun behind that building" and "when
   * is the sun on bearing 254" are the same question. It is READ ONLY: it adds
   * no position, moves nothing, and is not part of the plan or the field pack.
   */
  const [aimAt, setAimAt] = useState<LatLon | null>(null)
  const [placingAim, setPlacingAim] = useState(false)
  const onAimAt = useCallback((at: LatLon) => {
    setPlacingAim(false)
    setAimAt(at)
  }, [])

  /*
   * THE GLASS A NEW POSITION STARTS ON, ASKED OF THE PLATFORM.
   *
   * Both of these used to be built here, by hand, out of different pieces of
   * the kit: the ground one from kit.lenses and the air one from
   * selectedDroneCameras. Two hand-rolled optic lists is how the card came to
   * have a third, which offered ground glass on an aircraft. There is one
   * answer to "what can this platform shoot with" now and it lives in
   * core/optics.ts; everything that needs an optic asks it.
   */
  const defaultOptic = useMemo(() => {
    const optic = defaultOpticFor('ground', kitProfile, kit)
    return optic === null
      ? { lensId: '', focalLength: 50 }
      : { lensId: optic.id, focalLength: optic.minFocalLength }
  }, [kit, kitProfile])

  /*
   * WHAT A NEW POSITION IS, WHICH THE FILTER DECIDES.
   *
   * With the filter on Air, adding a GROUND position would drop something on
   * the map and hide it in the same gesture. So the filter controls what you
   * make as well as what you see, and the button says which it will be.
   *
   * An air position needs a drone CAMERA rather than a lens: the aircraft
   * cannot mount the 200-600, and plan.ts resolves the optic by id. Fixed
   * focal length, because the Air 3S cameras are not zooms.
   */
  const defaultAirOptic = useMemo(() => {
    const optic = defaultOpticFor('air', kitProfile, kit)
    return optic === null ? null : { lensId: optic.id, focalLength: optic.minFocalLength }
  }, [kit, kitProfile])

  /*
   * WHICH BRIEF A GENERATE WOULD SEND. Shown on the button, because the chips
   * standing in for a typed brief is only honest if it is visible.
   */
  /*
   * THE NAME, DERIVED. Every place that shows a venue name reads this, and
   * never venue.name directly: a cached name whose key does not match this
   * coordinate is a name for somewhere else.
   */
  const venueNameState = useMemo(
    () => venueNameFor(venue.name, venue.latitude, venue.longitude, lookingUpName),
    [venue.name, venue.latitude, venue.longitude, lookingUpName],
  )
  /*
   * A NAME FOR EVERY PIN, ASKED UNTIL IT ARRIVES. The lookup used to run only
   * when a pin was dropped, once: a search pick that came with no name, a
   * shared plan, or one dropped request left "Name unknown" in the top bar
   * (Virginia Beach, 27 Oct). Now any coordinate with no name of its own is
   * looked up, and asked again after a failure (src/lib/retrying.ts).
   */
  const nameUnknown = venueNameState.kind === 'unknown' && venueLatLon(venue) !== null
  useEffect(() => {
    if (!nameUnknown) return
    const at = venueLatLon(venue)
    if (at === null) return
    const key = placeKey(venue.latitude, venue.longitude)
    return retrying(async () => {
      /* Batch SIMPLE-8, H7: the lookup's code comes when a name is wanted, not with the home. */
      const search = await import('./lib/search.ts').catch(() => null)
      if (search === null) return false
      await new Promise((resolve) => setTimeout(resolve, search.msUntilNominatim()))
      const name = await search.reverseGeocode(at)
      if (name === null) return false
      setVenue((current) =>
        placeKey(current.latitude, current.longitude) === key && venueNameFor(current.name, current.latitude, current.longitude, false).kind !== 'name'
          ? { ...current, name: { key, name } }
          : current,
      )
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameUnknown, venue.latitude, venue.longitude])

  /* A name from bundled data while the lookup is out or refused (E9): never the bare coordinate when a spot or town is near. */
  /* Batch Polish 2, Section 4: only when the spot has no name of its own: the bundled lists (the stations', the cams') stay out of the first paint. */
  const nearbyName = useBundledPlaceName(venueNameState.kind === 'name' ? null : centre)
  const venueNameLine = useMemo(
    () => venueLabel(venueNameState, venue.latitude, venue.longitude, nearbyName),
    [venueNameState, venue.latitude, venue.longitude, nearbyName],
  )

  /*
   * THE VENUE SAVES ITSELF FOR OFFLINE when it is opened with signal: its
   * imagery and terrain for the ring the shooter can reach, size measured and
   * shown first. No button, because the button was forgotten and the trip
   * failed. See src/lib/useVenueCache.ts.
   */


  /*
   * NO HOLDS ANY MORE, AND NOTHING LOST.
   *
   * KitHolds existed to remember which ids the shooter had ticked BY HAND, so
   * the packing chip could not undo them. With the chip no longer writing to
   * the kit, every tick in the selection is a hand tick: the selection IS the
   * record of what the shooter chose, and a second structure describing which
   * parts of it are "really" theirs is a second source for one fact.
   */
  const onKitChange = useCallback(
    (next: KitSelection) => {
      setKit(next)
      yoursChanged('kit')
    },
    [setKit],
  )

  /*
   * THE FILTER DOES NOT PACK THE BAG. IT NEVER DID, HONESTLY.
   *
   * THE RULE, STATED ONCE: the kit is what the shooter OWNS; the filter is
   * what they want to SEE. A view filter never writes to the kit.
   *
   * WHAT WAS HERE. An effect watched platformFilter and rewrote the kit
   * selection through packForPlatform: picking DRONE unticked the bodies and
   * glass, picking GROUND unticked the aircraft. It was asked for and it read
   * as sensible, and it made the control ONE-WAY. Selecting GROUND removed
   * the drone from the selection, droneAvailable then answered false, and the
   * AIR segment came back disabled with the title "No drone in the kit" --
   * with every kit chip in Setup still ticked. There was no way back to AIR
   * except reloading.
   *
   * That is the drone chip bug a second time, and the first fix was local:
   * a control deriving its enabled state from a selection it is the only way
   * to change. The shape is in docs/failure-modes.md as D.
   *
   * WHAT REPLACED IT: nothing. GROUND hides air positions and air optics from
   * the VIEW -- visiblePlan and opticsFor already do that, by platform, at
   * read time -- and the aircraft stays in the kit. Packing is now only what
   * the shooter does by hand in the kit row, which is the one place that
   * means "this is what I am carrying".
   */

  const addsAir = platformFilter === 'air' && defaultAirOptic !== null
  /*
   * Batch SIMPLE-5 G1: NOTHING TO PUT ON A POSITION. A kit with no lens (a new
   * user's is empty) made a ground position holding lens '' and plan.ts threw
   * on it, by design: it never invents an optic. So no position is placed, and
   * the tap hint says what is needed instead.
   */
  const placeBlocked = placeBlockedBy(addsAir, defaultOptic.lensId !== '', defaultAirOptic !== null)

  const addPositionAt = useCallback(
    (at: LatLon) => {
      setPlacing(false)
      if (placeBlocked !== null) return
      setPositions((current) => {
        const next =
          addsAir && defaultAirOptic !== null
            ? addPosition(current, {
                at,
                ...defaultAirOptic,
                platform: 'air',
                altitudeFeet: DEFAULT_ALTITUDE_FEET,
              })
            : addPosition(current, { at, ...defaultOptic })
        const added = next[next.length - 1]
        if (added !== undefined) window.setTimeout(() => setSelectedId(added.id), 0)
        return next
      })
    },
    [defaultOptic, defaultAirOptic, addsAir, placeBlocked],
  )

  const onDeletePosition = useCallback((id: string) => {
    setSelectedId(null)
    setPositions((current) => removePosition(current, id))
  }, [])

  const onDuplicatePosition = useCallback((id: string) => {
    setPositions((current) => {
      const next = duplicatePosition(current, id)
      const copy = next[next.findIndex((p) => p.id === id) + 1]
      if (copy !== undefined) window.setTimeout(() => setSelectedId(copy.id), 0)
      return next
    })
  }, [])

  const onMovePosition = useCallback((id: string, delta: number) => {
    setPositions((current) => movePosition(current, id, delta))
  }, [])

  const onSetOptic = useCallback((id: string, lensId: string, focalLength: number) => {
    setPositions((current) => setOptic(current, kitProfile, id, lensId, focalLength))
  }, [kitProfile])

  /* Clamped in core, so a typed 900 and a model's 900 both become 400. */
  const onSetAltitude = useCallback((id: string, feet: number) => {
    setPositions((current) => setAltitude(current, id, feet))
  }, [])

  /*
   * WHAT KIND OF SHOT A POSITION IS. Everything downstream recomputes from it:
   * whether there is a camera bearing at all, therefore whether there is a
   * lighting class, and therefore whether a cone is drawn.
   */
  const onSetShotType = useCallback((id: string, shotType: ShotType) => {
    setPositions((current) => setShotType(current, id, shotType))
  }, [])

  const onSetYaw = useCallback((id: string, degrees: number) => {
    setPositions((current) => setYaw(current, id, degrees))
  }, [])

  /*
   * NAMING A DROPPED PIN.
   *
   * A pin carries a coordinate and nothing else, and the name is never required,
   * so this only makes the plan read better later. It is filled when the name is
   * empty or is still one the app filled, never over one the shooter typed or
   * chose from search.
   *
   * The placeholder goes in at once and the lookup replaces it when it answers.
   * Nothing waits on it: a failure, a timeout or no signal leaves the
   * placeholder standing. A newer drop cancels an older lookup, and the shared
   * Nominatim clock keeps it under one request per second alongside search.
   */
  const venueNow = useRef(venue)
  useEffect(() => {
    venueNow.current = venue
  }, [venue])
  const nameIsFilled = useRef(defaults.name)
  useEffect(() => {
    nameIsFilled.current = defaults.name
  }, [defaults.name])
  const nameLookup = useRef<{ timer: number; controller: AbortController } | null>(null)

  const cancelNameLookup = useCallback(() => {
    if (nameLookup.current === null) return
    window.clearTimeout(nameLookup.current.timer)
    nameLookup.current.controller.abort()
    nameLookup.current = null
  }, [])
  useEffect(() => cancelNameLookup, [cancelNameLookup])

  const dropVenuePin = useCallback(
    (at: LatLon) => {
      /*
       * NO "SHOULD WE REFILL IT" QUESTION ANY MORE.
       *
       * This used to ask whether the name was blank or auto-filled before
       * touching it, and left a hand-typed name alone -- which is exactly how
       * the header kept saying Brew River Dock Bar in Shenandoah. The name is
       * keyed on the coordinate now, so moving the pin invalidates it by
       * construction and there is nothing to decide.
       */
      setVenue((current) => withCoordinates(current, at))

      nameIsFilled.current = true
      setLookingUpName(true)
      setDefaults((d) => ({ ...d, name: true }))
      cancelNameLookup()
      const controller = new AbortController()
      const pinned = withCoordinates(venueNow.current, at)
      /* Batch SIMPLE-8, H7: the lookup's code comes with the first pin, not with the home; the wait for Nominatim's turn is the same. */
      const timer = window.setTimeout(async () => {
        const search = await import('./lib/search.ts').catch(() => null)
        /* Its code did not come: the name stays absent, as a failed lookup leaves it. */
        if (search === null) {
          if (!controller.signal.aborted) setLookingUpName(false)
          return
        }
        await new Promise((resolve) => setTimeout(resolve, search.msUntilNominatim()))
        if (controller.signal.aborted) return
        void search.reverseGeocode(at, controller.signal).then((name) => {
          if (controller.signal.aborted) return
          setLookingUpName(false)
          /*
           * A FAILED LOOKUP LEAVES THE NAME ABSENT, not stale. venueNameFor
           * then reports 'unknown' and the plate says so, which is a true
           * statement; keeping the previous name would be a false one.
           */
          if (name === null) return
          setVenue((current) =>
            current.latitude === pinned.latitude && current.longitude === pinned.longitude
              ? { ...current, name: { key: placeKey(current.latitude, current.longitude), name } }
              : current,
          )
        })
      }, 0)
      nameLookup.current = { timer, controller }
    },
    [cancelNameLookup],
  )

  /*
   * THE NOW SCREEN.
   *
   * ONE TAP FROM LAUNCH, and not a fourth mode on the rail. The rail is a
   * progression along one axis, SETUP then PLAN then FIELD, and this is not a
   * stage of that: it is a glance that answers a question before any of them
   * have been started. Putting it on the rail would mean either a step that is
   * always available out of order or a step that gates the others, and it is
   * neither.
   *
   * NOT PERSISTED. It opens closed every launch. A screen that remembered
   * being open would hide the app from somebody who left it open once.
   */
  const [nowOpen, setNowOpen] = useState(false)

  /*
   * THE MENU, AND WHAT ITS ITEMS ASK FOR. The bottom tab row is gone; every
   * place it went, and the cards and drawers it could not reach, is one item in
   * the side menu. A request carries a tick so asking twice opens twice.
   */
  const [menuOpen, setMenuOpen] = useState(false)
  const [activities, setActivities] = useActivities()
  /* Batch SIMPLE-2, Section 2: what you do outside, one answer (src/lib/persona.ts); the tile home's order and its moment. */
  const [persona, setPersona] = usePersona()
  /* Batch SIMPLE-6, H4: the picks and the tiles the home shows (the same store); the one-line toast after the picker. */
  const [homeShow, setHomeShow] = useHomeShow()
  const [pickToast, setPickToast] = useState<string | null>(null)
  /* Batch SIMPLE-5, addendum 4, E6: "Tap any tile for the full picture", the first open only (src/lib/tileHint.ts). */
  const [tileHint, setTileHint] = useState(() => tileHintDue())
  useEffect(() => {
    if (pickToast === null) return
    /* SIMPLE-8, 3.1: gone in 3 s (src/lib/homeToast.ts). */
    const t = setTimeout(() => setPickToast(null), HOME_TOAST_MS)
    return () => clearTimeout(t)
  }, [pickToast])
  /* Batch M, Section 2: "What do you do outside?", once, after the first spot is picked. */
  const [askWhat, setAskWhat] = useState(false)
  /* Batch SIMPLE-2, Sections 2 and 3: the Fish page (the Fish and Water tiles) and Menu › Field report. */
  const [fishOpen, setFishOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  /* The Today briefing: on a plain launch (src/lib/briefingOpen.ts), and from Menu › Today. */
  /* Batch CORE, Section 2.1: 3D or Fly open when iOS reloaded the tab (15 Nov): back on the map, saying so, never the home. */
  const [died, setDied] = useState(() => diedIn())
  const [briefOpen, setBriefOpen] = useState(() => died === null && shouldOpenBriefing(typeof window === 'undefined' ? null : window, landingSeen))
  /* The Weather page (Batch Pages, Section 2): over the home or the map, from the home's "Weather ›" or the map's Sky sheet. */
  const [weatherOpen, setWeatherOpen] = useState(false)
  /* Batch SIMPLE-3, Section 2.5: the hour the Weather page opens on (a tap on an hour of the home's strip); null is now. */
  const [weatherAt, setWeatherAt] = useState<number | null>(null)
  /* Addendum 5, F5: where on the one Weather page a door lands (the fog line: its fog window). Every door opens the page through openWeather (src/lib/weatherDoor.ts). */
  const [weatherFocus, setWeatherFocus] = useState<WeatherLanding['focus']>(null)
  const openWeather = (l: WeatherLanding) => {
    setWeatherAt(l.at)
    setWeatherFocus(l.focus)
    setWeatherOpen(true)
  }
  /* Batch SIMPLE-3, Section 4: Menu › Plan a shoot opens the Day sheet; its "Add positions ›" is the planner. */
  const [dayOpen, setDayOpen] = useState(false)
  /* PLAN A SHOOT v2 (plan2-12): Pick the shot, opened by the Day sheet's "Add positions ›" on its own day and spot. */
  /* PLAN A SHOOT v2, 8 (plan2-78): `from` is the door it came through (the Day sheet, Drone › Preflight, Sky › Night), where its Back goes; `picked` a moment the door already names (Sky Night's moonrise). */
  const [pickOpen, setPickOpen] = useState<{ spot: { name: string; lat: number; lon: number }; focusDate: string; from: PlanDoorFrom; picked?: PlanMoment | null } | null>(null)
  const [planFrom, setPlanFrom] = useState<PlanDoorFrom>('day-sheet')
  /* PLAN A SHOOT v2, 7 (plan2-78): the drone card's Preflight opens the Drone page at the plan's spot, and its Back is the plan again. */
  const [droneAt, setDroneAt] = useState<{ name: string; lat: number; lon: number } | null>(null)
  /* PLAN A SHOOT v2, 3 and 4 (plan2-34): the plan's own page, on the plan's moment; the Viewfinder opens over where it was. */
  const [planOpen, setPlanOpen] = useState(false)
  /*
   * THE MAP HANDED THE MOMENT (plan2-12): its day, an hour either side, the
   * bar on it, never now; the planner's shoot card up. With the plan's
   * positions (plan2-34, worked out in code on the plan page) they are the
   * map's, and Suggest is not run over them; with none, Suggest runs once as
   * the wizard's Done does (SIMPLE-8d-1b, 2).
   */
  const handToMap = (m: PlanMoment, spot: { name: string; lat: number; lon: number }, placed: readonly PlanPosition[]) => {
    const h = mapHandoff(m)
    if (h === null) return
    jumpTo.current = h.at
    setScrub(h.scrub)
    setVenue((current) => ({ ...(centre !== null && centre.lat === spot.lat && centre.lon === spot.lon ? current : withCoordinates(current, spot)), date: h.date, startTime: h.startTime, endTime: h.endTime }))
    setDefaults((d) => ({ ...d, date: false, window: false }))
    setBriefOpen(false)
    setView((v) => planOnMap(askPlanner('menu'), v))
    const mapped = cameraPositions(placed)
    if (mapped.length > 0) {
      setPositions(mapped)
      suggestOnDone.current = false
      return
    }
    suggestOnDone.current = doneSuggests(positions)
    setSuggestAsk((n) => n + 1)
  }
  const [kitAsked, setKitAsked] = useState(readKitAsked)
  useEffect(() => {
    const open = () => openWeather(weatherDoor('event'))
    window.addEventListener(OPEN_WEATHER_EVENT, open)
    return () => window.removeEventListener(OPEN_WEATHER_EVENT, open)
  }, [])
  /* The Sky page (Batch Pages, Section 3): from the home's Sky card, the menu's, and the map's sky chips. */
  const [skyOpen, setSkyOpen] = useState(false)
  /* Batch SIMPLE-2: the tab the Sky page opens on when a door asked for one (the home's moonrise moment: Night); undefined is the page's own rule. */
  const [skyTab, setSkyTab] = useState<'night' | undefined>(undefined)
  /* Asked for once: closed by any way out, the next open is the page's own rule again. */
  if (!skyOpen && skyTab !== undefined) setSkyTab(undefined)
  /* Batch BEST SKY: "Where's the color?". */
  const [bestSkyOpen, setBestSkyOpen] = useState(false)
  /* SIMPLE-8, 1.4: the event Color tonight opens on when the Sky page's card opened it; else the next colour. */
  const [bestSkyKind, setBestSkyKind] = useState<'sunrise' | 'sunset' | undefined>(undefined)
  /* Batch DRONE, Section 4: Sun · Moon · Night, its own page (from the Sky page and the home's Moon card); 'auto' opens on the tab the hour wants. */
  const [smnOpen, setSmnOpen] = useState<'sun' | 'moon' | 'night' | 'auto' | null>(null)
  /* Batch Flow, Section 5: the Drone page, first from the home's Drone card and the menu's. */
  const [droneOpen, setDroneOpen] = useState(false)
  /* Batch SIMPLE-2, Section 2: the home's Drone tile opens it on Preflight ("can I fly here?"). */
  const [droneTab, setDroneTab] = useState<'preflight' | undefined>(undefined)
  useEffect(() => {
    const open = () => setSkyOpen(true)
    window.addEventListener(OPEN_SKY_EVENT, open)
    return () => window.removeEventListener(OPEN_SKY_EVENT, open)
  }, [])
  /* Latched: once the home has been left for the map (or never opened), the map and the venue save run. */
  const [mapSeen, setMapSeen] = useState(() => !briefOpen)
  if (!briefOpen && !mapSeen) setMapSeen(true)
  /*
   * NOT BEHIND THE HOME (Batch N C4: on a slow link the map under the home
   * asked for about 1,600 imagery tiles, this save and the map's own view,
   * while the home needed the bandwidth for its forecasts). The map mounts,
   * and the venue saves itself, once the map has been opened this session.
   */
  /*
   * Batch Polish, Section 1: "opened" is the map on screen, not the home
   * closed: a Surf page opened from the home started this save (about 1,500
   * imagery tiles) under a page that shows none. PlanMode says when its map
   * is shown.
   */
  const [mapShown, setMapShown] = useState(false)
  const venueCache = useVenueCache(mapShown ? centre : null, reachMeters, venueNameLine)
  /* The spot switcher over Today (Batch I, Section 1). */
  /* Batch SIMPLE-3, Section 0.4: the spot search belongs to the screen it was opened over and is shown only while that screen is (src/lib/spotPick.ts); it never enters history. */
  const [spotPick, setSpotPick] = useState<SpotPick | null>(null)
  const surfaceUp = { briefOpen, skyOpen, weatherOpen, droneOpen, fishOpen, bestSkyOpen, menuOpen, reportOpen, nowOpen, dayOpen, smn: smnOpen !== null }
  const surface = spotSurface(surfaceUp)
  const spotPickOpen = spotPickShown(spotPick, surface)
  const setSpotPickOpen = (open: boolean) => setSpotPick(open ? openSpotPick(surface) : null)
  /* Left any other way than its × or a pick: gone, so no Back finds it again. */
  useEffect(() => {
    if (followSurface(spotPick, surface) !== spotPick) setSpotPick(null) // oxlint-disable-line react/set-state-in-effect -- the search's own state follows the screen it was opened over
  }, [spotPick, surface])
  /* A Back that reaches the app (a popstate) while it is up closes it: the screen under it is where Back goes. */
  useEffect(() => {
    if (!spotPickOpen) return
    const onPop = () => setSpotPick(null)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [spotPickOpen])
  /* The first run asks only on a bare launch: a shared plan's link, or ?calibration=1, brings its own place. */
  const [bareLaunch] = useState(() => typeof window === 'undefined' || (window.location.search.length <= 1 && window.location.hash.length <= 1))
  /*
   * Batch SIMPLE-2, Section 2 (the tap count): the spot search opens with
   * its box focused, so typing is the next thing, not a tap on the box
   * (docs/batches/simple-audit.md section 2 counted that tap on every find).
   * The picker is its own download: looked for over the next frames. On an
   * iPhone a focus made outside a tap may not raise the keyboard (a check
   * for the phone); the box is focused either way.
   */
  /* "Drop a pin on the map" from the search's empty state: the first run's search steps aside for the map, where a long press drops the pin (SIMPLE-5, S4). */
  const [pinDropWanted, setPinDropWanted] = useState(false)
  const firstRunSearch = landingSeen && centre === null && bareLaunch && !pinDropWanted
  /*
   * SIMPLE-8b 1.12: "What do you do outside?" FIRST, then "Where do you go
   * outside?", then the home (src/config/flags.ts WHAT_BEFORE_WHERE). Due on a
   * phone that never answered it; the where page's ‹ brings it back
   * (whatAgain) once it was answered in this first run (whatThisRun).
   */
  const [whatAgain, setWhatAgain] = useState(false)
  const whatThisRun = useRef(false)
  /* Its one line ("Home: Weather · Drone · change in Settings") waits for the home: the where page comes between. */
  const whatToast = useRef<string | null>(null)
  const firstRunWhat = WHAT_BEFORE_WHERE && firstRunSearch && !askWhat && (pickerDue() || whatAgain)
  /* The picker answered: in the first run, on to the where page (its line held for the home); over the home, the line now. */
  const answered = (line: string | null) => {
    if (firstRunWhat) {
      /* Answered again after its ‹ with the same picks: the line was marked shown, keep the one held. */
      whatToast.current = line ?? whatToast.current
      whatThisRun.current = true
      setWhatAgain(false)
    } else setPickToast(line)
    setAskWhat(false)
  }
  useEffect(() => {
    if (centre !== null && pinDropWanted) setPinDropWanted(false) // oxlint-disable-line react/set-state-in-effect -- the flag ends when the place exists
  }, [centre, pinDropWanted])
  const spotPickerUp = (firstRunSearch && !firstRunWhat) || spotPickOpen
  useEffect(() => {
    if (!spotPickerUp) return
    let tries = 0
    let frame = 0
    const focus = () => {
      const box = document.querySelector<HTMLInputElement>('.spick__search')
      if (box !== null) {
        /* SIMPLE-6, H3: the spot ⌄ with spots Nearby leads with them, one tap; a keyboard would cover them. */
        if (document.querySelector('.spick [data-nearby]') !== null) return
        if (document.activeElement !== box) box.focus()
        return
      }
      tries += 1
      if (tries < 90) frame = requestAnimationFrame(focus)
    }
    frame = requestAnimationFrame(focus)
    return () => cancelAnimationFrame(frame)
  }, [spotPickerUp])
  /* Its clock, a minute at a time while it is open: the Now line and the calls move with it. */
  const [briefNow, setBriefNow] = useState(() => new Date())
  /* Batch SIMPLE-3, Section 1: the Day sheet's fog mark, from the one fog hook (src/lib/useFogRain.ts), for the spot it opens on. */
  const dayFog = useFogRain(dayOpen ? centre : null, briefNow, shownZone)
  const dayFogAt = useCallback((spot: { lat: number; lon: number }, hourStart: Date) => (centre !== null && Math.abs(spot.lat - centre.lat) < 1e-6 && Math.abs(spot.lon - centre.lon) < 1e-6 ? dayFog.fogHigh(hourStart) : null), [dayFog, centre])
  useEffect(() => {
    if (!briefOpen && !weatherOpen && !skyOpen && !droneOpen && !fishOpen) return
    /* SIMPLE-8d-2f 1: put right only when the minute has turned (src/core/clockMinute.ts); the same Date otherwise, so the home behind a page does not run its memos again in the page's first frames. */
    setBriefNow((was) => keepMinute(was, new Date()))
    const t = setInterval(() => setBriefNow((was) => keepMinute(was, new Date())), 60_000)
    /*
     * Batch Flow, Section 4 (field 9 Nov 8:31 PM: the Sky page showed the
     * sunset that had passed): a phone in the background pauses the minute
     * timer; back in front, the clock is put right at once.
     */
    const wake = () => {
      if (document.visibilityState === 'visible') setBriefNow((was) => keepMinute(was, new Date()))
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', wake)
    window.addEventListener('pageshow', wake)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('focus', wake)
      window.removeEventListener('pageshow', wake)
    }
  }, [briefOpen, weatherOpen, skyOpen, droneOpen, fishOpen])
  /* Batch SIMPLE-5, addendum 6, G2: Menu › Kit or Saved, Settings › Camera + lenses or Drone: the drawer over the screen. */
  const [gearDrawer, setGearDrawer] = useState<DrawerKind | null>(null)
  const [drawerRequest, setDrawerRequest] = useState<{ drawer: 'kit' | 'saved'; tick: number }>({
    drawer: 'kit',
    tick: 0,
  })
  const [cardRequest, setCardRequest] = useState<{ kind: 'sky' | 'settings' | 'about' | 'callsheet' | 'exposure' | 'tides' | 'surf' | 'buoys' | 'wind' | 'terrain' | 'preflight' | 'calendar' | 'fly' | 'moonrise' | 'weathermap' | 'windpage'; skyTab?: 'now' | 'fire'; calFilters?: ('surf' | 'sky' | 'glassy' | 'tide' | 'moon')[]; layer?: WeatherMapLayer; tick: number }>({
    kind: 'sky',
    tick: 0,
  })
  /*
   * Batch SIMPLE-1, Section 0: a request is spent once. The map and setup
   * remount when their mode comes back, and a remount read the last request
   * again (Preflight reopened on the way back from the planner).
   */
  useEffect(() => {
    /* oxlint-disable react/set-state-in-effect -- spends a one-shot request when its mode is left */
    if (mode !== 'plan') setCardRequest((r) => (r.tick === 0 ? r : { ...r, tick: 0 }))
    if (mode !== 'setup') setDrawerRequest((r) => (r.tick === 0 ? r : { ...r, tick: 0 }))
    /* oxlint-enable react/set-state-in-effect */
  }, [mode])
  /*
   * Batch SIMPLE-2, Section 0: THE HOME OVER THE PLANNER SPENDS ITS ASK. The
   * home is the front door; whatever takes it away next (its Map button,
   * Escape, a page's Back) lands on the map, never back in the planner.
   */
  useEffect(() => {
    /* oxlint-disable react/set-state-in-effect -- spends the planner's ask when the home covers it */
    if (briefOpen) setView(spent)
    /* oxlint-enable react/set-state-in-effect */
  }, [briefOpen])
  /* The viewfinder: the camera with the plan over it. Opened from the menu, asks for its permissions on a tap. */
  const [viewfinderOpen, setViewfinderOpen] = useState(false)
  /* The Viewfinder opens ready: the next event and the lens for it (src/core/viewfinderPreset.ts). */
  const viewfinderPresetNow = useMemo(
    () => (!viewfinderOpen || centre === null ? null : viewfinderPreset(new Date(), centre, kitProfile.lenses.filter((l) => kit.lensIds.includes(l.id)))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zoneReady: the moonrise is not said until the zone table is in
    [viewfinderOpen, centre, kitProfile, kit.lensIds, zoneReady],
  )

  /*
   * SURF IN THE MENU: on Always; on Auto, only with the sea within reach of the
   * venue (the Tide sheet's own test, src/lib/surfSetting.ts showSurf); never
   * on Off. Asked once per venue; unknown is not shown.
   */
  const [surfSettingNow] = useSurfSetting()
  const [seaM, setSeaM] = useState<{ key: string; m: number | null } | null>(null)
  const seaKey = centre === null ? null : placeKeyOf(centre.lat, centre.lon)
  useEffect(() => {
    /* Asked whatever Surf is set to: coast or inland decides Water or Land too (src/lib/placeGroups.ts). */
    if (centre === null || seaKey === null) return
    let live = true
    /* No tiles (offline): the last answer for this venue, not "no sea" (src/lib/placeMemory.ts). */
    void seaReach(centre, SURF_COAST_M).then((fresh) => {
      const m = resolveReach(seaKey, fresh)
      if (live && m !== undefined) setSeaM({ key: seaKey, m })
    })
    return () => {
      live = false
    }
  }, [seaKey, surfSettingNow]) // eslint-disable-line react-hooks/exhaustive-deps
  const surfInMenu = showSurf(surfSettingNow, seaM !== null && seaM.key === seaKey ? seaM.m : null)
  const [placeGroups] = usePlaceGroups()
  const place = placeOf(seaM !== null && seaM.key === seaKey ? seaM.m : undefined)
  const groups = shownGroups(placeGroups, place)
  /* What the menu leaves out here: Water inland, Land at the coast (each overridable in Settings), Surf where there is none. */

  const onMenuPick = (item: MenuItem) => {
    switch (item) {
      case 'today':
        setBriefOpen(true)
        return
      case 'plan':
      case 'field':
        setMode(item)
        return
      case 'setup':
        if (DAY_SHEET_FIRST && centre !== null) setDayOpen(true)
        /* PLAN A SHOOT v2, 8 (plan2-78): the old wizard is behind the flag; with no place yet, the place comes first (the search), then Plan a shoot is the Day sheet. */
        else if (PLAN_SHOOT_V2 && centre === null) setSpotPickOpen(true)
        else openPlanner('menu')
        return
      case 'now':
        setNowOpen(true)
        return
      case 'viewfinder':
        setViewfinderOpen(true)
        return
      /* Water opens its first page, the tides (docs/navigation.md). */
      case 'water':
        setMode('plan')
        setCardRequest((r) => ({ kind: 'tides', tick: r.tick + 1 }))
        return
      /* Land opens its first page, the wind (docs/navigation.md). */
      case 'land':
      case 'terrain':
        setMode('plan')
        setCardRequest((r) => ({ kind: item === 'land' ? 'wind' : 'terrain', tick: r.tick + 1 }))
        return
      case 'sky':
      case 'exposure':
      case 'tides':
      case 'surf':
      case 'wind':
      case 'preflight':
      case 'settings':
      case 'about':
      case 'callsheet':
        setMode('plan')
        setCardRequest((r) => ({ kind: item, tick: r.tick + 1 }))
        return
      case 'kit':
      case 'saved':
        /* Batch SIMPLE-5, addendum 6, G2: a drawer over the screen (Settings, the home, the map), never the planner; Done is that screen again. */
        setGearDrawer(menuDrawer(item))
        return
    }
  }
  /*
   * THE MENU'S CARDS AND ROWS (Batch H, Section 3): each opens its group on
   * its most useful page.
   */
  const onMenuTarget = (target: MenuTarget) => {
    /* Batch SIMPLE-5, addendum 6, G2: Settings and About opened with the home up go back to it (src/lib/settingsNav.ts). */
    setPageFromHome(returnsHome(target, briefOpen))
    /* Batch Pages, Section 3: the Sky page opens over whatever is there, the home included. */
    if (target === 'sky') {
      setSkyOpen(true)
      return
    }
    /* Batch SIMPLE-2, Section 3: Best sky, the Viewfinder and Field report open over whatever is there too; Back is where you were. */
    if (target === 'bestsky') {
      setBestSkyKind(undefined)
      setBestSkyOpen(true)
      return
    }
    if (target === 'viewfinder') {
      setViewfinderOpen(true)
      return
    }
    if (target === 'report') {
      setReportOpen(true)
      return
    }
    /* The menu opened over the home: what it opens is under the home, so the home steps aside (not for Kit and Saved, drawn over it). */
    if (!keepsHome(target)) setBriefOpen(false)
    switch (target) {
      case 'today':
        setBriefOpen(true)
        return
      case 'drone':
        /* Batch Flow, Section 5: the Drone page first, not the Preflight card. */
        setDroneTab(undefined)
        setDroneOpen(true)
        return
      /* Batch Flow, Section 8: the menu's cards open the home's pages. */
      case 'weather':
        openWeather(weatherDoor('menu'))
        return
      case 'surf':
      case 'wind':
      case 'tides':
        onMenuPick(target)
        return
      case 'calendar':
        setMode('plan')
        setCardRequest((r) => ({ kind: 'calendar', tick: r.tick + 1 }))
        return
      default:
        onMenuPick(target)
    }
  }
  /* Batch QA, Section 1: a page the home opened goes back to the home, not to the map (the walk-through found Surf › back on the map). */
  const [pageFromHome, setPageFromHome] = useState(false)
  /* The home's cards open their pages (Batch M, Section 3). */
  const homeOpen = (t: HomeTarget) => {
    switch (t) {
      case 'surf':
      case 'wind':
      case 'tides':
        setPageFromHome(true)
        onMenuPick(t)
        return
      case 'preflight':
        onMenuPick(t)
        return
      case 'sky':
        setSkyOpen(true)
        return
      case 'weather':
        openWeather(weatherDoor('old-home'))
        return
      case 'drone':
        setDroneOpen(true)
        return
      case 'bestsky':
        setBestSkyKind(undefined)
        setBestSkyOpen(true)
        return
      case 'calendar':
        /* Batch LIVE, Section 3.5: "See the month ›" under the home's week. */
        setMode('plan')
        setCardRequest((r) => ({ kind: 'calendar', tick: r.tick + 1 }))
        return
      case 'moon':
        /* Batch DRONE, Section 4: the Sun · Moon · Night page, on the moon. */
        setSmnOpen('moon')
        return
    }
  }
  /*
   * THE TILE HOME'S DOORS (Batch SIMPLE-2, Sections 2 and 4): each tile one
   * page. Weather, Sky, Fish, Drone open over the home (Back is the home);
   * Surf and Tide are the map's pages, opened from the home (Back is the
   * home, pageFromHome); Wind is the Wind page the same way (POLISH-3 1).
   */
  /* Batch SIMPLE-5, C1: the press painted first, one navigation per tap (src/lib/tapGuard.ts). */
  const tileOpen = (t: TileTarget, at?: number) => {
    if (!takeTileTap()) return
    afterPaint(() => tileOpenNow(t, at))
  }
  const tileOpenNow = (t: TileTarget, at?: number) => {
    switch (t) {
      case 'weather':
        openWeather(weatherDoor(at === undefined ? 'home-tile' : 'home-hour', at))
        return
      case 'weather-fog':
        openWeather(weatherDoor('alert-fog'))
        return
      case 'sky':
        setSkyTab(undefined)
        setSkyOpen(true)
        return
      case 'sky-night':
        /* The moonrise moment: the Sky page on Night, where the moon's nights are. */
        setSkyTab('night')
        setSkyOpen(true)
        return
      case 'fish':
      case 'water':
        setFishOpen(true)
        return
      case 'drone':
        setDroneTab('preflight')
        setDroneOpen(true)
        return
      case 'bestsky':
        /* Batch SIMPLE-7, S2.9: the Sky tile's "Better at … ›" is Color tonight, over the home. */
        setBestSkyKind(undefined)
        setBestSkyOpen(true)
        return
      case 'kit':
        /* Batch SIMPLE-6, H6: the Drone tile's "Add your drone for a limit ›" is Kit, the one drawer (G2), over the home. */
        onMenuPick('kit')
        return
      case 'surf':
      case 'tide':
        setBriefOpen(false)
        homeOpen(t === 'tide' ? 'tides' : 'surf')
        return
      case 'wind':
        /* POLISH-3 1: the Wind page (src/components/WindPageV2.tsx), as every tile opens its page; Back is the home. The map is the home's Map button, or the page's map icon. */
        setBriefOpen(false)
        setPageFromHome(true)
        setMode('plan')
        setCardRequest((r) => ({ kind: 'windpage', tick: r.tick + 1 }))
        return
      case 'radar-map':
        /* B5: the Weather tile's rain line opens the Weather map on Radar at now. */
        openWeatherMap('radar')
        return
      case 'clouds-map':
        /* C2: only the Sky tile's small "clouds map ›" line opens the map; the tile itself is the Sky page. */
        openWeatherMap('clouds')
        return
    }
  }
  /*
   * THE WEATHER MAP'S ONE DOOR (Batch SIMPLE-5, addendum B3): every way in
   * from the home names its layer; PlanMode opens the map on it, regional
   * and centred on the spot, and writes ?layer=…&t=now into the address
   * (src/core/weatherMapRoute.ts), so Back leaves it the way it came.
   */
  const openWeatherMap = (layer: WeatherMapLayer) => {
    setBriefOpen(false)
    /* A map not yet mounted mounts straight onto the layer (PlanMode's first view), never the plain map first. */
    if (layer === 'radar') setMapPanel('none')
    else {
      setSkyLayer(layer === 'wind' ? 'wind' : 'cloud')
      setMapPanel('sky')
    }
    setMode('plan')
    setCardRequest((r) => ({ kind: 'weathermap', layer, tick: r.tick + 1 }))
  }
  /* B3.2: the Map button opens the last layer used, kept on the phone; none (or Off) is the plain map, as before. */
  const openMapButton = () => {
    let last: ReturnType<typeof parseLastLayer> = null
    try {
      last = parseLastLayer(localStorage.getItem(LAST_LAYER_KEY))
    } catch {
      last = null
    }
    if (last !== null && last !== 'off') {
      openWeatherMap(last)
      return
    }
    setBriefOpen(false)
    setMode('plan')
  }
  /* Batch CORE, Section 6.1: asked for from the landing, Best Sky opens the first time the home has a spot. */
  useEffect(() => {
    if (!briefOpen || centre === null) return
    let asked: string | null = null
    try {
      asked = localStorage.getItem(AFTER_FIRST_RUN_KEY)
      if (asked !== null) localStorage.removeItem(AFTER_FIRST_RUN_KEY)
    } catch {
      asked = null
    }
    if (asked === 'bestsky') homeOpen('bestsky')
  }, [briefOpen, centre]) // eslint-disable-line react-hooks/exhaustive-deps

  /* Batch Flow, Section 8: the menu's cards are the ones the home shows, in its order (few or many: src/core/homeCards.ts homeCardsShown). */
  const menuCardOrder = useMemo(() => homeCardsShown(activities, homeOrder(activities, briefDrone !== null), briefDrone !== null), [activities, briefDrone])
  /* Its clock, read when it opens. */
  const [menuNow, setMenuNow] = useState(() => new Date())
  useEffect(() => {
    if (menuOpen) setMenuNow(new Date())
  }, [menuOpen])
  /* Batch Polish 2, Section 4: the menu's file fetched at the first touch, so the tap that opens it does not wait for it. */
  useEffect(() => {
    /* On the first touch anywhere, or 20 s in: never ahead of the first paint on a slow line. */
    const go = () => void loadMenu()
    const t = setTimeout(go, 20_000)
    window.addEventListener('pointerdown', go, { once: true })
    return () => {
      clearTimeout(t)
      window.removeEventListener('pointerdown', go)
    }
  }, [])
  /* Batch Polish, Section 4: Kit its counts, Saved its spots, Settings just the arrow (the backup's age is in Settings itself). */
  const menuRows = useMemo<MenuRows>(
    () => ({
      plan: 'Set up a shoot',
      kit: kitCounts(kitProfile, kit.droneIds),
      saved: `${spots.length} ${spots.length === 1 ? 'spot' : 'spots'}`,
      settings: '',
    }),
    [kitProfile, kit.droneIds, spots.length],
  )

  /* The dock's Back to now: this minute at the venue, moving the shoot day to today if it is not. See src/lib/backToNow.ts. */
  const onBackToNow = useCallback(() => {
    const got = backToNow(venue, new Date())
    if (got === null) return
    const date = got.date
    if (date !== null) setVenue((current) => ({ ...current, date }))
    setScrub(got.scrub)
  }, [venue])

  /*
   * OPENING THE MAP IS NOW (Batch CORE, Section 3.4; 15 Nov 5:41 PM the map
   * read "at 5:22 PM Sun": the bar kept where it was when last left). Each
   * time the home gives way to the map, the bar goes to the current minute.
   */
  const homeWasOpen = useRef(briefOpen)
  useEffect(() => {
    if (homeWasOpen.current && !briefOpen) onBackToNow()
    homeWasOpen.current = briefOpen
  }, [briefOpen]) // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * AND COMING BACK TO THE APP IS NOW (Batch FIX, Section 2.1; 17 Nov 7:05 AM
   * the map read "Tue 2 PM", the bar where it was left the night before: iOS
   * resumed the page and nothing put the time right). Away RESUME_NOW_MS or
   * more, the map goes to now, as the home's own clock already does.
   */
  const resumeNow = useRef({ onBackToNow, briefOpen })
  resumeNow.current = { onBackToNow, briefOpen }
  useEffect(() => {
    let hiddenAt: number | null = document.visibilityState === 'hidden' ? Date.now() : null
    const away = () => {
      hiddenAt ??= Date.now()
    }
    const back = () => {
      if (document.visibilityState !== 'visible') return
      const go = resumeGoesToNow(hiddenAt, Date.now())
      hiddenAt = null
      if (go && !resumeNow.current.briefOpen) resumeNow.current.onBackToNow()
    }
    const change = () => (document.visibilityState === 'hidden' ? away() : back())
    document.addEventListener('visibilitychange', change)
    window.addEventListener('pagehide', away)
    window.addEventListener('pageshow', back)
    return () => {
      document.removeEventListener('visibilitychange', change)
      window.removeEventListener('pagehide', away)
      window.removeEventListener('pageshow', back)
    }
  }, [])

  /*
   * A PLACE THAT MOVED IS STILL A PLACE. /field, /now and the rest are the
   * names of places (src/lib/menu.ts OLD_PATHS); vercel.json serves the app
   * for each, and here the app goes there once and puts the address back.
   */
  const menuPickRef = useRef(onMenuPick)
  useEffect(() => {
    menuPickRef.current = onMenuPick
  })
  useEffect(() => {
    const go = () => {
      const item = pathToMenuItem(window.location.pathname)
      if (item === null) return
      replaceUrlNow('/' + window.location.search + window.location.hash)
      menuPickRef.current(item)
    }
    go()
    /* And on back or forward to one: Field left the menu on 27 Oct, and /field is still its address. */
    window.addEventListener('popstate', go)
    return () => window.removeEventListener('popstate', go)
  }, [])

  /*
   * THE DOOR OUT OF IT: the glance becomes a plan with nothing typed.
   *
   * Carries the coordinate as the pin and TODAY as the date, because the whole
   * premise of the screen is that this is happening now. The window is left
   * alone: Setup already proposes one from the date, and overriding it here
   * would be this screen deciding what kind of shoot it is.
   */
  const planFromNow = useCallback(
    (at: LatLon) => {
      setNowOpen(false)
      const today = new Date()
      const iso = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, '0'),
        String(today.getDate()).padStart(2, '0'),
      ].join('-')
      setVenue((current) => ({ ...withCoordinates(current, at), date: iso }))
      setDefaults((d) => ({ ...d, date: true }))
      openPlanner('now-plan-here')
    },
    [openPlanner],
  )

  const onVenueChange = dropVenuePin

  const onVenueDraftChange = useCallback(
    (next: VenueDraft) => {
      setVenue((current) => {
        /*
         * A default stops being a default the moment it is touched. Compared
         * field by field rather than wholesale, so editing the date does not
         * quietly claim the window was chosen too.
         */
        if (next.date !== current.date) setDefaults((d) => ({ ...d, date: false }))
        if ((next.name?.name ?? null) !== (current.name?.name ?? null)) {
          nameIsFilled.current = false
          cancelNameLookup()
          setDefaults((d) => ({ ...d, name: false }))
        }
        if (next.startTime !== current.startTime || next.endTime !== current.endTime) {
          setDefaults((d) => ({ ...d, window: false }))
          /*
           * TYPED, and from here a chip leaves it alone and says so. The
           * chip's own write goes through the effect above and never through
           * here, so this only ever fires for a real edit.
           */
          setWindowSource('typed')
        }
        return next
      })
    },
    [cancelNameLookup],
  )

  const onPositionMove = useCallback((id: string, at: LatLon) => {
    setPositions((current) =>
      current.map((p) => (p.id === id ? { ...p, at, moved: true } : p)),
    )
  }, [])

  /* A search result is a PROPOSAL. It is confirmed on the map, never taken. */
  /*
   * NEAR YOU IN THE NEXT 24 H, ON OPENING (src/lib/nearMe.ts): on the first
   * open and on a return after six hours, from where the phone is (only if
   * its location is already shared: never asked for here) or the home spot.
   */
  /*
   * KEEP WHAT IS YOURS (src/lib/backup.ts): ask the browser once per open to
   * keep this site's storage. After a new log entry, a saved spot or a kit
   * change (Batch G), if the last backup is over 7 days old, one line:
   * "Back up? Last backup: never". Not now hides it for 7 days.
   */
  const [backupNag, setBackupNag] = useState<string | null>(null)
  /* Batch SIMPLE-8, H7: the backup's code (the zip writer) is its own download, asked for by the first change worth keeping, with the zone table so the line's date is printed. */
  /* Held once loaded: the line is only up after it is, and Back up shares inside the tap (a share sheet wants the tap itself, not a promise after it). */
  const backupMod = useRef<typeof import('./lib/backup.ts') | null>(null)
  const nudgeBackup = useCallback((kit = false) => {
    void Promise.all([import('./lib/backup.ts'), loadZoneTable().catch(() => undefined)]).then(
      ([backup]) => {
        backupMod.current = backup
        const { backupDue, backupLine, plansNudge } = backup
        try {
          /* SIMPLE-8b 1.5, 5: five plans or more and no backup of them in 30 days says so first: "5 plans only on this phone · Back up". */
          const plans = plansNudge(localStorage, Date.now())
          if (plans !== null) setBackupNag(plans)
          else if (backupDue(localStorage, Date.now(), kit)) setBackupNag(backupLine(localStorage))
        } catch {
          /* No storage to read: nothing to nudge about. */
        }
      },
      () => {
        /* Its code did not come: no nudge this time; the next change asks again. */
      },
    )
  }, [])
  const persistAsked = useRef(briefOpen)
  useEffect(() => {
    /* Asked once per open; from the home, once it is drawn (src/lib/homeSpeed.ts afterHomeDrawn), so it does not share the line with the first number. */
    const ask = () => void import('./lib/backup.ts').then((m) => m.askToPersist()).catch(() => undefined)
    const cancelAsk = persistAsked.current ? afterHomeDrawn(ask, PRELOAD_HOME_CAP_MS) : (ask(), () => {})
    /* Heard from the writers themselves, never from state settling on load: a shared plan's kit is not your change. */
    const on = (e: Event) => nudgeBackup((e as CustomEvent<string>).detail === 'kit')
    window.addEventListener(YOURS_CHANGED, on)
    return () => {
      cancelAsk()
      window.removeEventListener(YOURS_CHANGED, on)
    }
  }, [nudgeBackup])
  const [nearItems, setNearItems] = useState<NearItem[] | null>(null)
  const nearInputs = useRef({ spots, place })
  nearInputs.current = { spots, place }
  /*
   * Batch SIMPLE-8, H7: Near you's code (with the special-light list and the
   * one-shot locate) is its own download, asked for after the home is drawn
   * (src/lib/homeSpeed.ts afterHomeDrawn), and with the zone table in, so its
   * times are printed. Its card only ever shows over the map. Held here once
   * loaded; there are no items to show before it.
   */
  const nearMod = useRef<typeof import('./lib/nearMe.ts') | null>(null)
  const openedOnHome = useRef(briefOpen)
  useEffect(() => {
    let live = true
    let first = true
    const look = async () => {
      const [near, locate] = await Promise.all([import('./lib/nearMe.ts'), import('./lib/locateOnce.ts'), loadZoneTable().catch(() => undefined)])
      nearMod.current = near
      if (!live || !near.nearMeDue(Date.now(), first)) return
      first = false
      near.markNearMeSeen()
      let origin: { at: LatLon; name: string } | null = null
      const perms = (navigator as Navigator & { permissions?: Permissions }).permissions
      const state = await perms?.query({ name: 'geolocation' as PermissionName }).then((r) => r.state).catch(() => null)
      if (state === 'granted') {
        const here = await locate.locateOnce()
        if (here.status === 'ok') origin = { at: here.at, name: 'where you are' }
      }
      const home = readHome()
      if (origin === null && home !== null) origin = { at: { lat: home.lat, lon: home.lon }, name: home.name }
      if (origin === null) return
      const { spots: list, place: here } = nearInputs.current
      const places = near.placesNear(origin, list.map((sp) => ({ name: sp.name, at: { lat: Number(sp.venue.latitude), lon: Number(sp.venue.longitude) } })).filter((sp) => Number.isFinite(sp.at.lat) && Number.isFinite(sp.at.lon)))
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
      const items = await near.nearMeItems(places, Date.now(), (d) => formatClock(d, zone), here, zone)
      if (live && items.length > 0) setNearItems(items)
    }
    const go = () => void look().catch(() => {
      /* Its code did not come: no card this time; asked again when the app is shown again. */
    })
    const cancel = openedOnHome.current ? afterHomeDrawn(go, PRELOAD_HOME_CAP_MS) : (go(), () => {})
    const onShow = () => {
      if (document.visibilityState === 'visible') go()
    }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      live = false
      cancel()
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])
  /*
   * Batch FIX 2.2: the card goes when what it names is over (the colour at
   * 6:43 AM was still offered at 7:05), and it is one banner at most over the
   * map: not while a layer's bar is up, not over a status line that must
   * show (src/lib/nearMe.ts mapBanner).
   */
  const [bannerRoom, setBannerRoom] = useState<{ layerUp: boolean; hardStatus: boolean; softStatus: boolean; centre: LatLon | null }>({ layerUp: false, hardStatus: false, softStatus: false, centre: null })
  const onBannerRoom = useCallback((room: { layerUp: boolean; hardStatus: boolean; softStatus: boolean; centre: LatLon | null }) => {
    setBannerRoom((was) => (was.layerUp === room.layerUp && was.hardStatus === room.hardStatus && was.softStatus === room.softStatus && was.centre?.lat === room.centre?.lat && was.centre?.lon === room.centre?.lon ? was : room))
  }, [])
  /* Batch SIMPLE-4, Section 5.9: and only the items about the current spot, not a place near it (src/lib/nearMe.ts nearHere). */
  const near = nearMod.current
  const nearLive = near === null ? null : near.nearHere(nearItems, clockNow.getTime(), centre)
  const { layerUp, hardStatus, softStatus } = bannerRoom
  /* Batch SIMPLE-4, 5.9: a banner over the map, so not over the home or a page on top of the map (src/lib/nearMe.ts nearOnMap). */
  const nearUp = near !== null && near.nearOnMap({ plan: mode === 'plan', pageOver: briefOpen || skyOpen || bestSkyOpen }) && nearLive !== null && near.mapBanner({ layerUp, hardStatus, softStatus, near: true }) === 'near'
  const goNear = (item: NearItem) => {
    setNearItems(null)
    const spot = spots.find((sp) => Math.abs(Number(sp.venue.latitude) - item.place.at.lat) < 1e-6 && Math.abs(Number(sp.venue.longitude) - item.place.at.lon) < 1e-6)
    /* The phone's own calendar day for the time: within 25 mi it is the venue's too. */
    const date = item.at.toLocaleDateString('en-CA')
    jumpTo.current = item.at.getTime()
    if (spot !== undefined) {
      loadSpot(spot)
      setVenue((current) => ({ ...current, date }))
    } else {
      setVenue((current) => ({ ...withCoordinates(current, item.place.at), date }))
    }
    setMode('plan')
  }

  const onPick = useCallback((at: LatLon, label: string) => {
    setPendingPin({ at, label })
  }, [])

  /*
   * A SPOT CHOSEN FROM "WHERE DO YOU SHOOT?" (Batch I, Section 1): the venue
   * becomes it at once, no pin to confirm, and Today opens for it.
   */
  const chooseSpot = useCallback((at: LatLon, label: string) => {
    setVenue((current) => {
      const moved = withCoordinates(current, at)
      return { ...moved, name: { key: placeKey(moved.latitude, moved.longitude), name: label } }
    })
    nameIsFilled.current = false
    cancelNameLookup()
    setDefaults((d) => ({ ...d, name: false }))
    setPositions([])
    setGeneration({ status: 'idle' })
    setSpotPickOpen(false)
    setBriefOpen(true)
    /* SIMPLE-8b 1.12: the picker's one line, held from the first run's picker, on the home it was about. */
    if (whatToast.current !== null) setPickToast(whatToast.current)
    whatToast.current = null
    /* Batch SIMPLE-6, H4.6: asked once per phone: once answered (Done or "Show me everything"), never again on its own. */
    if (pickerDue()) setAskWhat(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onPendingMove = useCallback((at: LatLon) => {
    setPendingPin((current) => (current === null ? null : { ...current, at }))
  }, [])

  const confirmPin = useCallback(() => {
    setPendingPin((pin) => {
      if (pin === null) return null
      setVenue((current) => {
        const moved = withCoordinates(current, pin.at)
        return {
          ...moved,
          name: { key: placeKey(moved.latitude, moved.longitude), name: pin.label },
        }
      })
      /* A chosen search result names itself; it is not a guess to overwrite. */
      nameIsFilled.current = false
      cancelNameLookup()
      setDefaults((d) => ({ ...d, name: false }))
      setPositions([])
      setGeneration({ status: 'idle' })
      return null
    })
  }, [cancelNameLookup])

  const cancelPin = useCallback(() => setPendingPin(null), [])


  const onSelectPosition = (id: string | null) => {
    setSelectedId(id)
    // Tapping a position isolates its cone; tapping it again restores.
    setIsolatedId((current) => (id === null ? null : current === id ? null : id))
  }

  /*
   * A PLAN ARRIVING IN THE LINK'S FRAGMENT (src/lib/planShare.ts). Read once
   * at launch, then the fragment is cleared from the address bar so a reload
   * does not offer it again.
   */
  const [sharedPlan, setSharedPlan] = useState<Spot | null>(null)
  useEffect(() => {
    if (!window.location.hash.startsWith(SHARE_PREFIX)) return
    let live = true
    /* SIMPLE-8d-0, 1: the clear goes through src/lib/urlWrite.ts, which never throws: the plan opens even when Safari refuses the write. */
    void openPlanLink(window.location.hash, () => {
      if (live) replaceUrlNow(window.location.pathname + window.location.search)
    }).then((plan) => {
      if (!live) return
      setSharedPlan(plan)
    })
    return () => {
      live = false
    }
  }, [])

  const spotNamed = (name: string): Spot => ({
    id: newSpotId(),
    name,
    savedAt: new Date().toISOString(),
    venue,
    kit,
    positions,
    /* The wires go with the place, which is the point of saving a place. */
    marks,
  })

  const saveSpot = (name: string) => {
    setSpots(mergeSpots(spots, [spotNamed(name)]))
    yoursChanged('spot')
  }

  /* The plan on screen, for Save plan and Share. Named for the venue, or its coordinate. */
  const currentPlan = (): Spot | null => {
    if (centre === null) return null
    const named = venue.name !== null && venue.name.key === placeKey(venue.latitude, venue.longitude) ? venue.name.name : null
    return spotNamed(named ?? `${venue.latitude}, ${venue.longitude}`)
  }

  const loadSpot = (spot: Spot) => {
    setVenue(spot.venue)
    cancelNameLookup()
    nameIsFilled.current = false
    setDefaults({ date: false, window: false, name: false })
    /*
     * THE SPOT'S KIT IS REVIVED AGAINST THE KIT, NOT TRUSTED.
     *
     * A spot is JSON: saved months ago, exported, imported from someone else,
     * or written when an id was spelled differently. An id that no longer
     * resolves used to travel straight into the selection, where it counted
     * towards "a drone is available" while resolving to no camera. The Drone
     * chip was then offerable and every air position it promised came out
     * ground. reviveSelection drops what the kit does not have, which is the
     * same treatment the stored selection in localStorage already got.
     */
    setKit(reviveSelection(spot.kit, kitProfile, shelved))
    /*
     * POSITIONS ARE REVIVED, NOT TRUSTED, for the same reason the kit is and
     * for a sharper one: a spot saved while an older bug was live is a fossil
     * of that bug, and loading it restores the contradiction on a build where
     * the bug has since been fixed twice. See src/lib/revivePositions.ts.
     */
    const revival = revivePositions(spot.positions, kitProfile)
    setPositions(revival.positions)
    setPositionNote(revivalNote(revival))
    setMarks(reviveMarks(spot.marks ?? []))
    setGeneration({ status: 'idle' })
    /* Batch SIMPLE-1, Section 0: no mode of its own: picked in setup it stays there; a shared plan opens on the map. */
  }

  /*
   * USE MY LOCATION moves the camera and nothing else.
   *
   * It does NOT set the pin. A browser fix without high accuracy is good to a
   * few hundred metres over GPS and a few kilometres over wifi, so turning it
   * straight into a venue coordinate would be the app asserting a precision it
   * was not given. It takes you to the neighbourhood; the pin is still placed
   * by hand or by search, which is where the precision actually comes from.
   *
   * And nothing is kept. The coordinate goes to flyTo and is not written to
   * localStorage, not put in a saved spot, and not sent anywhere.
   */
  const onUseMyLocation = useCallback((at: LatLon) => {
    /* Its module is the map's own by now (the map's locate button is what calls this). */
    void import('./lib/locateOnce.ts').then((m) => mapHandle.current?.flyTo(at, m.LOCATED_ZOOM))
  }, [])

  const onShotListChange = (text: string) => {
    setShotListText(text)
    setDesiredShots(parseShotList(text))
  }

  const onGenerate = async () => {
    /*
     * WHY IT CANNOT RUN, SAID ON THE SCREEN THE BUTTON IS ON.
     *
     * This used to navigate to SETUP from inside the handler, in the same
     * breath as writing the reason into generation state. PlanStatus, the only
     * thing that renders that state, lives inside PlanMode, so the navigation
     * unmounted the message before a frame was drawn. The button did nothing,
     * visibly, every time the brief was empty, which since the chips arrived is
     * most of the time. Measured in the browser; see src/lib/generateGate.ts.
     *
     * Nothing navigates here now. The block is shown where it happened, with a
     * button that goes and fixes it, so leaving the screen is a choice the
     * shooter makes after reading why.
     */
    const block = generateBlock({ errors, missing })
    if (block !== null) {
      setGeneration({ status: 'blocked', block })
      return
    }

    /*
     * SUGGEST IS ARITHMETIC NOW, NOT A MODEL.
     *
     * This used to capture the map as a JPEG and ask a model where to stand.
     * From straight above a model cannot tell a two-storey building from a
     * twelve-storey one, so it put tripods behind hotels. The positions are
     * worked out in src/core/suggest.ts from the kit in the bag, building
     * footprints and heights, water, airspace, the shooter's own marks, the
     * terrain when it is on, and the sun at the scrubbed moment.
     */
    if (aim === null || centre === null || venueWindow === null) {
      setGeneration({ status: 'error', message: 'Set the venue and the window first.' })
      return
    }
    const shootAt = scrubbedAt ?? venueWindow.middle
    /* Notes from the old capture path would describe a run that no longer happens. */
    setSiteNote(null)
    setTerrainNote(null)
    setGeneration({ status: 'working', stage: 'capture' })
    /* Batch Polish, Section 1: the suggester (and the FAA grid it reads, 947 KB of source) is its own download, asked for when it runs. */
    const { runSuggest } = await import('./lib/suggestRun.ts')
    const outcome = await runSuggest({
      subject: aim,
      reach: { centre, radiusMeters: reachMeters },
      profile: kitProfile,
      bag: kit,
      platforms: allowedPlatforms(platformFilter),
      airAltitudeFeet: DEFAULT_ALTITUDE_FEET,
      sun: getSunPosition(shootAt, aim.lat, aim.lon),
      subjectWidthMeters: subjectAcrossMeters(venue),
      date: venue.date,
      /* The shooter's marks and the power lines OSM maps: sightline.ts judges both. */
      marks: siteMarks,
      ...(mapHandle.current?.elevationAt === undefined || !settings.showTerrain
        ? {}
        : { elevationAt: (at: LatLon) => mapHandle.current?.elevationAt(at) ?? null }),
      units: settings.units,
      laanc: laancHere(venue),
      approvedCeilingFeet: approvedCeilingHere(venue),
      shootAt,
      onStage: (stage) => setGeneration({ status: 'working', stage }),
    })
    if (outcome.status === 'error') {
      setGeneration({ status: 'error', message: outcome.message })
      return
    }
    if (outcome.site !== null) {
      setLand(outcome.site.land)
      setOsmPower(outcome.site.power)
    }

    setPositions(outcome.positions)
    /* SIMPLE-8d-1b, 2: cones on when positions exist; two to four of them read, six overlapping did not. */
    setConeMode(outcome.positions.length > 0 ? 'all' : 'none')
    setLensFilters([])
    setIsolatedId(null)
    setGeneration({
      status: 'done',
      count: outcome.positions.length,
      dropped: 0,
      summary: outcome.summary,
    })
    // Stay on the map and frame everything that was just placed.
    /* SIMPLE-8d-1e 4: the same points Back from a plan chip's Weather map frames (src/core/planFrame.ts). */
    const framed = planFramePoints(outcome.positions, aim)
    window.setTimeout(() => mapHandle.current?.fitAll(framed), 60)
  }

  /*
   * DONE RUNS SUGGEST (SIMPLE-8d-1b, 2). Done used to land on "0 positions ·
   * That window is not now" with a small Suggest button: the app's main
   * output, missing. The ask is a ref, spent once, so coming back to the map
   * from Field or the home never runs it again.
   */
  const generateNow = useRef(onGenerate)
  generateNow.current = onGenerate
  useEffect(() => {
    if (!suggestOnDone.current || mode !== 'plan') return
    suggestOnDone.current = false
    void generateNow.current()
  }, [suggestAsk, mode])
  /* The one fix a "nothing qualified" offers, then Suggest again with it. */
  const onEmptyFix = (fix: 'walk-farther' | 'ground-only') => {
    if (fix === 'walk-farther') {
      const next = nextWalkStep(reachMeters)
      if (next === null) return
      setReachMeters(clampRadius(next))
    } else {
      setPlatformFilter('ground')
    }
    suggestOnDone.current = true
    setSuggestAsk((n) => n + 1)
  }

  const flyToPosition = (id: string) => {
    onSelectPosition(id)
    const target = plan.find((p) => p.position.id === id)
    if (target !== undefined) mapHandle.current?.flyTo(target.position.at)
  }

  const fitTargets = [...plan.map((p) => p.position.at), ...(aim === null ? [] : [aim])]

  /*
   * The window is named with its zone, and it comes FIRST.
   *
   * This line is the only part of the sheet visible at peek, it is one line, and
   * it ellipsizes. With the venue name leading, a 390px phone cut it at
   * "Brew River Dock Bar · 11:00 to 15:..." and threw away the zone, which is the
   * exact ambiguity the timezone work existed to remove. The window is the part
   * that has to survive truncation; the venue name is already on the map.
   */
  const zoneSuffix = venueWindow === null || venueWindow.timeZoneShort === '' ? '' : ` ${venueWindow.timeZoneShort}`
  const windowSpan = formatSpan(formatWallTime(venue.startTime) ?? venue.startTime, formatWallTime(venue.endTime) ?? venue.endTime)
  const venueShort = shortVenueLabel(venueNameState, venue.latitude, venue.longitude, nearbyName)
  /*
   * THE OPTIC, SAID ONCE, when every position shares it.
   *
   * The map plates drop it in that case, because six plates reading SIGMA is
   * six copies of a constant. The answer to "on what" still has to exist
   * somewhere, so it moves here, in full rather than as the short tag: this
   * line has room and "Sigma 28-75 f2.8" is the real answer that "SIGMA" is
   * only shorthand for. Null when the positions differ, because then every
   * plate is already carrying its own and this would be the repetition.
   */
  const oneOptic = sharedOptic(visiblePlan.map((p) => ({ opticName: p.optic.name })))

  /*
   * WHAT IS COMING, FROM THE PACKED KIT RATHER THAN FROM THE PLAN.
   *
   * The plan's shared optic is the right answer once positions exist and says
   * nothing before they do, which is most of the time somebody is looking at
   * this line. And on a drone shoot it named a lens: see src/core/kitLine.ts,
   * where the per-platform rule lives.
   *
   * The plan's optic still wins when there IS one, because by then it is the
   * measured answer for the positions on screen rather than what is in the bag.
   */
  const packedLine = kitLine(kitProfile, kit, platformFilter)
  const gearLine = oneOptic ?? packedLine

  const summary =
    centre === null
      ? 'No venue set'
      : `${windowSpan}${zoneSuffix} · ${venueShort}${
          gearLine === null ? '' : ` · ${gearLine}`
        }`

  /*
   * What is actually missing, for the forward button to point at: the first
   * field validateVenue flagged, read straight off its errors. See setupGap.
   */
  const gap = setupGap(errors)
  const missing = gap?.target ?? null
  const [pointAt, setPointAt] = useState<{
    field: SetupTarget | null
    tick: number
  }>({ field: null, tick: 0 })

  /** Takes the shooter to the thing a block named, and points at it. */
  const onFixBlock = useCallback((field: SetupTarget | null) => {
    /* Inside the planner already (the shoot card shows only on an ask): back to setup on the same ask. */
    setView((v) => setupFor(v.mode === 'plan' ? v.ask : null, v))
    if (field !== null) setPointAt((current) => ({ field, tick: current.tick + 1 }))
    setGeneration({ status: 'idle' })
  }, [])

  /* Which steps are reachable. See src/lib/mode.ts. */
  const available: ModeAvailability = {
    venueReady: !hasErrors(errors),
    hasPlan: plan.length > 0,
  }

  /*
   * ANY STAGE FROM ANY STAGE. NO GATE.
   *
   * WHAT WAS HERE: `if (canEnter(next, available) || next === mode) setMode(next)`
   * -- the availability check, with a comment above the nav insisting the nav
   * called this "directly rather than through the availability gate". The
   * comment was written when the stepper was replaced and the gate was left
   * in. Pressing FIELD with no plan did nothing at all: no event, no feedback,
   * nothing to press next. The reachability audit found it by clicking FIELD
   * and reading the shell's own stage class afterwards.
   *
   * A SCREEN WITH NOTHING TO SHOW SAYS SO IN ITS OWN CONTENT, which is a
   * better place for it than a tab that refuses to move -- and that content
   * has to offer the control, which is why FIELD's empty state now carries a
   * button back to PLAN rather than the sentence "Generate a plan first".
   *
   * `blockedReason` stays, and is the only thing left of the gate: the
   * forward bar says why the next step is not earned yet, which is a
   * statement about the work and not a lock on the navigation. `canEnter`
   * existed only to make this line refuse, and is deleted with it.
   */
  const goTo = (next: 'plan' | 'field') => setMode(next)

  /*
   * THE PEEK LINE SAYS SOMETHING OR IT IS NOT THERE.
   *
   * It used to read `Shoot setup · 11:00-15:00 EDT · Brew River Dock Bar,
   * Salisbury MD` whenever nothing was happening -- which is the venue bar's
   * two fields, word for word, a hundred pixels below the venue bar. Two
   * sources for one fact (shape A in docs/failure-modes.md), and it cost
   * every card in the sheet about fifty pixels before the card began.
   *
   * While a plan is generating it is a different matter: the step count is
   * the only place that progress is reported, and nothing above says it.
   */
  const peekStatus =
    generation.status === 'working'
      ? {
          label: `Generating · step ${stageIndex(generation.stage) + 1} of ${GENERATE_STAGES.length}`,
          line: stageLabel(generation.stage),
        }
      : null

  /* SIMPLE-8b 1.3: Shoot mode's "Plan a shoot" (Menu › Plan a shoot's own door) and Your plans, kept out of App's own render (src/lib/homePlanDoor.ts). */
  const homeDoor = useHomePlanDoor(spots, {
    planShoot: () => onMenuTarget('setup'),
    openPlan: (spot) => {
      loadSpot(spot)
      setBriefOpen(false)
      setMode('plan')
    },
  })

  return (
    /*
     * ONE PROVIDER AT THE ROOT, so the switch reaches the ray plates on the
     * map and the degrees on the time bar in the same flip. There is no
     * subtree anywhere that wants a different answer.
     */
    <NumeralsProvider show={settings.showNumbers}>
    <div className={`shell shell--${mode}`}>
      {/*
        * A NEWER BUILD ANNOUNCES ITSELF HERE, above everything, in every mode.
        * The one service worker keeps the app shell network-first, so it holds
        * no stale build; what can is iOS Safari keeping index.html. See
        * src/lib/build.ts and src/sw/shellRoutes.ts.
        */}
      {/*
        * THE COVER ON A FIRST RUN, AND /how WHENEVER IT IS ASKED FOR.
        *
        * `landingSeen` decides the FIRST RUN. The path decides everything
        * after it: /how is a real URL, so it has to render the page whether or
        * not the shooter has been here before, including when it is pasted to
        * somebody who has the app already.
        */}
      {landingSeen && !atHowPath ? null : (
        <Suspense fallback={null}>
          <Landing
            onDismiss={() => { setLandingSeen(true); setAtHowPath(false) }}
            onBestSky={() => {
              /* Batch CORE, Section 6.1: "Where's the color tonight?" opens Best Sky once first run has a spot. */
              try {
                localStorage.setItem(AFTER_FIRST_RUN_KEY, 'bestsky')
              } catch {
                /* Not kept: first run ends on the home. */
              }
              setLandingSeen(true)
              setAtHowPath(false)
            }}
          />
        </Suspense>
      )}
      {!nowOpen ? null : (
        <Suspense fallback={null}><NowScreen onClose={() => setNowOpen(false)} onPlanHere={PLANNER_EXTRA_DOORS ? planFromNow : undefined} /></Suspense>
      )}

      {privacyOpen ? <Suspense fallback={null}><PrivacyPage onClose={closePrivacy} /></Suspense> : null}
      {creditsOpen ? <Suspense fallback={null}><CreditsPage onClose={closeCredits} /></Suspense> : null}
      {/* Batch SIMPLE-4, Section 0: kept on this phone too (src/lib/errorLog.ts diedIn), so 3D and Fly stay shut until a Try again. */}
      {died === null ? null : <ScreenFailCard title={MEMORY_TITLE} message={`${failedWords({ where: died, why: 'reloaded' })} Back on the 2D map; 3D and Fly stay shut until you try again.`} backLabel={BACK_TO_2D} onBack={() => setDied(null)} />}
      <NewBuildNotice check={newBuild} />
      {/*
        PLAN A SHOOT v2, 8 (plan2-78): Menu › Kit, Settings › Camera + lenses and Drone, the map's Edit kit open the
        new Kit sheet (board PS_Kit, the brand look) over the screen. The old Kit drawer (its "02", its squares,
        "Shelve") is what they open with PLAN_SHOOT_V2 off, unchanged; the old wizard's own drawer is the wizard's.
      */}
      {gearDrawer === 'kit' && PLAN_SHOOT_V2 ? (
        <Suspense fallback={null}>
          <KitSheet
            over
            state={{ profile: kitProfile, bag: kit }}
            onChange={(next) => {
              setKitProfile(next.profile)
              setKit(next.bag)
              yoursChanged('kit')
            }}
            onImport={(text) => {
              const got = readKitFile(text)
              if (!got.ok) return got.reason
              importKit(got.kit)
              yoursChanged('kit')
              return 'Kit replaced from the file.'
            }}
            onClose={() => setGearDrawer(null)}
            foot={
              <>
                <button
                  type="button"
                  className="kitsheet__pill"
                  onClick={() => {
                    setGearDrawer(null)
                    /* As the old drawer's: Exposure takes Settings' place; its close is the map. */
                    setPageFromHome(false)
                    setBriefOpen(false)
                    setMode('plan')
                    setCardRequest((r) => ({ kind: 'exposure', tick: r.tick + 1 }))
                  }}
                >
                  Try your settings on a photo
                </button>
                <button
                  type="button"
                  className="kitsheet__pill"
                  onClick={() => {
                    setGearDrawer(null)
                    setViewfinderOpen(true)
                  }}
                >
                  Viewfinder
                </button>
              </>
            }
          />
        </Suspense>
      ) : gearDrawer === null ? null : (
        <Suspense fallback={null}>
          <KitSavedDrawer
            drawer={gearDrawer}
            over
            onDone={() => setGearDrawer(null)}
            kit={{ value: kit, onChange: onKitChange, kit: kitProfile, onKitChange: setKitProfile, shelved, onShelve, note: kitNote }}
            saved={{
              spots,
              onSave: saveSpot,
              onLoad: loadSpot,
              onDelete: (id) => setSpots(spots.filter((spot) => spot.id !== id)),
              onImport: (incoming) => setSpots(mergeSpots(spots, incoming)),
              suggestedName: shortVenueLabel(venueNameState, venue.latitude, venue.longitude, nearbyName),
              canSave: centre !== null,
              currentPlan,
            }}
            onOpenExposure={() => {
              setGearDrawer(null)
              /* Exposure takes Settings' place; its close is the map, as from the planner's drawer. */
              setPageFromHome(false)
              setBriefOpen(false)
              setMode('plan')
              setCardRequest((r) => ({ kind: 'exposure', tick: r.tick + 1 }))
            }}
            onOpenViewfinder={() => {
              setGearDrawer(null)
              setViewfinderOpen(true)
            }}
          />
        </Suspense>
      )}
      {/* Batch Polish, Section 1: setup (and its map) mounts when the home is not over it; its state is this component's. */}
      {mode === 'setup' && !briefOpen ? (
        <div className="mode-setup">
          <Suspense fallback={null}>
          <SetupMode
            venue={venue}
            errors={errors}
            onVenueChange={onVenueDraftChange}
            kit={kit}
            onKit={onKitChange}
            kitProfile={kitProfile}
            onKitProfile={setKitProfile}
            shelved={shelved}
            onShelve={onShelve}
            kitNote={kitNote}
            onImportKit={(k) => `Imported: ${importKit(k)}.`}
            spots={spots}
            onSaveSpot={saveSpot}
            onLoadSpot={loadSpot}
            onDeleteSpot={(id) => setSpots(spots.filter((spot) => spot.id !== id))}
            onImportSpots={(incoming) => setSpots(mergeSpots(spots, incoming))}
            currentPlan={currentPlan}
            suggestedName={shortVenueLabel(venueNameState, venue.latitude, venue.longitude, nearbyName)}
            canSave={centre !== null}
            shootKind={shootKind}
            onShootKind={onShootKind}
            platformFilter={platformFilter}
            onPlatformFilter={setPlatformFilter}
            shootLine={shootLine}
            /*
             * THE PROFILE, NOT THE SELECTION. The Drone chip PACKS the
             * aircraft, so reading its availability from what is packed lets
             * Ground untick the aircraft and strand the chip. See canPackAir
             * in src/core/kitPacking.ts.
             */
            airAvailable={canPackAir(kitProfile)}
            venueNameState={venueNameState}
            onUseMyLocation={onUseMyLocation}
            at={centre}
            onPinChange={(at) => {
              keepFirstRun()
              onVenueChange(at)
            }}
            onSearchPick={onPick}
            reachMeters={reachMeters}
            onReachChange={onReach}
            mapHandle={setupMap}
            pendingPin={pendingPin}
            onPendingMove={onPendingMove}
            onConfirmPin={() => {
              keepFirstRun()
              confirmPin()
            }}
            onCancelPin={cancelPin}
            searchBias={centre}
            showPinHint={!pinHintDone}
            onPinDrag={() => setPinHintDone(true)}
            units={settings.units ?? DEFAULT_UNITS}
            /* The ask goes on to the map: the shoot card (Suggest, the positions) is the planner's second half. */
            onDone={() => {
              /* SIMPLE-8d-1b, 2: Done lands with positions: Suggest runs once the map is up (the effect by onGenerate). */
              suggestOnDone.current = doneSuggests(positions)
              setView((v) => ({ mode: 'plan', ask: v.mode === 'setup' ? v.ask : null }))
              setSuggestAsk((n) => n + 1)
            }}
            pointAt={pointAt}
            doneBlocked={gap !== null ? gap.copy : null}
            returning={lastSetup !== null}
            onMenu={() => setMenuOpen(true)}
            menuOpen={menuOpen}
            drawerRequest={drawerRequest}
            onOpenExposure={() => {
              setMode('plan')
              setCardRequest((r) => ({ kind: 'exposure', tick: r.tick + 1 }))
            }}
            onOpenViewfinder={() => {
              setMode('plan')
              setViewfinderOpen(true)
            }}
            onAddPosition={() => {
              /* There are no positions in setup: the + goes to the plan, armed, still the planner. */
              setView((v) => ({ mode: 'plan', ask: v.mode === 'setup' ? v.ask : null }))
              setPlacing(true)
            }}
          />
          </Suspense>
        </div>
      ) : null}

      {nearUp && nearLive !== null ? (
        <Suspense fallback={null}>
        <NearYou
          items={nearLive}
          onGo={goNear}
          onNotNow={() => {
            nearMod.current?.snoozeNearMe()
            setNearItems(null)
          }}
        />
        </Suspense>
      ) : null}
      {mode === 'plan' && mapSeen ? (
        <Suspense fallback={null}>
        {/* Batch CORE, Section 2.3: a planner crash says so on the planner; Back is the home. */}
        <ScreenBoundary name="Planner" onBack={() => setBriefOpen(true)}>
        <PlanMode
          backupReminder={
            backupNag === null
              ? null
              : {
                  line: backupNag,
                  onBackup: () => {
                    void backupMod.current?.backupShare().then((r) => {
                      if (r !== 'cancelled') setBackupNag(null)
                    })
                  },
                  onDismiss: () => {
                    backupMod.current?.markReminded(localStorage)
                    backupMod.current?.markPlansReminded(localStorage)
                    setBackupNag(null)
                  },
                }
          }
          place={place}
          groups={{ water: groups.water, land: groups.land, surf: surfInMenu }}
          /* One name for the place, in the bar and on the shoot card alike. */
          venueNameLine={venueShort}
          units={settings.units ?? DEFAULT_UNITS}
          onUnits={(next) => setSettings({ ...settings, units: next })}
          /*
           * ABOUT'S DOORS. /how is one page with two entry points, and kit,
           * spots and the key already live in Setup -- About points at them
           * rather than growing a second copy of each.
           */
          onHow={() => {
            setAtHowPath(true)
            window.history.pushState({}, '', '/how')
          }}
          onShowHome={() => {
            setLandingSeen(false)
            window.history.pushState({}, '', '/')
          }}
          onEditKit={() => onMenuPick('kit')}
          mapHandle={mapHandle}
          venue={centre}
          onVenueChange={onVenueChange}
          plan={plan}
          visiblePlan={visiblePlan}
          conePlan={conePlan}
          platformFilter={platformFilter}
          showLabels={settings.showLabels}
          onShowLabels={(next) => setSettings({ ...settings, showLabels: next })}
          showTerrain={settings.showTerrain}
          onShowTerrain={(next) => setSettings({ ...settings, showTerrain: next })}
          showBuildings={settings.showBuildings}
          onShowBuildings={(next) => setSettings({ ...settings, showBuildings: next })}
          onPlatformFilter={setPlatformFilter}
          platformCounts={platformTally}
          hiddenByPlatform={hiddenByPlatform}
          /*
           * WHAT THE SHOOTER OWNS, NOT WHAT IS TICKED RIGHT NOW. This read
           * droneAvailable(kit, ...), which asks the SELECTION -- so any
           * state that emptied the selection of drones disabled the segment
           * that is the only way to get them back. canPackAir asks the
           * profile: a drone in the bag means AIR is selectable, always.
           */
          airAvailable={canPackAir(kitProfile)}
          pilotAt={pilotAt}
          onPilotMove={onPilotMove}
          addsAir={addsAir}
          placeBlocked={placeBlocked}
          placingPilot={placingPilot}
          aimAt={aimAt}
          placingAim={placingAim}
          onPlacingAim={setPlacingAim}
          onAimAt={onAimAt}
          airAltitudeFeet={plannedAltitudeFeet}
          laanc={laancHere(venue)}
          onLaanc={(on) => setVenue((current) => withLaanc(current, on))}
          approvedCeiling={laancHere(venue) ? (venue.laancCeilingFeet ?? '') : ''}
          onApprovedCeiling={(typed) => setVenue((current) => withApprovedCeiling(current, typed))}
          onPlacingPilot={setPlacingPilot}
          onSetAltitude={onSetAltitude}
          onSetShotType={onSetShotType}
          onSetYaw={onSetYaw}
          planCoverage={plan.length === 0 ? null : planCoverage}
          onPositionMove={onPositionMove}
          sun={sun}
          sunOverlay={sunOverlay}
          showSun={showSun}
          onShowSun={setShowSun}
          showArc={showArc}
          onShowArc={setShowArc}
          showSky={showSky}
          onShowSky={(next) => {
            /*
             * Through the one panel value, so opening the sky key closes
             * whatever else was open rather than stacking on it.
             */
            setMapPanel(next ? 'sky' : 'none')
            if (next) {
              setMarkDraft([])
              setSelectedMarkId(null)
            }
          }}
          wind={wind}
          windLevels={windLevels}
          gustMps={gustMps}
          windAt={windAt}
          windPast={windPast}
          windHeight={windHeight}
          ratedWindMps={rated.mps}
          ratedWindSource={rated.source}
          venueCloud={venueCloud}
          onExport={onExportAll}
          onImport={onImportFile}
          /* SIMPLE-8b 1.5: Settings › Plans, Back up plans and Restore (merges, the newer save winning). */
          plans={{ spots, onSpots: setSpots }}
          planToSave={currentPlan}
          venueCache={venueCache}
          getView={() => mapHandle.current?.viewport()?.bounds ?? null}
          forecast={forecastProvenance}
          forecastReason={forecastReason}
          lowTide={lowTide}
          sky={sky}
          /* Batch SIMPLE-4, Section 1.5: the selection and the arming are the planner's, handed over only while the view holds the ask (src/lib/planner.ts whilePlanning). */
          selectedId={whilePlanning(view, selectedId, null)}
          onSelect={onSelectPosition}
          selected={whilePlanning(view, selected, null)}
          onFlyTo={flyToPosition}
          coneMode={coneMode}
          onConeMode={setConeMode}
          lensFilters={lensFilters}
          onLensFilters={setLensFilters}
          isolatedId={isolatedId}
          onClearIsolate={() => setIsolatedId(null)}
          onIsolate={setIsolatedId}
          venueWindow={venueWindow}
          scrubbedAt={scrubbedAt}
          scrub={scrub}
          onScrub={setScrub}
          onResetTime={() => setScrub(openingScrub(venue, new Date()))}
          onShootWindow={() => setScrub(0)}
          onJumpDay={(date: string, at: Date) => {
            jumpTo.current = at.getTime()
            if (date === venue.date) {
              const w = resolveWindow(venue)
              jumpTo.current = null
              if (w !== null) setScrub((at.getTime() - w.start.getTime()) / Math.max(60_000, w.end.getTime() - w.start.getTime()))
            } else setVenue((current) => ({ ...current, date }))
          }}
          planNow={planNowShown}
          onPlanForNow={onPlanForNow}
          tide={tide}
          tideNow={tideNow}
          tideExtremes={tideExtremes}
          generation={generation}
          siteNote={siteNote}
          terrainNote={terrainNote}
          positionNote={positionNote}
          onGenerate={() => void onGenerate()}
          onEmptyFix={onEmptyFix}
          onFixBlock={onFixBlock}
          kitProfile={kitProfile}
          kitSelection={kit}
          marks={siteMarks}
          marking={marking}
          onMarking={(next) => {
            setMapPanel(next ? 'hazards' : 'none')
            if (!next) {
              setMarkDraft([])
              setSelectedMarkId(null)
            }
          }}
          markKind={markKind}
          onMarkKind={setMarkKind}
          markDrawing={markDrawing}
          onMarkDrawing={(next) => {
            setMarkDrawing(next)
            setMarkDraft([])
          }}
          markDraft={markDraft}
          onMarkAt={onMarkAt}
          onFinishLine={onFinishLine}
          onCancelLine={() => setMarkDraft([])}
          selectedMark={selectedMark}
          onSelectMark={setSelectedMarkId}
          onChangeMark={onChangeMark}
          onDeleteMark={onDeleteMark}
          shootDate={venue.date}
          skyLayer={skyLayer}
          onSkyLayer={setSkyLayer}
          placing={whilePlanning(view, placing, false)}
          onPlacing={setPlacing}
          onAddAt={addPositionAt}
          onDeletePosition={onDeletePosition}
          onDuplicatePosition={onDuplicatePosition}
          onMovePosition={onMovePosition}
          onSetOptic={onSetOptic}
          pack={pack}
          packIsCurrent={packIsCurrent}
          packState={packState}
          onPreparePack={() => void preparePack()}
          onGoToField={() => goTo('field')}
          goToFieldBlocked={blockedReason('field', available)}
          desiredShots={desiredShots}
          shotListText={shotListText}
          onShotListText={onShotListChange}
          showNumbers={settings.showNumbers}
          onShowNumbers={(on) => setSettings({ ...settings, showNumbers: on })}
          newBuild={newBuild}
          summary={summary}
          peekStatus={peekStatus}
          fitTargets={fitTargets}
          /* No foot: the tab row is gone, and the menu is in the top bar. */
          footer={null}
          onMenu={() => setMenuOpen(true)}
          menuOpen={menuOpen}
          cardRequest={cardRequest}
          covered={briefOpen}
          onMapShown={() => setMapShown(true)}
          onViewfinder={() => setViewfinderOpen(true)}
          bag={kit}
          /* Batch MAP2, Section 3: the place pill finds a spot (search v2); the + is Shoot setup. */
          onSearch={() => setSpotPickOpen(true)}
          onShootSetup={() => openPlanner('features-tool')}
          /* Batch SIMPLE-2, Section 0: Features › Plan a shoot is one of the extra doors, shut (src/config/flags.ts). */
          planShoot={PLANNER_EXTRA_DOORS && showsPhotoTools(activities)}
          planner={plannerOnMap(view)}
          momentChip={plannerOnMap(view) ? momentChip : null}
          onHome={() => setBriefOpen(true)}
          onPageBack={() => {
            if (!pageFromHome) return
            setPageFromHome(false)
            setBriefOpen(true)
          }}
          onOpenNow={() => setNowOpen(true)}
          onBackToNow={onBackToNow}
          nearUp={nearUp}
          onBannerRoom={onBannerRoom}
        />
        </ScreenBoundary>
        </Suspense>
      ) : null}

      {mode === 'field' ? (
        <Suspense fallback={null}>
        <FieldMode
          plan={plan}
          venue={centre}
          tide={tide}
          pack={packIsCurrent ? pack : null}
          onPlan={() => setMode('plan')}
          footer={null}
          onMenu={() => setMenuOpen(true)}
          menuOpen={menuOpen}
        />
        </Suspense>
      ) : null}

      {/*
        * A SHARED PLAN IS OFFERED, NOT APPLIED. Opening a link should never
        * silently replace what someone was working on.
        */}
      {sharedPlan === null ? null : (
        <div className="confirm confirm--shared" role="dialog" aria-label="Shared plan">
          <div className="confirm__text">
            <span className="confirm__q">Open the shared plan?</span>
            <span className="confirm__name">{sharedPlan.name}</span>
            <span className="confirm__hint">It replaces the plan on screen. Save yours first if you want it.</span>
          </div>
          <div className="confirm__actions">
            <button type="button" className="confirm__no" onClick={() => setSharedPlan(null)}>
              Not now
            </button>
            <button
              type="button"
              className="btn btn--primary confirm__yes"
              onClick={() => {
                loadSpot(sharedPlan)
                setSharedPlan(null)
                setMode('plan')
              }}
            >
              Open
            </button>
          </div>
        </div>
      )}

      {viewfinderOpen && centre === null ? (
        <Suspense fallback={null}>
        <ViewfinderNeedsPlace
          onSetup={() => {
            setViewfinderOpen(false)
            /* With no place the setup shows anyway (shownMode), door or no door. */
            openPlanner('viewfinder-set-up')
          }}
          onClose={() => setViewfinderOpen(false)}
        />
        </Suspense>
      ) : null}
      {viewfinderOpen && centre !== null ? (
        <Suspense fallback={null}>
        <Viewfinder
          venue={centre}
          pins={plan.map((p) => ({ id: p.position.id, label: String(p.position.number), at: p.position.at }))}
          profile={kitProfile}
          bag={kit}
          timeZone={shownZone}
          units={settings.units}
          preset={viewfinderPresetNow}
          onClose={() => setViewfinderOpen(false)}
        />
        </Suspense>
      ) : null}

      {/* FIRST RUN, NO SETUP (Batch I, Section 1): no spot yet, so "Where do you go?" (Batch M), over everything. */}
      {(firstRunSearch && !firstRunWhat) || spotPickOpen ? (
        <Suspense fallback={null}>
        <SpotPicker
          title={centre === null ? 'Where do you go outside?' : 'Find a spot'}
          saved={spots.flatMap((sp) => {
            const at = venueLatLon(sp.venue)
            return at === null ? [] : [{ id: sp.id, name: sp.name, at }]
          })}
          around={centre}
          onPick={chooseSpot}
          onClose={centre === null ? undefined : () => setSpotPickOpen(false)}
          /* SIMPLE-6, H2.1: the first run's ‹ goes back to the landing page (the system Back presses it, src/lib/systemBack.ts). */
          onBack={firstRunSearch && !spotPickOpen ? () => (WHAT_BEFORE_WHERE && whatThisRun.current ? setWhatAgain(true) : setLandingSeen(false)) : undefined}
          onDropPin={() => {
            setPinDropWanted(true)
            setSpotPick(null)
            setBriefOpen(false)
            openPlanner('first-pin')
          }}
        />
        </Suspense>
      ) : null}
      {briefOpen && centre !== null && !spotPickOpen && !HOME_OLD ? (
        /* THE HOME (Batch SIMPLE-2, Section 2): the spot, one moment when it is worth it, the weather, six tiles in the persona's order, Map and ☰. */
        <TileHome
          venue={centre}
          placeName={venueShort}
          timeZone={shownZone}
          units={settings.units}
          drone={briefDrone}
          now={briefNow}
          persona={persona}
          show={homeShow}
          toast={pickToast}
          hint={tileHint && pickToast === null}
          onHintDone={() => {
            doneTileHint()
            setTileHint(false)
          }}
          onClose={() => setBriefOpen(false)}
          onOpenMap={openMapButton}
          onMenu={() => setMenuOpen(true)}
          onSwitchSpot={() => setSpotPickOpen(true)}
          onPersona={() => setAskWhat(true)}
          onOpen={tileOpen}
          /* Batch SIMPLE-5, Section 5.2: ☆ keeps this spot in Your spots (on this phone only), ★ takes it out again (src/core/savedHere.ts). */
          starred={savedHere(spots, centre) !== null}
          onStar={() => {
            const had = savedHere(spots, centre)
            if (had !== null) setSpots(spots.filter((sp) => sp.id !== had))
            else setSpots(mergeSpots(spots, [{ ...spotNamed(venueShort), venue: { ...venue, name: null, latitude: centre.lat.toFixed(6), longitude: centre.lon.toFixed(6) }, positions: [], marks: [] }]))
            yoursChanged('spot')
          }}
          /* SIMPLE-8b 1.3: Shoot mode's "Plan a shoot" is Menu › Plan a shoot's own door; Your plans are the planner's saves, a tap opens one on the map (as a shared plan's Open). */
          {...homeDoor}
        />
      ) : null}
      {briefOpen && centre !== null && !spotPickOpen && HOME_OLD ? (
        /* THE HOME (Batch M, Section 3), behind HOME_OLD: the front door, weather first, ordered by what you do. */
        <Suspense fallback={null}>
        <Home
          venue={centre}
          placeName={venueShort}
          timeZone={shownZone}
          units={settings.units}
          drone={briefDrone}
          now={briefNow}
          onClose={() => setBriefOpen(false)}
          onOpenMap={() => {
            setBriefOpen(false)
            setMode('plan')
          }}
          onMenu={() => setMenuOpen(true)}
          onSwitchSpot={() => setSpotPickOpen(true)}
          onViewfinder={showsPhotoTools(activities) ? () => setViewfinderOpen(true) : undefined}
          onOpen={(t) => {
            /* The Weather and Sky pages open over the home: Back is the home again. */
            if (t === 'weather' || t === 'sky' || t === 'drone' || t === 'bestsky') {
              homeOpen(t)
              return
            }
            setBriefOpen(false)
            homeOpen(t)
          }}
        />
        </Suspense>
      ) : null}
      {droneOpen && (droneAt !== null || centre !== null) ? (
        <Suspense fallback={null}>
        <DronePage
          venue={droneAt ?? (centre as LatLon)}
          /* Batch FIX, Section 6.1: your spot's name when the pin is one of your saved spots ("Chic's Beach", not the city). */
          placeName={droneAt?.name ?? spotNameAt(spots, centre as LatLon) ?? venueShort}
          timeZone={shownZone}
          units={settings.units}
          now={briefNow}
          drone={briefDrone}
          tab={droneTab}
          onBack={() => {
            setDroneOpen(false)
            /* PLAN A SHOOT v2, 7: opened from the plan's drone card, Back is the plan. */
            if (droneAt !== null) {
              setDroneAt(null)
              setPlanOpen(true)
            }
          }}
          onMap={() => {
            setDroneAt(null)
            setDroneOpen(false)
            setBriefOpen(false)
            setMode('plan')
          }}
          onPreflight={() => {
            setDroneOpen(false)
            setBriefOpen(false)
            onMenuPick('preflight')
          }}
          onFly={() => {
            setDroneOpen(false)
            setBriefOpen(false)
            setMode('plan')
            setCardRequest((r) => ({ kind: 'fly', tick: r.tick + 1 }))
          }}
          /* Batch SIMPLE-1, Section 1: Preflight's "Plan a shoot ›" is Menu › Plan a shoot. PLAN A SHOOT v2, 8 (plan2-78): Pick the shot on the page's own day and spot, not the wizard. */
          onPlanShoot={(day) => {
            const at = droneAt ?? centre
            setDroneOpen(false)
            setBriefOpen(false)
            if (PLAN_SHOOT_V2 && at !== null) {
              const name = droneAt?.name ?? spotNameAt(spots, at) ?? venueShort
              setDroneAt(null)
              setPickOpen({ spot: { name, lat: at.lat, lon: at.lon }, ...droneDoor(day), from: 'drone-preflight' })
            } else openPlanner('drone-preflight')
          }}
          onSaveSpot={(at, name) => {
            /* Batch DRONE, Section 2.3: the Airspace tab's marker, saved on this phone as a spot of its own (no positions). */
            setSpots(mergeSpots(spots, [{ ...spotNamed(name), venue: { ...venue, name: null, latitude: at.lat.toFixed(6), longitude: at.lon.toFixed(6) }, positions: [], marks: [] }]))
            yoursChanged('spot')
          }}
        />
        </Suspense>
      ) : null}
      {skyOpen && centre !== null ? (
        <Suspense fallback={null}>
        <SkyPage
          venue={centre}
          placeName={venueShort}
          timeZone={shownZone}
          now={briefNow}
          {...(skyTab === undefined ? {} : { initialTab: skyTab })}
          miles={settings.units.distance === 'ft'}
          saved={spots.map((sp) => ({ id: sp.id, name: sp.name, at: { lat: Number(sp.venue.latitude), lon: Number(sp.venue.longitude) } }))}
          onBack={() => {
            setSkyOpen(false)
            setSkyTab(undefined)
          }}
          onMap={() => {
            setSkyOpen(false)
            setBriefOpen(false)
            setMode('plan')
          }}
          /* Batch SIMPLE-2, Section 0: Night's moment cards' "Plan ›" is a planner door (src/lib/planner.ts), from a tap. */
          onPlan={(_door, at) => {
            setSkyOpen(false)
            setSkyTab(undefined)
            setBriefOpen(false)
            /* PLAN A SHOOT v2, 8 (plan2-78): Pick the shot on the card's own day, its moonrise or moonset already the plan's moment (the wizard dropped the date). */
            if (PLAN_SHOOT_V2) {
              const spot = { name: venueShort, lat: centre.lat, lon: centre.lon }
              setPickOpen({ spot, ...skyNightDoor(at, spot, zoneForScreen(spot.lat, spot.lon, deviceTimeZone())), from: 'sky-night' })
            } else openPlanner('sky-night')
          }}
          /* Batch SIMPLE-2, Section 3: the Viewfinder is a menu row for everyone now, so the Sky page's button is too (board Sky_Tonight). */
          onViewfinder={() => setViewfinderOpen(true)}
          onCalendar={() => {
            setSkyOpen(false)
            setBriefOpen(false)
            setMode('plan')
            /* Batch LIVE, Section 3.5: from the Sky page, the month filtered to Sky color and the moon. */
            setCardRequest((r) => ({ kind: 'calendar', calFilters: ['sky', 'moon'], tick: r.tick + 1 }))
          }}
          onDetail={(view) => {
            /* Batch DRONE, Section 4: "Sun, moon, night ›" opens its own page, over the Sky page. */
            if (view === 'now') {
              setSmnOpen('auto')
              return
            }
            setSkyOpen(false)
            setBriefOpen(false)
            setMode('plan')
            setCardRequest((r) => ({ kind: 'sky', skyTab: view, tick: r.tick + 1 }))
          }}
          onBestSky={(kind) => {
            /* SIMPLE-8, 1.4: the Color card's door opens on the card's own event, the answer it already read (no second asking). */
            setBestSkyKind(kind)
            setBestSkyOpen(true)
          }}
        />
        </Suspense>
      ) : null}
      {smnOpen !== null && centre !== null ? (
        <Suspense fallback={null}>
          <SunMoonNightPage
            venue={centre}
            placeName={venueShort}
            timeZone={shownZone}
            now={briefNow}
            initial={smnOpen === 'auto' ? undefined : smnOpen}
            onBack={() => setSmnOpen(null)}
            onMap={() => {
              setSmnOpen(null)
              setSkyOpen(false)
              setBriefOpen(false)
              setMode('plan')
            }}
            onPlanMoonrise={() => {
              /* The map's Moonrise card: the same night, worked into a shot list. */
              setSmnOpen(null)
              setSkyOpen(false)
              setBriefOpen(false)
              setMode('plan')
              setCardRequest((r) => ({ kind: 'moonrise', tick: r.tick + 1 }))
            }}
          />
        </Suspense>
      ) : null}
      {bestSkyOpen && centre !== null ? (
        <Suspense fallback={null}>
          <BestSkyPage
            venue={centre}
            placeName={venueShort}
            timeZone={shownZone}
            now={briefNow}
            miles={settings.units.distance === 'ft'}
            saved={spots.map((sp) => ({ id: sp.id, name: sp.name, at: { lat: Number(sp.venue.latitude), lon: Number(sp.venue.longitude) } }))}
            {...(bestSkyKind === undefined ? {} : { only: bestSkyKind })}
            onBack={() => {
              setBestSkyOpen(false)
              setBestSkyKind(undefined)
            }}
            onShowOnMap={(at, when) => {
              /* The map at the spot and the colour's time, the sun's line on: as "Near you" does (goNear). */
              setBestSkyOpen(false)
              setBestSkyKind(undefined)
              setSkyOpen(false)
              setBriefOpen(false)
              jumpTo.current = when.getTime()
              setVenue((current) => ({ ...withCoordinates(current, at), date: when.toLocaleDateString('en-CA') }))
              setMode('plan')
            }}
          />
        </Suspense>
      ) : null}
      {dayOpen && centre !== null ? (
        <Suspense fallback={null}>
          <DaySheetPage
            here={{ id: 'here', name: venueShort, lat: centre.lat, lon: centre.lon }}
            spots={spots.map((sp) => ({ id: sp.id, name: sp.name, lat: Number(sp.venue.latitude), lon: Number(sp.venue.longitude) })).filter((sp) => Number.isFinite(sp.lat) && Number.isFinite(sp.lon))}
            units={settings.units}
            onBack={() => setDayOpen(false)}
            fogAt={dayFogAt}
            onAddPositions={(day) => {
              setDayOpen(false)
              /* PLAN A SHOOT v2: Pick the shot on the sheet's own day and spot (the 22 Dec test: Wed 23 picked here, the map opened on Tue 22). */
              if (PLAN_SHOOT_V2) setPickOpen({ spot: { name: day.spot.name, lat: day.spot.lat, lon: day.spot.lon }, focusDate: day.date, from: 'day-sheet' })
              else openPlanner('menu')
            }}
          />
        </Suspense>
      ) : null}
      {pickOpen !== null ? (
        <Suspense fallback={null}>
          <PickShotPage
            spot={pickOpen.spot}
            focusDate={pickOpen.focusDate}
            kit={{ profile: kitProfile, bag: kit }}
            onKit={(next) => {
              setKitProfile(next.profile)
              setKit(next.bag)
              yoursChanged('kit')
            }}
            onImportKit={(text) => {
              const got = readKitFile(text)
              if (!got.ok) return got.reason
              importKit(got.kit)
              yoursChanged('kit')
              return 'Kit replaced from the file.'
            }}
            kitAsked={kitAsked}
            onKitAsked={() => {
              writeKitAsked()
              setKitAsked(true)
            }}
            picked={pickOpen.picked ?? (shootPlan !== null && shootPlan.spot.lat === pickOpen.spot.lat && shootPlan.spot.lon === pickOpen.spot.lon ? shootPlan.moment : null)}
            onBack={() => {
              const from = pickOpen.from
              setPickOpen(null)
              /* Back is the door it came through. */
              if (from === 'drone-preflight') {
                setDroneTab('preflight')
                setDroneOpen(true)
              } else if (from === 'sky-night') {
                setSkyTab('night')
                setSkyOpen(true)
              } else setDayOpen(true)
            }}
            onByHand={
              PLAN_V2_BY_HAND
                ? () => {
                    setPickOpen(null)
                    openPlanner('menu')
                  }
                : undefined
            }
            onPlan={(m) => {
              const spot = pickOpen.spot
              setShootPlan(pickMoment(shootPlan ?? newPlan(spot), m, spot))
              setPlanFrom(pickOpen.from)
              setPickOpen(null)
              /* PLAN A SHOOT v2, 3 (plan2-34): the plan's page, positions worked out in code; the big map is one tap from it. */
              if (PLAN_SHOOT_V2) setPlanOpen(true)
              else handToMap(m, spot, [])
            }}
          />
        </Suspense>
      ) : null}
      {planOpen && !viewfinderOpen && shootPlan !== null && shootPlan.moment !== null ? (
        <Suspense fallback={null}>
          <PlanPage
            spot={shootPlan.spot}
            moment={shootPlan.moment}
            kit={{ profile: kitProfile, bag: kit }}
            units={settings.units}
            onBack={() => {
              setPlanOpen(false)
              setPickOpen({ spot: shootPlan.spot, focusDate: momentDate(shootPlan.moment as PlanMoment), from: planFrom })
            }}
            onPositions={(ps) => setShootPlan({ ...shootPlan, positions: ps })}
            onMap={(ps) => {
              setPlanOpen(false)
              handToMap(shootPlan.moment as PlanMoment, shootPlan.spot, ps)
            }}
            onViewfinder={() => setViewfinderOpen(true)}
            onPreflight={() => {
              setPlanOpen(false)
              setDroneAt(shootPlan.spot)
              setDroneTab('preflight')
              setDroneOpen(true)
            }}
          />
        </Suspense>
      ) : null}
      {weatherOpen && centre !== null ? (
        <Suspense fallback={null}>
        <WeatherPage
          venue={centre}
          placeName={venueShort}
          timeZone={shownZone}
          units={settings.units}
          now={briefNow}
          at={weatherAt}
          focus={weatherFocus}
          onBack={() => {
            setWeatherOpen(false)
            setWeatherAt(null)
            setWeatherFocus(null)
          }}
          /* Addendum 4, E3: the Weather page's map is the Weather map on Radar (src/core/mapDoor.ts), never the planner map. */
          onMap={() => {
            setWeatherOpen(false)
            const door = mapDoor('weather')
            if (door !== 'planner') openWeatherMap(door)
          }}
          onRadar={() => {
            setWeatherOpen(false)
            openWeatherMap('radar')
          }}
          /* SIMPLE-7 W1: a Sky Glass tile opens its own page, never the planner: the Sky pages over this one (Back comes here), the Wind map in its place. */
          onTile={(t) => {
            if (t === 'wind') setWeatherOpen(false)
            tileOpen(t)
          }}
          onSpot={() => {
            setWeatherOpen(false)
            /* SIMPLE-8b: over the home this tap leaves up, not the Weather page it closes (src/lib/spotPick.ts openSpotPickClosing). */
            setSpotPick(openSpotPickClosing(surfaceUp, 'weatherOpen'))
          }}
        />
        </Suspense>
      ) : null}

      {fishOpen && centre !== null ? (
        /* Batch SIMPLE-2, Section 4: the Fish page (Today · Week), from the home's Fish and Water tiles. */
        <Suspense fallback={null}>
          <FishPage venue={centre} placeName={spotNameAt(spots, centre) ?? venueShort} timeZone={shownZone} units={settings.units} now={briefNow} onBack={() => setFishOpen(false)} />
        </Suspense>
      ) : null}
      {reportOpen && centre !== null ? (
        /* Batch SIMPLE-2, Section 3: Menu › Field report, the Surf page's own report page (kept on this phone). */
        <Suspense fallback={null}>
          <FieldReportCard spot={spotKey(centre)} at={centre} name={spotNameAt(spots, centre) ?? venueShort} timeZone={shownZone} buoyFt={null} now={() => Date.now()} startOpen onClose={() => setReportOpen(false)} />
        </Suspense>
      ) : null}

      {askWhat && ACTIVITY_MULTI ? (
        <Suspense fallback={null}>
        <ActivityPicker
          variant="sheet"
          value={activities}
          onDone={(picked) => {
            setActivities(picked)
            setAskWhat(false)
          }}
          onLater={() => setAskWhat(false)}
        />
        </Suspense>
      ) : null}
      {(askWhat || firstRunWhat) && !ACTIVITY_MULTI && !PICKER_ONE_TAP ? (
        /* Batch SIMPLE-6, H4: pick all that apply; Done, or "Show me everything". Then one line on the home says what it shows. */
        /* SIMPLE-8b 1.12: also the first run's first page (firstRunWhat), with a ‹ back to the landing; answered, the where page is next. */
        <Suspense fallback={null}>
          <PicksPicker
            value={homeShow === null ? null : homeShow.picks.length === 0 && homeShow.tiles.length > 0 ? null : homeShow.picks}
            onBack={firstRunWhat ? () => setLandingSeen(false) : undefined}
            onDone={(picks) => {
              const next = showForPicks(picks)
              setHomeShow(next)
              if (homeShow === null && markTileHintDue()) setTileHint(true)
              answered(homeToastOnce(homeToast(next, HOME_FISH_TILE)))
            }}
            onEverything={() => {
              const next = showEverything(HOME_FISH_TILE)
              setHomeShow(next)
              if (homeShow === null && markTileHintDue()) setTileHint(true)
              answered(homeToastOnce(homeToast(next, HOME_FISH_TILE)))
            }}
          />
        </Suspense>
      ) : null}
      {askWhat && !ACTIVITY_MULTI && PICKER_ONE_TAP ? (
        /* Batch SIMPLE-2, Section 2: one tap picks and goes on; Not now skips. */
        <Suspense fallback={null}>
          <PersonaPicker
            value={persona}
            onPick={(p) => {
              setPersona(p)
              setAskWhat(false)
            }}
            onLater={() => setAskWhat(false)}
          />
        </Suspense>
      ) : null}

      <Suspense fallback={null}>
      <Menu
        open={menuOpen}
        venue={centre}
        placeShort={venueShort}
        timeZone={shownZone}
        units={settings.units}
        drone={briefDrone}
        inland={!groups.water && groups.land}
        rows={menuRows}
        photoTools={showsPhotoTools(activities)}
        droneTools={showsDrone(activities, briefDrone !== null)}
        order={menuCardOrder}
        now={menuNow}
        onPick={onMenuTarget}
        onClose={() => setMenuOpen(false)}
      />
      </Suspense>

    </div>
    </NumeralsProvider>
  )
}

export default App
