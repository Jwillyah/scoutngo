import { CLOUD_SOURCE_WORD, cloudSource, gmgsiFrame } from '../core/gmgsi.ts'
import { useGmgsiTimes } from '../lib/gmgsiLayer.ts'
import { buildingsBox, type Box as BuildingsBox } from '../core/buildingsBox.ts'
import { lazyPage } from '../lib/lazyPage.ts'
import { skyWordNowFor } from '../lib/skyWordNow.ts'
import { sunHiddenAt } from '../lib/useSkyCalls.ts'
import { ScreenBoundary, ScreenFailCard } from './ScreenBoundary.tsx'
import { markScreenOpen, recordError } from '../lib/errorLog.ts'
import { NetDebug } from './NetDebug.tsx'
import { WindHours } from './WindTimeBar.tsx'
import { LayerChips, LayerTimeline, type TimelineLayer, type TimelinePick } from './LayerTimeline.tsx'
import { barSpan, onBar, rainSpan, type WindHour, type WindStrip } from '../core/layerTimeline.ts'
import { cloudLines, tideLines } from '../core/markerReadout.ts'
import { tideStateAt } from '../core/tide.ts'
import { hoursOnBar, useBriefHours, useTideWeek } from '../lib/useLayerHours.ts'
/* SIMPLE-8c, 1-4: the Weather map, map first. */
import { HoldTip, WeatherChips, WeatherMapCard } from './WeatherMapV3.tsx'
import { holdTipSeen, markHoldTipSeen } from '../lib/holdTip.ts'
import { clampTo, cloudBubble, dayHour, forecastRainBubbleOr, lessSure, liveRainBubble, MAX_AHEAD_MS, NOW_SLACK_MS, openingRange, rangeSpan, sourceTag, weekSnap, type MapLayer, type MapRange } from '../core/weatherMapV3.ts'
import { useRainGridState } from '../lib/useRainGrid.ts'
import { rainGridSpan } from '../core/rainGridSpan.ts'
import { useFogRain } from '../lib/useFogRain.ts'
import { hourlyAt } from '../lib/tideSheetData.ts'
import { coastFacing } from '../lib/coast.ts'
import { oceanFacing } from '../lib/waterNear.ts'
import type { WindModelChip } from '../lib/useWindViewport.ts'
import { compass } from '../lib/tideWords.ts'
import { ExposurePage } from './ExposurePage.tsx'
import { CalendarPage } from './CalendarPage.tsx'
import { ScanOffer } from './ScanOffer.tsx'
import { nextSunrise } from '../core/sunrise.ts'
import { nextTideTurn } from '../lib/lowTide.ts'
import { getSunPosition } from '../core/sun.ts'
import { onLiveTime } from '../lib/liveTime.ts'
import { ComparePhoto } from './ComparePhoto.tsx'
import type { BuildCheck } from '../lib/build.ts'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { LatLon } from '../core/geo.ts'
import { planFramePoints } from '../core/planFrame.ts'
import { aboutHere, awayDistance, awayLabel, viewCentre } from '../core/awayWords.ts'
import type { CalCat } from '../core/calendarV2.ts'
import { loadAirspaceOverlay, type AirspaceOverlay } from '../lib/airspaceOverlay.ts'
import { measureWords } from '../lib/measureWords.ts'
import { shootDayIcs } from '../core/shootIcs.ts'
import { calendarLink } from '../lib/planShare.ts'
import { cancelUrlWrite, pushUrl, replaceUrl, replaceUrlNow } from '../lib/urlWrite.ts'
import type { Spot } from '../lib/spots.ts'
import { saveText } from '../lib/saveText.ts'
import { isEventDay, venueToday } from '../core/eventDay.ts'
import { TFR_URL } from '../core/airspaceLookup.ts'
import { TfrToday } from './TfrToday.tsx'
import type {
  Platform,
  PlatformFilter as PlatformFilterValue,
} from '../core/platformFilter.ts'
import type { ShotType } from '../core/shotType.ts'
import { formatClock } from '../core/timezone.ts'
import { AT_NOW_MS, lightCell, stripWhen, tideCell } from '../core/statStrip.ts'
import { skyCondition } from '../core/skyWord.ts'
import { skyNowFromLayers } from '../lib/skyNowHere.ts'
import { useStationObs } from '../lib/useStationObs.ts'
import { windAt as windNowAt } from '../lib/windNow.ts'
import { briefWindUrl, fetchBriefWind, type Hourly } from '../lib/tideSheetData.ts'
import { KEEP_MS, weatherFetchedAt } from '../lib/weatherStore.ts'
import { windToBeach } from '../core/coastFacing.ts'
import type { SkyState } from '../lib/useSkyFrames.ts'
import type { Wind } from '../core/upwind.ts'
import type { LevelWind } from '../core/windProfile.ts'
import type { VenueCloud } from '../lib/forecast.ts'
import { forecastAge, type Provenance } from '../lib/savedForecast.ts'
import type { TideExtreme, TideState } from '../core/tide.ts'
import type { SunArc, SunPosition } from '../core/sun.ts'
import type { PlanCoverage, PlannedPosition } from '../lib/plan.ts'
import type { GenerationState } from '../lib/generation.ts'
import type { DesiredShot } from '../lib/shotList.ts'
import type { FieldPack } from '../lib/fieldPack.ts'
import { tideNoneWords, tideWaited, type TideInfo } from '../lib/useTide.ts'
import type { VenueWindow } from '../lib/venue.ts'
import { effectiveSensor, type KitProfile as KitProfileType } from '../core/kit.ts'
import type { OpticSelection } from '../core/optics.ts'
import { placingHint, showsPlatformTabs } from '../core/platformFilter.ts'
import { LIGHT_OVER_DEG, nextLight, nightLine } from '../core/afterDark.ts'
import { locateOnce, locateWords } from '../lib/locateOnce.ts'
import type { SetupTarget } from '../lib/mode.ts'
import { GROUND_WIND_METERS, type WindHeight } from '../core/windHeight.ts'
import { satelliteDrawn, type SkyLayerKind } from '../core/skyLayer.ts'
import { goesBandFor, zoomAdvice } from '../core/goes.ts'
import { boundaryNote } from '../core/skyTime.ts'
import { phaseAt } from '../core/nightWindow.ts'
import type { MarkKind, SiteMark } from '../core/siteMark.ts'
import { HazardPanel } from './HazardPanel.tsx'
import { BottomSheet } from './BottomSheet.tsx'
import { raisedTo, type SheetDetent } from '../core/sheetDetent.ts'
import type { HorizonInput } from '../core/skyWindow.ts'
import { AirspacePanel } from './AirspacePanel.tsx'
import type { ConeMode } from '../lib/coneMode.ts'
import { FieldPackControl, type PackBuildState } from './FieldPackControl.tsx'
import { OfflineAreas } from './OfflineAreas.tsx'
import { VenuePackCard } from './VenuePackCard.tsx'
import { offlineLine, onPacksChanged, packFor } from '../lib/venuePack.ts'
import { GUIDE_EVENT } from '../lib/useBestView.ts'
import { RADAR_EVENT, useRadarFrames } from '../lib/radarLayer.ts'
import { radarValid, upstreamWarnings, useNowcast } from '../lib/stormData.ts'
import { cellCalls } from '../core/stormCells.ts'
import { stormOnMap } from '../core/lightning.ts'
import { FeaturesSheet, type WeatherLayer } from './FeaturesSheet.tsx'
import { FEAT_PATH, featIcon } from './featIcons.tsx'
import { RadarLegend, WeatherLayerCard } from './WeatherLayerCard.tsx'
import { OPEN_RADAR_EVENT, OPEN_SKY_EVENT, OPEN_WEATHER_EVENT } from '../lib/pageEvents.ts'
import { useSpecialNow } from '../lib/useSpecialNow.ts'
import { specialNowLine } from '../core/specialLight.ts'
import type { VenueCacheState } from '../lib/useVenueCache.ts'
import type { Box } from '../lib/tileRange.ts'
import type { ReadFile } from '../lib/scoutFile.ts'
import { useOnline } from '../lib/useOnline.ts'
import { showsPhotoTools, useActivities } from '../lib/activities.ts'
import { SurfPageV2 } from './SurfPageV2.tsx'
import { TidePageV2 } from './TidePageV2.tsx'
import { WindPageV2 } from './WindPageV2.tsx'
import { pinExtrasShown } from '../core/mapLines.ts'
import { WindCharts } from './WindCharts.tsx'
import { WIND_TABS } from '../core/windCharts.ts'
import { isNewestScan, newestIndex, shownRadarAt, type RadarFrame } from '../core/radarFrames.ts'
import { backToNowPinned, LAST_LAYER_KEY, openingAt, RAIN_ESTIMATE_KEY, parseWeatherMapRoute, regionalZoom, weatherChipText, weatherMapSearch, type WeatherMapLayer, type WeatherMapRoute } from '../core/weatherMapRoute.ts'
import { DRONE_FLY_LABS_ONLY, PLAN_CHIP_DOORS, PLAN_MAP_TRIM, PLAN_SHOOT_V2, WEATHER_MAP_V3, WIND_BAR_FIVE_DAY, WIND_ONE_PAGE, WIND_PAGE_OLD_FIRST, WIND_TAB_DATA_PAGE } from '../config/flags.ts'
import { BuoysPageV2 } from './BuoysPageV2.tsx'
import { groundOf } from '../core/homeDay.ts'
import { detailSwitch, type DetailId } from '../lib/detailTabs.ts'

const PHOTO_LAYERS: readonly string[] = ['shadows', 'cones', 'lightmap']
import { MapRail } from './MapRail.tsx'
import { SkyPanel } from './SkyPanel.tsx'
import { HOME, TIME_MATTERS, type CardKind, type SheetCard } from '../lib/sheetCard.ts'
import { formatWind, type Units } from '../lib/units.ts'
import { Card, CardMore } from './Card.tsx'
import { SkyLegend } from './SkyLegend.tsx'
import { WindCard } from './WindCard.tsx'
import { ChipRow, type Chip } from './ChipRow.tsx'
import { TopBar } from './TopBar.tsx'
import { startHeading } from '../lib/heading.ts'
import { Toast } from './Toast.tsx'
import { PageShell } from './PageShell.tsx'
import { logTouch } from '../lib/touchDebug.ts'
import { MoonriseCard } from './MoonriseCard.tsx'
import { readCeilingFeet } from '../lib/venue.ts'
import { MAX_ALTITUDE_FEET } from '../core/air.ts'
import { facilityCellAt } from '../lib/uasfm.ts'
import { AboutSheet, type HowSection } from './AboutSheet.tsx'
import { WeatherPanel } from './WeatherPanel.tsx'
import { SunReadout } from './SunReadout.tsx'
import { CamList } from './CamList.tsx'
import { SunCurve } from './SunCurve.tsx'
import { Page } from './Page.tsx'
import { BUILDINGS_MIN_ZOOM } from '../lib/mapConstants.ts'
import type { MapHandle } from './MapView.tsx'
import { mapBack, type MapFrom } from '../lib/mapBack.ts'
import { mapDoor } from '../core/mapDoor.ts'
import { buildingsToGeoJson, fetchBuildings, type Building } from '../lib/buildings.ts'
import { shadowMap } from '../core/shadowMap.ts'
import { shadowCollection, shadowPaintFor } from '../lib/shadowLayer.ts'
import { lightNow } from '../core/lightNow.ts'
import { PlatformFilter } from './PlatformFilter.tsx'
import { PlanStatus } from './PlanStatus.tsx'
import { PositionCard } from './PositionCard.tsx'
import { ShotList } from './ShotList.tsx'
import { SunSearchPanel } from './SunSearchPanel.tsx'
import { TimeBar } from './TimeBar.tsx'
import { goldenChip } from '../lib/goldenChip.ts'
import { useTideSheet } from '../lib/useTideSheet.ts'
import { useWaterline } from '../lib/waterline/useWaterline.ts'
import { waterlineLine } from '../lib/waterline/words.ts'
import { SCAN_EVENT, scanContextAt } from '../lib/lidar/useScan.ts'
import type { ScanContext } from '../lib/lidar/applyScan.ts'
import { usePreflight } from '../lib/preflight/usePreflight.ts'
import { PreflightSheet } from './PreflightSheet.tsx'
import { SkylineSheet, type SkylineState } from './SkylineSheet.tsx'
import { LightMapSheet, type LightMapState } from './LightMapSheet.tsx'
import { lightMapFor, morningShoot, presetWindow, type LightPreset } from '../lib/lightmap/lightMapFor.ts'
import { EYE_M, skylineFor } from '../lib/skyline/skylineFor.ts'
import { localDate } from '../core/moonTimes.ts'
import { zonedTimeToUtc } from '../core/timezone.ts'
import type { FlightPlay } from '../lib/preflight/play.ts'
import type { Look } from '../three/world/inputs.ts'
import { useCinemaData } from '../lib/cinema/useCinemaData.ts'
import type { FlySession } from '../lib/fly/session.ts'
import { hiddenByMarch } from '../core/flight.ts'
import { ndFor } from '../core/ndFilter.ts'
import type { Building as PlanBuilding } from '../lib/buildings.ts'

/* Before the time bar has a time: an instant the forecast says nothing about, so the preview draws nothing from it. */
const NO_TIME = new Date(0)
const NO_BUILDINGS: readonly PlanBuilding[] = []
import { useSurfSetting } from '../lib/surfSetting.ts'
import { LAYER_FAILED } from '../lib/layerFailed.ts'
import type { PlanForNow } from '../lib/planForNow.ts'
import { goldenNext } from '../core/goldenNext.ts'
import { useNow } from '../lib/useNow.ts'
import { getPosition, getTimes } from 'suncalc'
import { hasWebGL2 } from '../lib/webgl.ts'
import { LABS_OFF_NOTE, useLabs3D } from '../lib/labs3d.ts'
import { clearFailed3D, readFailed3D } from '../lib/threeDGuard.ts'
import { BACK_TO_2D, failedWords, flyStart, MEMORY_TITLE, TRY_AGAIN } from '../core/threeDGuard.ts'
import { flyOptedIn, flyPlatformHere } from '../lib/quality3d.ts'
import { standAtPosition, standForLineUp, type StandRequest } from '../lib/standRequest.ts'
import { SkyCard } from './SkyCard.tsx'
import { CAMS, camKind } from '../data/cams.ts'
import { CallSheetCard } from './CallSheetCard.tsx'
import type { ToolContext } from '../core/callSheetTools.ts'
import type { KitSelection } from '../lib/kitSelection.ts'
import { classificationOf } from '../core/lighting.ts'
import { LightNowBlock } from './LightNowBlock.tsx'
import { getMoonArc } from '../core/moonArc.ts'
import type { SkyTab } from '../lib/skyTab.ts'
import { layersLine, modelsSplit } from '../core/skyFire.ts'
import { fetchModelLows, modelLowsAsk, nearestHour } from '../lib/skyFireData.ts'
import { useWeatherBusy, useWeatherEpoch } from '../lib/useWeatherStatus.ts'
import type { Place } from '../lib/placeGroups.ts'
import { PageGroup, type PageGroupValue } from '../lib/pageGroup.ts'
import { TerrainLightPage } from './TerrainLightPage.tsx'
import { stationLabel } from '../core/tideWater.ts'
import { AUDIT_ONLY_ROWS, planAuditRows } from '../lib/planAuditRows.ts'
import { chipSkyNow, chipWindNow, planChipDoor, sunriseChipValue, tideStationLine } from '../lib/planChips.ts'
import { reliefAround, type Relief } from '../lib/terrainRelief.ts'
import { FLAT_M } from '../core/contours.ts'
import { SettingsPage } from './SettingsPage.tsx'
import type { PlansKeep } from './PlansSection.tsx'
import { routedPageAt } from '../lib/settingsNav.ts'
import { PhaseRule } from './PhaseRule.tsx'
import { shadowKeyLine, shadowKeyNotes } from '../lib/shadowKey.ts'
import { useTouchDebug } from '../lib/touchDebug.ts'


/*
 * Room for the time bar at peek, measured at 390 wide: the grab handle 44
 * (a thumb's target, BottomSheet.tsx), the bar 130 (date line and strip with
 * its hour labels), and 13 to spare.
 */
const PLAN_PEEK_PX = 187
/*
 * Batch DRONE, Section 3: with a layer on, the peek is the one timeline bar:
 * the grab 44, the row 44, the flag 18, the arrows 16 (wind only), the strip
 * 40, ticks 6, days 14, the key 15, gaps and padding 14, and 12 to spare.
 */
const LAYER_PEEK_PX = 207
const WIND_PEEK_PX = LAYER_PEEK_PX + 16
/* Batch SIMPLE-3, 5b: the day bar for wind and clouds: the grab 44, the row 44, the value 18, the arrows 16, the bars 52, the hours 20, the tabs 44, gaps and padding 38 (src/styles/timeline.css). */
const DAY_BAR_PEEK_PX = 276
/* Batch SIMPLE-2, Section 5: the radar's legend with the bar's chip row over it (44, its padding and the gap; measured standalone). */
const RADAR_PEEK_PX = PLAN_PEEK_PX + 60

/** What the one sheet is currently showing. Chosen by an explicit control. */
/*
 * THERE IS NO SHEET VIEW ANY MORE.
 *
 * It was 'plan' | 'conditions' | 'airspace' | 'sunsearch': four whole-sheet
 * screens that replaced each other, each with its own "Back to the plan"
 * button. That is a tab bar wearing a sheet, and it meant the plan and the
 * conditions could not be read in the same scroll.
 *
 * They are stacked SECTIONS now. One scroll, no back buttons, nothing to
 * switch between.
 */


interface PlanModeProps {
  mapHandle: React.Ref<MapHandle>
  venue: LatLon | null
  onVenueChange: (at: LatLon) => void
  plan: PlannedPosition[]
  visiblePlan: PlannedPosition[]
  conePlan: PlannedPosition[]
  planCoverage: PlanCoverage | null
  onPositionMove: (id: string, at: LatLon) => void
  sun: SunPosition | null
  sunOverlay: { azimuth: number; shadowBearing: number; arc: SunArc } | null
  showSun: boolean
  onShowSun: (next: boolean) => void
  showArc: boolean
  onShowArc: (next: boolean) => void
  /** The GOES-19 cloud layer over the imagery. */
  showSky: boolean
  onShowSky: (next: boolean) => void
  /** Wind at the venue. Null until it answers, or when it fails. */
  wind: Wind | null
  windLevels: LevelWind[]
  gustMps: number | null
  windAt: Date | null
  windPast: boolean
  /**
   * The height to read the wind at, in feet, or null with nothing in the air.
   *
   * Taken from the air positions in the plan: the highest of them, because
   * that is the one the wind limits first.
   */
  /** Which height the wind is read at, and whether that height is assumed. */
  windHeight: WindHeight
  ratedWindMps: number | null
  ratedWindSource: string
  /**
   * CLOUD OVER THE VENUE for the scrubbed hour, from the same request as the
   * wind. This was `selectedCloud`, and App passed it the literal null, so
   * the CLOUD chip said "no data" everywhere. The sightline cloud for one
   * position is still on that position's card.
   */
  venueCloud: VenueCloud | null
  /** Write the one ScoutNGo file: kit, shelved gear, units, spots. */
  onExport: () => void
  /** Apply a read ScoutNGo file, and say what changed. */
  onImport: (file: ReadFile) => string
  /** SIMPLE-8b 1.5: Settings › Plans (src/components/PlansSection.tsx), passed through. */
  plans?: PlansKeep
  /** SIMPLE-8c, 0: the plan as Saved › This plan would save it (App's currentPlan), for the link in the planner's own calendar file; absent, the file is made without a link. */
  planToSave?: () => Spot | null
  /** The venue saving itself for offline. See src/lib/useVenueCache.ts. */
  venueCache: VenueCacheState
  /** The map's current view, for "take this area offline". */
  getView: () => Box | null
  /** Whether the wind and cloud are live or saved, and when they arrived. */
  forecast: Provenance
  /** Why there is no forecast at all, in words. Null when there is one. */
  forecastReason: string | null
  /** The low water nearest the shoot window. See src/lib/lowTide.ts. */
  lowTide: TideExtreme | null
  /** Which sky source answers for the scrubbed moment, and its frames. */
  sky: SkyState
  selectedId: string | null
  onSelect: (id: string | null) => void
  selected: PlannedPosition | null
  onFlyTo: (id: string) => void
  coneMode: ConeMode
  onConeMode: (next: ConeMode) => void
  lensFilters: string[]
  onLensFilters: (next: string[]) => void
  isolatedId: string | null
  onClearIsolate: () => void
  onIsolate: (id: string | null) => void
  venueWindow: VenueWindow | null
  scrubbedAt: Date | null
  scrub: number
  onScrub: (next: number) => void
  /** The time bar's reset: now on the shoot day, the middle of the window otherwise. */
  onResetTime: () => void
  /** The ↺ held (Batch L): the start of the shoot window. */
  onShootWindow?: () => void
  /** Move the shoot day to `date`, the time to `at` (the Tide sheet's glass mornings). */
  onJumpDay: (date: string, at: Date) => void
  /** Today's window from now, when the saved one is not this one (src/lib/planForNow.ts). */
  planNow: PlanForNow | null
  onPlanForNow: () => void
  tide: TideInfo
  tideNow: TideState | null
  tideExtremes: TideExtreme[]
  generation: GenerationState
  siteNote: string | null
  terrainNote: string | null
  /** What loading a saved plan had to change to make sense of it. */
  positionNote: string | null
  onGenerate: () => void
  /** The one fix a "nothing qualified" offers (walk farther, ground only), then Suggest again. */
  onEmptyFix?: (fix: 'walk-farther' | 'ground-only') => void
  /** Takes the shooter to whatever a blocked generate named. */
  onFixBlock: (field: SetupTarget | null) => void
  /** The shooter's own gear. The lens picker and cone labels read it. */
  kitProfile: KitProfileType
  /** Which of the kit is packed, so the optic picker offers only that. */
  kitSelection: OpticSelection
  /** The marked hazards and notes at this place. */
  marks: readonly SiteMark[]
  /** Marking mode, which stays on until it is turned off. See HazardPanel. */
  marking: boolean
  onMarking: (next: boolean) => void
  markKind: MarkKind
  onMarkKind: (next: MarkKind) => void
  markDrawing: 'point' | 'line'
  onMarkDrawing: (next: 'point' | 'line') => void
  markDraft: readonly LatLon[]
  onMarkAt: (at: LatLon) => void
  onFinishLine: () => void
  onCancelLine: () => void
  selectedMark: SiteMark | null
  onSelectMark: (id: string | null) => void
  onChangeMark: (
    id: string,
    change: Partial<Pick<SiteMark, 'kind' | 'heightMeters' | 'foliage' | 'note'>>,
  ) => void
  onDeleteMark: (id: string) => void
  /*
   * UNITS AND THE DOORS OUT OF ABOUT.
   *
   * The About card is the only place settings live -- the bottom nav is three
   * stages and gets no fourth slot -- so everything that used to be a
   * Settings row arrives here.
   */
  /** The resolved venue name, already keyed to the coordinate. */
  venueNameLine: string
  units: Units
  onUnits: (next: Units) => void
  onHow: (section: HowSection) => void
  onShowHome: () => void
  onEditKit: () => void
  /** The shoot date, yyyy-mm-dd, for the leaf answer on a deciduous mark. */
  shootDate: string
  /** Which brief a generate would send: the typed one, or the chips. */
  /** Which measure the sky layer paints. */
  skyLayer: SkyLayerKind
  onSkyLayer: (next: SkyLayerKind) => void
  /** Arms the map so the next tap drops a position. The primary action here. */
  placing: boolean
  onPlacing: (next: boolean) => void
  onAddAt: (at: LatLon) => void
  onDeletePosition: (id: string) => void
  onDuplicatePosition: (id: string) => void
  onMovePosition: (id: string, delta: number) => void
  onSetOptic: (id: string, lensId: string, focalLength: number) => void
  /** How high an air position flies, in feet above ground. Clamped in core. */
  onSetAltitude: (id: string, feet: number) => void
  /** Framed, top-down or 360. Decides what geometry the position has at all. */
  onSetShotType: (id: string, shotType: ShotType) => void
  /** Which way a top-down's rectangle is turned. Never a camera bearing. */
  onSetYaw: (id: string, degrees: number) => void
  /** The forward step, offered as a SECONDARY action beside Generate. */
  onGoToField: () => void
  goToFieldBlocked: string | null
  summary: string
  /*
   * The peek's one line, or null when there is nothing to report that the
   * venue bar does not already say. See App.tsx.
   */
  peekStatus: { label: string; line: string } | null
  fitTargets: LatLon[]
  pack: FieldPack | null
  packIsCurrent: boolean
  packState: PackBuildState
  onPreparePack: () => void
  desiredShots: DesiredShot[]
  /** The shot list as typed, one shot per line; it lives on the Call sheet. */
  shotListText: string
  onShotListText: (next: string) => void
  /** Settings: the detail switch and the build stamp. */
  showNumbers: boolean
  onShowNumbers: (on: boolean) => void
  newBuild: BuildCheck
  footer: React.ReactNode
  /* The shell's pieces, owned by App. */
  onMenu: () => void
  menuOpen: boolean
  /** The menu asked for a card: Sky or About. The tick makes a repeat ask open it again. */
  /** Batch H: opens the Viewfinder (App's), from the Preflight card. */
  onViewfinder?: () => void
  cardRequest: { kind: 'sky' | 'settings' | 'about' | 'callsheet' | 'exposure' | 'tides' | 'surf' | 'buoys' | 'wind' | 'terrain' | 'preflight' | 'calendar' | 'fly' | 'moonrise' | 'weathermap' | 'windpage'; skyTab?: SkyTab; calFilters?: CalCat[]; layer?: WeatherMapLayer; tick: number }
  /** Batch Polish, Section 1: the home is over the map. */
  covered?: boolean
  /** Called once the map is on screen (nothing over it); the venue's offline save waits for it. */
  onMapShown?: () => void
  /** The backup nudge (src/lib/backup.ts): "Back up? Last backup: never" in the status line, with Back up and Not now. */
  backupReminder?: { line: string; onBackup: () => void; onDismiss: () => void } | null
  /** Coast or inland, and which of Water and Land are offered (src/lib/placeGroups.ts). */
  place?: Place
  groups?: { water: boolean; land: boolean; surf: boolean }
  /** What is in the bag, for the call sheet's kit tool. */
  bag: KitSelection
  /** The search pill was tapped: go and search. */
  onSearch: () => void
  /** Batch MAP2, Section 3: the + in the top bar opens Shoot setup. */
  onShootSetup?: () => void
  /** Batch Flow, Section 2: Shoot is picked (or nothing yet): the + is there as "Plan a shoot". */
  planShoot?: boolean
  /**
   * Batch SIMPLE-2, Section 0: a tap asked for the planner and its setup was
   * done (src/lib/planner.ts plannerOnMap). Only then is the sheet's home card
   * the shoot card (Suggest, the positions); otherwise it is the map's own.
   */
  planner?: boolean
  /**
   * PLAN A SHOOT v2 (plan2-12): the plan's moment, for the plan map's first
   * chip ("Wed 23 · 4:22p", src/core/shotMoments.ts momentChips) in place of
   * the next sunrise after now. Null: no moment for this spot and day.
   */
  momentChip?: { value: string; spoken: string } | null
  /** Batch Flow, Section 2: the map's own back, to the home. */
  onHome?: () => void
  /** A detail page's back: the map, or the home when the home opened it (App decides; Batch QA, Section 1). */
  onPageBack?: () => void
  /** The Now screen, from Sky's Tonight page. */
  onOpenNow: () => void
  /** The dock's Back to now: the current time at the venue, today if the shoot day is not today. */
  onBackToNow: () => void
  /** Batch FIX 2.2: whether App's "Near you" card is the one banner over the map (src/lib/nearMe.ts mapBanner): the status line's soft lines wait while it is. */
  nearUp?: boolean
  /** What the map has up for that decision: a layer's bar, a status line that must show, one that can wait. */
  onBannerRoom?: (room: { layerUp: boolean; hardStatus: boolean; softStatus: boolean; centre: LatLon | null }) => void
  /** Ground, air or both. Decides what shows here AND what a generate asks for. */
  platformFilter: PlatformFilterValue
  showLabels: boolean
  onShowLabels: (next: boolean) => void
  showTerrain: boolean
  onShowTerrain: (next: boolean) => void
  showBuildings: boolean
  onShowBuildings: (next: boolean) => void
  onPlatformFilter: (next: PlatformFilterValue) => void
  platformCounts: Record<Platform, number>
  /** How many positions the platform choice is hiding. */
  hiddenByPlatform: number
  /** False with no drone in the kit, which makes Air a dead end rather than a choice. */
  airAvailable: boolean
  /**
   * Where the pilot is standing, and the arming for placing it.
   *
   * It is one position for the whole plan: the pilot stands somewhere and the
   * aircraft moves between hover points. Null until placed.
   */
  pilotAt: LatLon | null
  onPilotMove: (at: LatLon) => void
  placingPilot: boolean
  /** What the reverse sun search points at, and the mode that picks it. */
  aimAt: LatLon | null
  placingAim: boolean
  onPlacingAim: (next: boolean) => void
  onAimAt: (at: LatLon) => void
  /**
   * The planned air altitude in feet, or null with nothing in the air.
   *
   * Only ever a PLANNED altitude: see plannedAltitudeFeet in App.tsx for why
   * the assumed drone default is deliberately not passed here.
   */
  airAltitudeFeet: number | null
  /** "I have LAANC here", for this venue. See laancHere in src/lib/venue.ts. */
  laanc: boolean
  onLaanc: (on: boolean) => void
  /** "My approved ceiling" as typed for this venue, '' for the grid's. See approvedCeilingHere. */
  approvedCeiling: string
  onApprovedCeiling: (typed: string) => void
  onPlacingPilot: (next: boolean) => void
  /**
   * Whether the next tap will add an AIR position.
   *
   * True when the filter is on Air and a drone is in the kit. The button says
   * so, because adding a ground position while the filter hides ground would
   * drop something on the map and hide it in the same gesture.
   */
  addsAir: boolean
  /**
   * Batch SIMPLE-5 G1: why a tap on the map will not place a position (an
   * empty kit has no glass to put on it), said where the tap hint goes. Null
   * when a position can be placed.
   */
  placeBlocked?: string | null
}

/**
 * PLAN: the map is the whole screen.
 *
 * ONE reveal mechanism. The sheet is the only thing that opens, it has two
 * stops, and its payload is chosen by an explicit control rather than by a tab.
 * Conditions detail comes up in the same sheet instead of being a place you
 * navigate to, because sun and tide belong to the map and the scrubber.
 *
 * ONE THING PER REGION, which is what this screen did not have.
 *
 *   TOP    one row of reveals: Conditions, Cones, and the overflow.
 *   RIGHT  three map controls a gesture cannot replace.
 *   BOTTOM the sheet, carrying the one loud action and its two quiet ones.
 *   DOCK   time, then the rail. Nothing else.
 *
 * What came off: a venue search bar that duplicated SETUP, a sun readout that
 * duplicated the scrubber, two zoom buttons that duplicated pinch, and a
 * permanent lens chip row that is now one control. See the comments at each
 * site.
 */
/*
 * Batch Polish, Section 1, step 3: the map (MapLibre) and the 3D view
 * (three.js) are their own downloads, asked for when they first mount.
 */
const MapView = lazyPage(() => import('./MapView.tsx').then((m) => ({ default: m.MapView })))
const Clay3D = lazyPage(() => import('./Clay3D.tsx').then((m) => ({ default: m.Clay3D })), { preload: false })

/* The card requests that open a full page (or the calendar) over the map. */
/* Batch SIMPLE-2, Section 5: Wind is the map (its layer, at now, the marker on the spot), not a page, unless the old page is flagged first. */
const PAGE_REQUESTS: ReadonlySet<string> = new Set(['exposure', 'tides', 'surf', 'buoys', ...(WIND_PAGE_OLD_FIRST ? ['wind'] : []), 'terrain', 'settings', 'about', 'calendar', 'windpage'])

/* Set once the moon's one-time hint has been shown. */
const MOON_HINT_KEY = 'scoutngo.moonHint.v1'
/** Batch SIMPLE-4, Section 2.4: the map's positions while a weather layer is on (one array, so the map's effects see no change on every render). */
const NO_POSITIONS: PlannedPosition[] = []

export function PlanMode({
  mapHandle,
  venue,
  onVenueChange,
  plan,
  visiblePlan,
  conePlan,
  planCoverage,
  onPositionMove,
  sun,
  sunOverlay,
  showSun,
  onShowSun,
  showArc,
  onShowArc,
  showSky,
  onShowSky,
  wind,
  windLevels,
  gustMps,
  windAt,
  windPast,
  windHeight,
  ratedWindMps,
  ratedWindSource,
  venueCloud,
  venueCache,
  getView,
  onExport,
  onImport,
  plans,
  planToSave,
  forecast,
  forecastReason,
  lowTide,
  sky,
  selectedId,
  onSelect,
  selected,
  onFlyTo,
  coneMode,
  onConeMode,
  isolatedId,
  onIsolate,
  venueWindow,
  scrubbedAt,
  scrub,
  onScrub,
  onJumpDay,
  planNow,
  onPlanForNow,
  tide,
  tideNow,
  tideExtremes,
  generation,
  siteNote,
  terrainNote,
  positionNote,
  onGenerate,
  onEmptyFix,
  onFixBlock,
  kitProfile,
  kitSelection,
  marks,
  marking,
  onMarking,
  markKind,
  onMarkKind,
  markDrawing,
  onMarkDrawing,
  markDraft,
  onMarkAt,
  onFinishLine,
  onCancelLine,
  selectedMark,
  onSelectMark,
  onChangeMark,
  onDeleteMark,
  venueNameLine,
  units,
  onUnits,
  onHow,
  onShowHome,
  onEditKit,
  shootDate,
  skyLayer,
  onSkyLayer,
  placing,
  onPlacing,
  onAddAt,
  onDeletePosition,
  onDuplicatePosition,
  onMovePosition,
  onSetOptic,
  onSetAltitude,
  onSetShotType,
  onSetYaw,
  peekStatus,
  pack,
  packIsCurrent,
  packState,
  onPreparePack,
  desiredShots,
  shotListText,
  onShotListText,
  showNumbers,
  onShowNumbers,
  newBuild,
  footer,
  onMenu,
  menuOpen,
  cardRequest,
  covered = false,
  onMapShown,
  onViewfinder,
  place = 'unknown',
  backupReminder = null,
  groups = { water: true, land: false, surf: true },
  bag,
  onSearch,
  onShootSetup,
  planShoot,
  planner = false,
  momentChip = null,
  onHome,
  onPageBack,
  onOpenNow,
  onBackToNow,
  nearUp = false,
  onBannerRoom,
  onShootWindow,
  platformFilter,
  showLabels,
  onShowLabels,
  showTerrain,
  onShowTerrain,
  showBuildings,
  onShowBuildings,
  onPlatformFilter,
  platformCounts,
  hiddenByPlatform,
  airAvailable,
  pilotAt,
  onPilotMove,
  placingPilot,
  aimAt,
  placingAim,
  onPlacingAim,
  onAimAt,
  airAltitudeFeet,
  laanc,
  onLaanc,
  approvedCeiling,
  onApprovedCeiling,
  onPlacingPilot,
  addsAir,
  placeBlocked = null,
}: PlanModeProps) {
  /* SIMPLE-8d-1c, 2: on only in the audits' browsers (src/lib/planAuditRows.ts). */
  const [auditRowsOn] = useState(planAuditRows)
  const [debugTouch] = useTouchDebug()
  const [sheet, setSheet] = useState<SheetDetent>('peek')

  /*
   * A MAP PANEL AND AN OPEN SHEET CANNOT BOTH EXIST.
   *
   * DERIVED, not remembered. src/core/mapPanel.ts made the two map panels
   * mutually exclusive by giving them one value; the sheet is a different kind
   * of thing with its own detents, so it cannot join that type. The same
   * guarantee is had by making the combination unrepresentable in what is
   * RENDERED: while a panel is open the sheet is at peek, whatever its own
   * state says.
   *
   * It matters more than tidiness. Measured with both open, the hazard panel
   * was squeezed to 26 pixels tall: the sheet took its room and it had nowhere
   * to go. A panel that exists and cannot be used is the thing this audit
   * exists to catch.
   */
  /*
   * THE LAYERS LIST COUNTS AS A PANEL HERE.
   *
   * Leaving it out let the sheet stay fully open underneath it, and the panel
   * audit caught exactly that: "layers and conditions are both on screen at
   * once". Same bug as the one this mechanism was built for, one panel later,
   * which is the argument for adding a new surface to the audit in the pass
   * that adds it rather than the pass that breaks it.
   */
  /*
   * NOTHING FORCES THE SHEET DOWN ANY MORE.
   *
   * There used to be a `panelOpen` that demoted an open sheet to peek whenever
   * a floating panel appeared, because two surfaces could otherwise cover each
   * other. There is one surface now: the panels are sections inside it, so
   * there is nothing to yield to and the detent the shooter set is the detent
   * they keep.
   */
  /* The map reports a paused terrain; the old layer tiles said it, and nothing reads it since Batch Beach, Section 5. */
  const [, setTerrainPaused] = useState(false)
  const [buildingsNote, setBuildingsNote] = useState<string | null>(null)
  /* A Retry on the Buildings tile asks again; so does a 3D scan arriving or going (the heights changed). */
  const [buildingsAttempt, setBuildingsAttempt] = useState(0)
  useEffect(() => {
    const on = () => setBuildingsAttempt((n) => n + 1)
    window.addEventListener(SCAN_EVENT, on)
    return () => window.removeEventListener(SCAN_EVENT, on)
  }, [])
  const [sheetHeight, setSheetHeight] = useState(108)
  const [, setPitch] = useState(0)
  /*
   * THE 3D VIEW. The rail's 3D button swaps the 2D map for the clay model of
   * the same place at the same time; Stand here puts the eye at a position.
   */
  const [threeD, setThreeD] = useState(false)
  const [stand, setStand] = useState<StandRequest | null>(null)
  const [threeDNote, setThreeDNote] = useState<string | null>(null)
  /* Batch 3D, Section 0.1: 3D and Fly behind Settings › Labs (off by default on an iPhone again since Batch SIMPLE-4, Section 0); every way in asks here first. */
  const [labs3D] = useLabs3D()
  /*
   * Batch SIMPLE-4, Section 0: 3D or Fly failed for memory on this phone (a
   * lost context, a refused one, over the budget, or the app reloaded while
   * it was open; src/core/threeDGuard.ts). Every way in says so instead of
   * opening, and only Try again, a tap, clears it and goes on.
   */
  /* SIMPLE-8, 1.6: `title` and no Try again when Test flight was not started on an iPhone (nothing failed, nothing to clear). */
  const [memoryCard, setMemoryCard] = useState<{ message: string; retry: (() => void) | null; title?: string; noRetry?: boolean } | null>(null)
  const no3D = (retry?: () => void): boolean => {
    if (!labs3D) {
      setThreeDNote(LABS_OFF_NOTE)
      return true
    }
    const failed = readFailed3D()
    if (failed !== null) {
      setMemoryCard({ message: `${failedWords(failed)} Nothing opens 3D or Fly again by itself.`, retry: retry ?? null })
      return true
    }
    if (!hasWebGL2()) {
      setThreeDNote('3D needs WebGL 2, which this browser does not have. The 2D map works as before.')
      return true
    }
    return false
  }
  const toggleThreeD = useCallback(() => {
    /* Closing is always allowed; opening asks. */
    if (!threeD && no3D(() => toggleThreeD())) return
    setThreeDNote(null)
    setThreeD((on) => {
      if (on) setStand(null)
      return !on
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threeD, labs3D])
  const threeDPins = useMemo(() => plan.map((p) => ({ number: p.position.number, at: p.position.at })), [plan])

  const nightPhase = useMemo(
    () =>
      scrubbedAt === null || venue === null ? null : phaseAt(scrubbedAt, venue.lat, venue.lon),
    [scrubbedAt, venue],
  )

  /*
   * The dock height is READ AT RUNTIME rather than assembled from per-bar tokens: the
   * scrubber's real height is set by its own content, and a token that said 62px
   * while it rendered at 93px silently put it on top of the chips.
   */
  const dock = useRef<HTMLDivElement>(null)
  const [dockHeight, setDockHeight] = useState(0)
  /*
   * THE MAP'S WIDTH IN CSS PIXELS, reported by the map on every move.
   *
   * zoomAdvice needs the real width to say whether the satellite layer has
   * any detail left at this zoom: the answer is about how many ground metres
   * one GOES pixel covers across the screen, and an assumed 390 is wrong on
   * every device that is not this one.
   */
  const [mapWidth, setMapWidth] = useState(390)
  const measureDock = (node: HTMLDivElement | null) => {
    dock.current = node
    if (node !== null) setDockHeight(node.offsetHeight)
  }

  /*
   * THE CHROME OVER THE TOP OF THE MAP, measured the same way as the dock.
   *
   * The venue bar and the chip row float above the map, and the sheet at FULL
   * would otherwise grow up behind them. Measured from the chip row's own
   * bottom edge rather than summed from CSS, because the chip values wrap to
   * two lines at some venue names and the row is then taller than any
   * constant written here would say.
   */
  const [topChrome, setTopChrome] = useState(0)
  /*
   * THE SHEET'S TOP IS READ ONCE, as it always was: re-reading it as the strip
   * hides under a rising sheet moved the sheet under a finger mid-drag (Batch
   * Polish 2, Section 1, part 2: the surface audit's drag on the chart). The
   * weather chip alone follows the strip's bottom as it changes (a status
   * line that arrives later), through --chips-bottom set on the plan's own
   * box, with no render.
   */
  const chipsWatch = useRef<ResizeObserver | null>(null)
  const measureChips = useCallback((node: HTMLDivElement | null) => {
    chipsWatch.current?.disconnect()
    chipsWatch.current = null
    if (node === null) return
    setTopChrome(Math.round(node.getBoundingClientRect().bottom))
    const box = node.closest('.mode-plan') as HTMLElement | null
    const follow = () => box?.style.setProperty('--chips-bottom', `${Math.round(node.getBoundingClientRect().bottom)}px`)
    follow()
    if (typeof ResizeObserver !== 'undefined') {
      chipsWatch.current = new ResizeObserver(follow)
      chipsWatch.current.observe(node)
    }
  }, [])

  /*
   * The control row's own height, watched rather than read once: it changes
   * when the row collapses and when a count gains a digit.
   */
  const [hudHeight] = useState(0)

  /*
   * RAISE, NEVER LOWER.
   *
   * The only programmatic detent change in the app. A card or a section at
   * PEEK is content nobody can read, so opening one lifts a peeking sheet to
   * HALF — and does nothing at all if the shooter has already put it at HALF
   * or FULL. Nothing anywhere lowers the sheet, which is the rule that makes
   * the detent theirs rather than the app's.
   */
  const raiseToHalf = useCallback(() => {
    setSheet((current) => raisedTo(current, 'half'))
  }, [])

  /*
   * SELECTING RAISES, DESELECTING DOES NOT LOWER.
   *
   * The whole detent rule for selection, in one place. A card at PEEK is 88px
   * of a card, so a tap lifts a peeking sheet to HALF; a sheet the shooter has
   * already put at HALF or FULL is left exactly where it is; and clearing the
   * selection changes only what the sheet shows. Nothing here can lower it,
   * because raisedTo cannot, for any pair of detents.
   *
   * SELECTION AND DETENT ARE SEPARATE STATE. Neither reads the other, so a
   * re-render changes neither: the card appears because `selected` is not
   * null, and the sheet is as tall as `sheet` says, and those two facts never
   * consult each other.
   */
  const onSelectAndRaise = useCallback(
    (id: string | null) => {
      onSelect(id)
      if (id !== null) raiseToHalf()
    },
    [onSelect, raiseToHalf],
  )

  /*
   * A NEW SELECTION FROM ANYWHERE RAISES, placing included. Adding a position
   * selects it, and that path went around onSelectAndRaise: the card was
   * selected behind the peek. While still placing, the map stays clear; the
   * card comes up when placing stops.
   */
  const selectedKey = selected?.position.id ?? null
  useEffect(() => {
    if (selectedKey === null || placing) return
    const timer = setTimeout(raiseToHalf, 0)
    return () => clearTimeout(timer)
  }, [selectedKey, placing, raiseToHalf])

  /*
   * TWO WAYS TO SELECT, ONE RULE.
   *
   * A position is selected by tapping it on the map, which arrives as
   * onSelect, OR by tapping its row in the list, which arrives as onFlyTo and
   * selects on the way to flying there. The surface audit caught the second
   * one going around the rule: a tap at PEEK left the sheet at PEEK, so the
   * card was selected behind an 88px sheet and the shooter saw nothing happen.
   *
   * Both go through raiseToHalf now. The lesson is the usual one: a rule
   * enforced at one of two entry points is a rule enforced at neither.
   */
  const onPickAndRaise = useCallback(
    (id: string) => {
      onFlyTo(id)
      raiseToHalf()
    },
    [onFlyTo, raiseToHalf],
  )

  /*
   * TAPPING THE SHOOT LINE RAISES, like tapping a position will in the next
   * commit. Same rule, same helper: peek goes to half, anything else is left
   * exactly where the shooter put it.
   */
  const onPeekTap = raiseToHalf

  const handle = mapHandle as React.RefObject<MapHandle | null>

  /*
   * THE SKYLINE, REPORTED BY MapView WHEN ITS TILES SETTLE.
   *
   * This used to poll MapHandle.horizonAt on a timer and stop when two reads
   * agreed, which settled on whatever was loaded at that instant rather than
   * on the finished DEM. MapView watches the map's own `idle` event now, which
   * is the one signal that actually means "the elevation data is here".
   */
  const [horizonProfile, setHorizonProfile] = useState<HorizonInput>({ kind: 'flat' })


  /*
   * Now, fixed at mount. A listing that recomputed `new Date()` every render
   * would re-derive ninety days of events on every keystroke elsewhere in the
   * sheet, and the first row would occasionally shuffle under the finger.
   */
  const [skyNow] = useState(() => new Date())


  /*
   * The band on screen and the zoom to judge it at. The band follows the sun
   * (src/core/goes.ts); the zoom and the width come from the map itself,
   * because the threshold depends on how wide the screen actually is.
   */
  const [mapZoom, setMapZoom] = useState(16.5)
  const [moonHint, setMoonHint] = useState(false)
  /* For the detail pages: the drone with its wind by height and the ceiling here. */
  const surfDrone = useMemo(() => {
    const d = kitProfile.drones.find((x) => bag.droneIds.includes(x.id))
    if (d === undefined || venue === null) return null
    return { levels: windLevels, ratedMps: d.maxWindMps, ceilingFt: facilityCellAt(venue.lat, venue.lon)?.ceilingFeet ?? null, name: d.name.replace(/^DJI /, '') }
  }, [kitProfile, bag, venue, windLevels])
  /* A page over everything: Exposure, Tides or Surf. ?page=tides opens one, for the overflow audit. */
  const [page, setPage] = useState<'exposure' | 'tides' | 'surf' | 'buoys' | 'wind' | 'terrain' | 'settings' | 'about' | null>(() => {
    const p = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('page')
    return p === 'exposure' || p === 'tides' || p === 'surf' || p === 'wind' || p === 'terrain' || p === 'settings' || p === 'about' ? p : null
  })
  /*
   * SETTINGS AND ABOUT HAVE ROUTES OF THEIR OWN (Batch E, 1 Nov): /settings
   * and /about, so the phone's back gesture closes them like any page and a
   * link opens them. Opening pushes the route; Back (the gesture or the
   * arrow) pops it and closes the page.
   */
  useEffect(() => {
    if (page !== 'settings' && page !== 'about') return
    const route = `/${page}`
    if (window.location.pathname !== route) pushUrl(route + window.location.search + window.location.hash, { page })
    /*
     * Batch SIMPLE-5, addendum 6, G2: the address says which page is up (About's
     * Back from Settings is Settings again), and leaving both is where they were
     * opened from: the home when the menu opened them over it (App's onPageBack).
     */
    const onPop = () => {
      if (window.location.pathname === route) return
      const at = routedPageAt(window.location.pathname)
      setPage(at)
      if (at === null) pageBack.current?.()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [page])
  const pageBack = useRef(onPageBack)
  useEffect(() => {
    pageBack.current = onPageBack
  }, [onPageBack])
  /*
   * A routed page replaced by one without an address (Settings › Camera + lenses ›
   * "Try your settings on a photo" opens Exposure in its place) takes its address
   * with it: a /settings left behind was Settings again under the next Back.
   */
  const routedBefore = useRef<'settings' | 'about' | null>(null)
  useEffect(() => {
    const was = routedBefore.current
    routedBefore.current = page === 'settings' || page === 'about' ? page : null
    if (was !== null && routedBefore.current === null && page !== null && routedPageAt(window.location.pathname) !== null) replaceUrlNow('/' + window.location.search + window.location.hash)
  }, [page])
  const closeRoutedPage = () => {
    if (routedPageAt(window.location.pathname) !== null) window.history.back()
    else {
      setPage(null)
      onPageBack?.()
    }
  }
  /* Sky › Calendar, a page of its own (CalendarPage.tsx). ?calendar=1 opens it, for the overflow audit. */
  const [calFilters, setCalFilters] = useState<CalCat[]>([])
  const [calendarOpen, setCalendarOpen] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('calendar') === '1')
  /*
   * Batch Polish, Section 1: is the map on screen yet: not under the home, a
   * page or the calendar, and not with a page asked for from the home that
   * arrives a tick after the mount (the card request below). It mounts as
   * before; only the venue's offline save waits for this.
   */
  const [pagePending, setPagePending] = useState(() => cardRequest.tick > 0 && PAGE_REQUESTS.has(cardRequest.kind))
  if (pagePending && (page !== null || calendarOpen)) setPagePending(false)
  const mapOnScreen = !covered && !pagePending && page === null && !calendarOpen
  /* Step 3: the map mounts the first time it is on screen, and stays (not under a page opened from the home). */
  const [mapMounted, setMapMounted] = useState(false)
  if (mapOnScreen && !mapMounted) setMapMounted(true)
  useEffect(() => {
    if (mapOnScreen) onMapShown?.()
  }, [mapOnScreen, onMapShown])
  /* Batch Beach, Section 5: the page the map was opened from, which the map's Back returns to; null: Back is the home. */
  const [mapFrom, setMapFrom] = useState<MapFrom>(null)
  /* Compare a photo (src/components/ComparePhoto.tsx). ?compare=1 opens it, for scripts/measure-compare.mjs. */
  const [compareOpen, setCompareOpen] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('compare') === '1')

  /*
   * LOCATE, FROM THE RAIL.
   *
   * ONE QUESTION, ONE ANSWER, NOTHING KEPT. locateOnce asks the browser once
   * and the coordinate moves the camera and is then gone: not stored, not
   * written to the venue, not turned into a pin. Same rule as the NOW screen
   * and as Setup's own locate button.
   *
   * NEVER AN IP LOOKUP. A refusal is an answer and the map simply stays where
   * it was.
   */
  /*
   * THE COMPASS. The needle follows the map's rotation; a tap turns the map
   * with the phone's heading, another puts north back at the top. See
   * src/lib/heading.ts for the iPhone permission and what is never kept.
   */
  const [mapBearing, setMapBearing] = useState(0)
  const [followHeading, setFollowHeading] = useState(false)
  /* The dock's Sun/Moon switch: the moon's line on the time bar and its rays on the map. */
  const [moonOn, setMoonOn] = useState(false)
  /*
   * PUT THE TIME BAR ON AN INSTANT. The window is the unit, so the moment can
   * sit anywhere in the day and beyond; a jump from the Sky card lands here too.
   */
  /* G7 (addendum 6): the Weather map held at now since it opened; any move of the time lets go (src/core/weatherMapRoute.ts backToNowPinned). */
  const pinNow = useRef(false)
  const scrubTo = useCallback(
    (next: Date) => {
      pinNow.current = false
      if (venueWindow === null) return
      const span = Math.max(60_000, venueWindow.end.getTime() - venueWindow.start.getTime())
      onScrub((next.getTime() - venueWindow.start.getTime()) / span)
    },
    [venueWindow, onScrub],
  )
  /*
   * WHAT THE CALL SHEET'S TOOLS ANSWER FROM. Built here, on the phone; the
   * coordinate in it is used by the tools and never put in an answer.
   */
  const callSheetContext = useMemo((): ToolContext | null => {
    if (venue === null || venueWindow === null) return null
    const names = (ids: string[], list: { id: string; name: string }[]) => list.filter((g) => ids.includes(g.id)).map((g) => g.name)
    return {
      venue,
      timeZone: venueWindow.timeZone,
      window: { start: venueWindow.start, end: venueWindow.end },
      positions: plan.map((p) => ({
        number: p.position.number,
        platform: p.position.platform,
        optic: p.optic.name,
        focalMm: p.focalLength,
        altitudeFeet: p.position.altitudeFeet,
        toSubjectMeters: p.groundRangeMeters,
        cameraBearing: p.aim.shotType === 'framed' ? p.aim.cameraBearing : null,
        light: p.read.shotType === 'framed' ? classificationOf(p.read) : null,
      })),
      bag: {
        bodies: names(bag.bodyIds, kitProfile.bodies),
        lenses: names(bag.lensIds, kitProfile.lenses),
        drones: names(bag.droneIds, kitProfile.drones),
      },
      conditions: {
        lowCloudPercent: venueCloud?.low ?? null,
        windKnots: wind === null ? null : wind.speedMps * 1.943844,
        lowTide: lowTide === null ? null : formatClock(lowTide.at, venueWindow.timeZone),
      },
      playbook: '',
      units: units.distance,
    }
  }, [venue, venueWindow, plan, bag, kitProfile, venueCloud, wind, lowTide, units.distance])

  /*
   * THE MOONRISE PLAN'S INPUTS. The lenses and drone in the bag, and the
   * drone's height: only with the LAANC switch on here, under the lower of
   * the grid and the approved ceiling, and never over 400 ft.
   */
  const moonriseInput = useMemo(() => {
    if (venue === null || venueWindow === null) return null
    const lenses = kitProfile.lenses.filter((l) => bag.lensIds.includes(l.id))
    const drone = kitProfile.drones.find((d) => bag.droneIds.includes(d.id))?.name ?? null
    const grid = facilityCellAt(venue.lat, venue.lon)?.ceilingFeet ?? null
    const approved = readCeilingFeet(approvedCeiling)
    const ceiling = Math.min(MAX_ALTITUDE_FEET, grid === null ? (approved ?? MAX_ALTITUDE_FEET) : Math.min(grid, approved ?? grid))
    const droneCeiling = !laanc
      ? { reason: 'the LAANC switch is off at this spot.' }
      : ceiling <= 0
        ? { reason: 'the grid ceiling here is 0 ft.' }
        : { feet: ceiling }
    return { venue, timeZone: venueWindow.timeZone, from: skyNow, lenses, drone, droneCeiling }
  }, [venue, venueWindow, kitProfile, bag, laanc, approvedCeiling, skyNow])

  /* Coast or road cameras on the cams card, and their pins on the map while it is open. */
  const [camKindShown, setCamKindShown] = useState<'coast' | 'road'>('coast')

  /* Which page of the Sky card is open. The dock's calendar opens it at the calendar. */
  /* The five models' low cloud overhead for the bar's day, for the chip's "models split". */
  const [modelLows, setModelLows] = useState<{ hours: string[]; lows: (number | null)[][] } | null>(null)
  /* Batch FIX 2.6: one request for the bar's days and 48 h back (src/lib/skyFireData.ts modelLowsAsk), so the thumb crossing midnight asks nothing. */
  const modelAsk = scrubbedAt === null ? null : modelLowsAsk(scrubbedAt)
  const modelKey = modelAsk?.key ?? null
  /* Asked again when a back-off ends (src/lib/weatherStore.ts). */
  const weatherEpoch = useWeatherEpoch()
  useEffect(() => {
    if (venue === null || modelAsk === null) return
    let live = true
    void fetchModelLows(venue, modelAsk.start, undefined, modelAsk.end).then((r) => {
      if (live) setModelLows(r)
    })
    return () => {
      live = false
    }
  }, [venue, modelKey, weatherEpoch]) // eslint-disable-line react-hooks/exhaustive-deps
  /* Batch K addendum: Sky opens on the weather first. */
  const [skyTab, setSkyTab] = useState<SkyTab>('fire')
  /* The Moon page open: the 3D view draws the moon's arc only then (Batch D, Section 9). */
  const [moonOpen, setMoonOpen] = useState(false)
  /*
   * TWO-PIN MEASURE. Null is off; on, each tap drops a pin and a third tap
   * starts over. The pins are not a plan: they are not saved or sent.
   */
  const [measurePins, setMeasurePins] = useState<LatLon[] | null>(null)
  const onMeasureAt = useCallback(
    (at: LatLon) => setMeasurePins((pins) => (pins === null ? null : pins.length >= 2 ? [at] : [...pins, at])),
    [],
  )
  /*
   * LONG PRESS DROPS A MEASURE PIN. The ruler button left the main screen on
   * 27 Oct: a long press starts a measure (and the next tap is its second
   * point), and Measure is also under Tools in Layers. Moving the venue is
   * Shoot setup's long press.
   */
  const onMeasurePress = useCallback(
    (at: LatLon) => setMeasurePins((pins) => (pins === null || pins.length >= 2 ? [at] : [...pins, at])),
    [],
  )
  /*
   * THE AIRSPACE OVERLAY. The data loads the first time it is switched on and
   * stays loaded; switching off only stops drawing it.
   */
  const [airspaceOn, setAirspaceOn] = useState(false)
  const [airspaceOverlay, setAirspaceOverlay] = useState<AirspaceOverlay | null>(null)
  const [airspaceDense, setAirspaceDense] = useState(false)
  const [airspaceFailed, setAirspaceFailed] = useState(false)
  useEffect(() => {
    /* Failed, it waits for the tile's Retry, which clears the failure and asks again. */
    if (!airspaceOn || airspaceOverlay !== null || airspaceFailed) return
    let live = true
    loadAirspaceOverlay().then(
      (overlay) => {
        if (live) setAirspaceOverlay(() => overlay)
      },
      () => {
        if (live) setAirspaceFailed(true)
      },
    )
    return () => {
      live = false
    }
  }, [airspaceOn, airspaceOverlay, airspaceFailed])
  /* A refusal is said once, as a toast that goes by itself (Toast.tsx), never a box left over the map. */
  const [headingNote, setHeadingNote] = useState<string | null>(null)
  /* Batch Flow, Section 1: "3D view restarted", after the view crashed and closed. */
  const [crashNote, setCrashNote] = useState<string | null>(null)
  /* Batch CORE, Section 2.3: 3D or Fly that stopped, said over the map with its message. */
  const [screenFail, setScreenFail] = useState<{ title: string; message: string | null } | null>(null)
  const dismissHeadingNote = useCallback(() => setHeadingNote(null), [])
  const stopHeading = useRef<(() => void) | null>(null)
  const onCompass = useCallback(() => {
    if (stopHeading.current !== null) {
      stopHeading.current()
      stopHeading.current = null
      setFollowHeading(false)
      handle.current?.setBearing(0)
      return
    }
    void startHeading((degrees) => handle.current?.setBearing(degrees, true)).then((started) => {
      if (!started.ok) {
        setHeadingNote(started.reason)
        handle.current?.setBearing(0)
        return
      }
      setHeadingNote(null)
      stopHeading.current = started.stop
      setFollowHeading(true)
    })
  }, [handle])
  useEffect(() => () => stopHeading.current?.(), [])

  /*
   * TERRAIN NO LONGER TILTS THE MAP. 2D stays flat; the 3D button opens the
   * clay model, which has the terrain in it. Terrain here still feeds the
   * horizon and the sun curve.
   */
  const turnTerrain = useCallback((on: boolean) => onShowTerrain(on), [onShowTerrain])


  const [locating, setLocating] = useState(false)
  /*
   * WHY IT DID NOT MOVE, in one line under the top bar, with Retry. This was
   * `if not ok, return` and the note was wired to null: on 30 Oct the arrow
   * did nothing at all, with no word of why (src/lib/locateOnce.ts).
   */
  const [locateNote, setLocateNote] = useState<string | null>(null)
  const onLocate = useCallback(() => {
    setLocating(true)
    setLocateNote(null)
    void locateOnce().then((result) => {
      setLocating(false)
      if (result.status !== 'ok') {
        setLocateNote(locateWords(result))
        return
      }
      handle.current?.flyTo(result.at, Math.max(mapZoom, 15))
    })
  }, [handle, mapZoom])


  /*
   * THE BUILDING FOOTPRINTS, FETCHED FOR THE VIEW.
   *
   * Only while the layer is on and only once zoomed in enough to draw them, so
   * nothing is requested for a shooter who never turns them on. Keyed on the
   * rounded viewport so panning a little does not re-ask.
   *
   * THE FAILURE IS A SENTENCE, NOT A BLANK. Overpass coverage is uneven and
   * Overpass itself is often unavailable, and an empty map with no explanation
   * reads as "no buildings here", which is a claim about the ground. See
   * BUILDINGS_COVERAGE_NOTE.
   */

  const [buildingData, setBuildingData] = useState<GeoJSON.FeatureCollection | null>(null)
  /* The footprints themselves, for the shadows. Loaded for either switch. */
  const [buildingList, setBuildingList] = useState<Building[] | null>(null)
  /* The box the buildings were last fetched for; moves with the view (Batch TRUTH, Section 5). */
  const [buildingsArea, setBuildingsArea] = useState<BuildingsBox | null>(null)
  const wantBuildings = showBuildings || showSun

  useEffect(() => {
    if (!wantBuildings || venue === null) {
      setBuildingData(null)
      setBuildingList(null)
      setBuildingsNote(null)
      return
    }
    if (mapZoom < BUILDINGS_MIN_ZOOM) {
      setBuildingData(null)
      setBuildingsNote('Zoom in')
      return
    }
    let live = true
    /* The venue's box and the view's, grown by the longest shadow (src/core/buildingsBox.ts); the extrusion needs the venue's covered too. */
    void fetchBuildings(buildingsBox(null, venue, buildingsArea)).then(
      (result) => {
        if (!live) return
        if (result.status === 'ok') {
          setBuildingList(result.buildings)
          setBuildingData(buildingsToGeoJson(result.buildings) as GeoJSON.FeatureCollection)
          /* None MAPPED: the map being empty, not the ground. Said in the Layers i. */
          setBuildingsNote(result.buildings.length === 0 ? 'None mapped' : null)
        } else {
          setBuildingData(null)
          setBuildingsNote(LAYER_FAILED)
        }
      },
      () => {
        if (!live) return
        setBuildingData(null)
        setBuildingsNote(LAYER_FAILED)
      },
    )
    return () => {
      live = false
    }
    /* mapZoom only matters for crossing the threshold, not every nudge. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantBuildings, venue, mapZoom >= BUILDINGS_MIN_ZOOM, buildingsAttempt, buildingsArea])

  /* The kept 3D scan for this place, for Preflight's ground and surface (src/lib/preflight/heights.ts). */
  const [scanCtx, setScanCtx] = useState<ScanContext | null>(null)
  useEffect(() => {
    if (venue === null) return
    let live = true
    void scanContextAt(venue.lat, venue.lon).then((c) => {
      if (live) setScanCtx(c)
    })
    return () => {
      live = false
    }
  }, [venue, buildingsAttempt])
  /* What the sheet shows: one subject at a time (see below). Here, above Preflight, which only works its card out while it is open. */
  const [card, setCard] = useState<SheetCard>(HOME)
  const pf = usePreflight({ venue, pilotAt, buildings: buildingList ?? NO_BUILDINGS, winds: windLevels, scan: venue === null ? null : scanCtx, open: card.kind === 'preflight' })
  const [flightPicking, setFlightPicking] = useState(false)
  const [flightPlay, setFlightPlay] = useState<FlightPlay | null>(null)
  const [recordNote, setRecordNote] = useState<string | null>(null)
  /* The cinematic preview: its look, and the forecast its sky, sea and clouds are drawn from (asked while Preflight is open). */
  const [look, setLook] = useState<Look>('real')
  const [renderShare, setRenderShare] = useState<number | null>(null)
  /* The waterline on the 2D map, from the Tide sheet (src/lib/waterline/). */
  const [showWaterline, setShowWaterline] = useState(false)
  const waterline = useWaterline(showWaterline, venue, tide, venue === null ? null : scanCtx, scrubbedAt)
  /* The skyline from where you stand (or the venue pin), at eye height or the drone's (src/lib/skyline/). */
  const [skyHeight, setSkyHeight] = useState<'eye' | 'drone'>('eye')
  const [flySession, setFlySession] = useState<FlySession | null>(null)
  /* Batch CORE, Section 2.1: which of 3D and Fly is open, so a page iOS reloads for memory is known at start-up (src/lib/errorLog.ts). */
  useEffect(() => markScreenOpen(flySession !== null && threeD ? 'Fly' : threeD ? '3D' : null), [threeD, flySession])
  const [pendingFly, setPendingFly] = useState(false)
  const startFly = (record: boolean) => {
    if (venue === null || pf.pilot === null || scrubbedAt === null) return
    if (no3D(() => startFly(record))) return
    /*
     * SIMPLE-8, 1.6 (8 Dec 5:48 PM, "Fly didn't load · Not open in 3 s" on the
     * iPhone): the guard decides before anything is built. On an iPhone Test
     * flight is not started: the card says so with Back to 2D, and the
     * decision goes to Settings › Debug › Last errors (src/core/threeDGuard.ts flyStart).
     */
    const decided = flyStart(flyPlatformHere(), flyOptedIn())
    if (!decided.go) {
      recordError('Fly', decided.log)
      logTouch(decided.log)
      setMemoryCard({ title: decided.title, message: decided.words, retry: null, noRetry: true })
      return
    }
    const w = windLevels.find((l) => l.heightMeters === 80)
    const sunset = getTimes(scrubbedAt, venue.lat, venue.lon).sunset
    const nd = ndFor({ minutesBeforeSunset: sunset == null ? Number.NaN : (sunset.getTime() - scrubbedAt.getTime()) / 60_000, sky: 'full-sun', mode: 'default', overWater: false })
    const heights = pf.heights
    const pilot = pf.pilot
    /*
     * Batch FIX, Section 0.4: Fly is built from the settled 2D map, never on
     * top of a 3D map already up: that one is closed first (its scene freed,
     * src/three/world/sharedRenderer.ts) and Fly's own built a moment later.
     */
    const over3D = threeD
    if (over3D) {
      logTouch('Fly: the 3D map closes first, Fly builds on its own')
      setThreeD(false)
      setTimeout(() => setThreeD(true), 0)
    } else setThreeD(true)
    setFlightPlay(null)
    /* The sheet down out of the way: the sticks sit just above it. */
    setSheet('peek')
    setFlySession((f) => ({
      takeoff: pilot,
      ceilingFt: pf.capFt,
      focal: pf.focal,
      flightMinutes: pf.flightMinutes,
      wind: w === undefined || w.speedMps === null || w.fromDegrees === null ? null : { fromDeg: w.fromDegrees, mps: w.speedMps },
      surfaceAt: (at) => heights.surfaceAt(at),
      surfaceRelative: heights.source.kind === 'map',
      hiddenAt: (at, ft) => hiddenByMarch(pilot, { t: 0, at, ft, askedFt: ft }, heights),
      /* Your ND table (src/core/ndFilter.ts), and the 180-degree shutter at 30 fps. */
      exposure: `${nd.nd ?? 'No ND'} · 1/60 s`,
      record,
      units: units.distance,
      windUnit: units.wind,
      tick: (f?.tick ?? 0) + 1,
    }))
  }  /* Batch Flow, Section 5: "Fly it yourself" from the Drone page, once the drone card is up. */
  useEffect(() => {
    if (!pendingFly || card.kind !== 'preflight') return
    setPendingFly(false)
    /* Batch 3D, Section 0.1: with 3D off "Plan the flight" is the drone card on the 2D map, and stops there. */
    /* Addendum 3, D2: "Test flight" asks the guards instead (startFly's no3D): Labs off says so, a phone that ran out of memory gets the memory card, never a reload. */
    if (labs3D || !DRONE_FLY_LABS_ONLY) startFly(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFly, card.kind])

  /* The last recorded preview, shared from the card by a fresh tap (the share sheet needs one). */
  const [recordedClip, setRecordedClip] = useState<Blob | null>(null)
  const playFlight = (record: boolean) => {
    if (venue === null || pf.path.length < 2 || scrubbedAt === null) return
    if (no3D(() => playFlight(record))) return
    setRecordNote(record ? 'Rendering frame by frame for a steady 30 fps…' : null)
    setRenderShare(record ? 0 : null)
    setThreeD(true)
    setFlightPlay((f: FlightPlay | null) => ({ path: pf.path, subject: venue, takeoff: pf.pilot ?? venue, focal: pf.focal, startAt: scrubbedAt, record, look, cinema, tick: (f?.tick ?? 0) + 1 }))
  }

  /* The year of the 3D scan whose heights the buildings carry, or undefined when none do. */
  const scanYearUsed = buildingList?.find((b) => b.height.source === 'lidar')?.height.scanYear

  /*
   * THE SHADOW MAP, for the moment on the time bar. Footprint swept by
   * height / tan(sun altitude), src/core/shadowMap.ts; flat ground; a building
   * with no known height casts nothing and is counted, never guessed.
   */
  /* One list of footprints for both the plan's render and the needle's own draw, so the same minute is swept once (src/core/shadowMap.ts keeps the last answer). */
  const footprints = useMemo(() => (buildingList === null ? null : buildingList.map((b) => ({ id: b.id, ring: b.ring, heightMeters: b.height.metres }))), [buildingList])
  /* The sun at the bar's minute, as the needle's draw works it out: the same minute, the same sun, the same answer. */
  const shadowMinute = scrubbedAt === null ? null : Math.round(scrubbedAt.getTime() / 60_000)
  const shadows = useMemo(() => {
    if (!showSun || footprints === null || sun === null || venue === null || shadowMinute === null) return null
    const s = getSunPosition(new Date(shadowMinute * 60_000), venue.lat, venue.lon)
    return shadowMap(footprints, { azimuth: s.azimuth, altitude: s.altitude })
  }, [showSun, footprints, sun, venue, shadowMinute])
  const shadowFeatures = useMemo(() => {
    if (!showSun || venue === null || scrubbedAt === null) return null
    const person = lightNow(scrubbedAt, venue.lat, venue.lon).personShadow
    return shadowCollection(shadows, person === null ? null : { at: venue, lengthMeters: person.lengthMeters, bearing: person.bearing }, sun?.altitude ?? null, false)
  }, [showSun, venue, scrubbedAt, shadows, sun])
  /* Batch Polish 2, Section 3: the buildings' shadows painted as one union, fading and feathered (src/lib/shadowRaster.ts). */
  const shadowPaint = useMemo(() => (!showSun ? null : shadowPaintFor(shadows, sun?.altitude ?? null)), [showSun, shadows, sun])
  /* With the sun down, when the shadows come back: the next sunrise, as a clock time at the venue. */
  const sunriseWords = useMemo(() => {
    if (shadows === null || 'shadows' in shadows || venue === null || scrubbedAt === null || venueWindow === null) return null
    const rise = nextSunrise(scrubbedAt, venue.lat, venue.lon, venueWindow.timeZone)
    return rise === null ? null : formatClock(rise, venueWindow.timeZone)
  }, [shadows, venue, scrubbedAt, venueWindow])
  /* The tide chip's turn: the first high or low after the time on the bar. */
  const nextTurn = useMemo(() => (tide.status !== 'ok' || scrubbedAt === null ? null : nextTideTurn(tide.predictions.extremes, scrubbedAt)), [tide, scrubbedAt])
  /* Under ?probe=1, the minute the map's shadows were last handed over for (scripts/measure-timebar.mjs). */
  const probing = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('probe') === '1'
  useEffect(() => {
    if (shadowFeatures === null || scrubbedAt === null || !probing) return
    ;(window as unknown as { __shadowAt?: number }).__shadowAt = scrubbedAt.getTime()
  }, [shadowFeatures, scrubbedAt, probing])
  /*
   * THE SHADOWS FOLLOW THE NEEDLE IN THE SAME FRAME (29 Oct: "the map shadows
   * lag or jump"). While the ruler moves, each new minute's shadows are worked
   * out here (about 2 ms for a thousand buildings: shadowMap is arithmetic on
   * footprints) and drawn straight onto the map, without waiting for the plan
   * to render the new time. The plan's render then hands the map the same
   * shadows for the same minute.
   */
  /* Batch SIMPLE-4, Section 2.4: the needle's own shadow draw steps aside for a weather layer as the plan's does (pinExtrasShown, set below where the layers are known). */
  const extrasOn = useRef(true)
  useEffect(() => {
    if (!showSun || venue === null || footprints === null) return
    let frame = 0
    let pending = 0
    let drawnMinute = Number.NaN
    const draw = () => {
      frame = 0
      if (!extrasOn.current) return
      const minute = Math.round(pending / 60_000)
      if (minute === drawnMinute) return
      drawnMinute = minute
      const at = new Date(minute * 60_000)
      const s = getSunPosition(at, venue.lat, venue.lon)
      const person = lightNow(at, venue.lat, venue.lon).personShadow
      const map = shadowMap(footprints, { azimuth: s.azimuth, altitude: s.altitude })
      /* The sun's height too: the tint and the low-sun rule held while the needle moves (it was left out, so a scrub drew the default tint). */
      handle.current?.drawShadows(shadowCollection(map, person === null ? null : { at: venue, lengthMeters: person.lengthMeters, bearing: person.bearing }, s.altitude, false), { ...shadowPaintFor(map, s.altitude), quick: true })
      if (probing) (window as unknown as { __shadowAt?: number }).__shadowAt = at.getTime()
    }
    const off = onLiveTime((t) => {
      pending = t
      if (frame === 0) frame = requestAnimationFrame(draw)
    })
    return () => {
      off()
      if (frame !== 0) cancelAnimationFrame(frame)
    }
  }, [showSun, venue, footprints, probing, handle])

  /* Whether anything is in the air, which is what the pilot control is for. */
  const airPositions = plan.filter((p) => p.position.platform === 'air').length


  /* ------------------------------------------------------------ the card */

  /*
   * THE SHEET SHOWS ONE SUBJECT. `card` is the whole of what is in it.
   *
   * Dismissing any card returns to the shoot, which is a member of the union
   * like the rest rather than a special case: "go back" is "show the shoot".
   */
  const camPins = useMemo(
    () =>
      card.kind !== 'cams'
        ? []
        : CAMS.filter((cam) => camKind(cam) === camKindShown).map((cam) => ({ id: cam.id, label: cam.name, at: cam.at, href: cam.url })),
    [card.kind, camKindShown],
  )
  /* No connection: one line under the chips, with the time the saved data is from, and nothing else. */
  const online = useOnline()
  /* Read again whenever a pack is saved or deleted: the line names the saved data's time. */
  const [packTick, setPackTick] = useState(0)
  useEffect(() => onPacksChanged(() => setPackTick((n) => n + 1)), [])
  const offlineStatus = online ? null : offlineLine(packTick >= 0 ? packFor(venue) : null)
  const [netDebug, setNetDebug] = useState(false)
  /* The weather service refusing (a 429): one line with when it will be asked again (src/lib/weatherStore.ts). */
  const weatherBusy = useWeatherBusy()
  /* Special light on now (src/lib/useSpecialNow.ts): the status line when there is a signal, a tap to the list. */
  const specialNow = useSpecialNow(online ? venue : null, scrubbedAt)
  /* Batch LIVE, Section 1.5: the map's view, so a line about the spot off screen names it and how far when the map is elsewhere. */
  const [viewBounds, setViewBounds] = useState<{ south: number; west: number; north: number; east: number } | null>(null)
  const away = awayDistance(venue, viewBounds, units.distance === 'ft')
  /* Batch 3D, Section 3.4: the map's middle (the venue until the map says its view); a banner speaks only of a place within 25 mi of it, and only before its event ends (src/core/awayWords.ts aboutHere). */
  const mapCentre = useMemo(() => (viewBounds !== null ? viewCentre(viewBounds) : venue === null ? null : { lat: venue.lat, lon: venue.lon }), [viewBounds, venue?.lat, venue?.lon]) // eslint-disable-line react-hooks/exhaustive-deps
  /* SIMPLE-8, 1.6: plain words, "God rays likely now", the models' count left to Sky › Special (src/core/specialLight.ts specialNowLine). */
  const specialStatus = specialNow === null || venue === null || !aboutHere(venue, mapCentre, specialNow.to, Date.now()) ? null : `${specialNowLine(specialNow)}${away === null ? '' : ` · ${awayLabel(venueNameLine, venue, viewBounds, units.distance === 'ft')}`}`
  /* A rainbow's bow, drawn on the map from Sky › Special. */
  const [bow, setBow] = useState<GeoJSON.FeatureCollection | null>(null)
  /* Batch K, Section 6: the radar frame the Weather tab's slider is on. */
  const [radarAt, setRadarAt] = useState<Date | null>(null)
  /*
   * Batch SIMPLE-6, H8: held at the newest scan (src/core/radarFrames.ts shownRadarAt). Every way in sets it;
   * only the slider resting on another frame (a step, Play) lets go. `radarOpened` counts the ways in, so the
   * legend's slider starts again from the newest scan each time.
   */
  const [radarLatest, setRadarLatest] = useState(true)
  const [radarOpened, setRadarOpened] = useState(0)
  const radarListNow = useRef<RadarFrame[] | null>(null)
  /* The satellite's rain estimate beyond radar: off unless turned on in the radar bar's ⋯ (H8). Kept on the phone. */
  const [rainEstimate, setRainEstimate] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(RAIN_ESTIMATE_KEY) === 'on'
    } catch {
      return false
    }
  })
  const pickRainEstimate = (on: boolean) => {
    setRainEstimate(on)
    try {
      localStorage.setItem(RAIN_ESTIMATE_KEY, on ? 'on' : 'off')
    } catch {
      /* private mode: for this visit only */
    }
  }
  /*
   * Batch K addendum, D: the weather layer on the main map, one at a time
   * (Off · Radar · Wind · Clouds), and the storm layers beside it.
   */
  /* Batch DRONE, Section 3: the tide is a layer of the bar too (its curve, no paint on the map). */
  const [tideOn, setTideOn] = useState(false)
  const weatherLayer: WeatherLayer = radarAt !== null ? 'radar' : showSky ? (skyLayer === 'wind' ? 'wind' : 'clouds') : tideOn ? 'tide' : 'off'
  const [lightningOn, setLightningOn] = useState(false)
  const [warningsOn, setWarningsOn] = useState(false)
  const [tracksOn, setTracksOn] = useState(false)
  const [windLayerFt, setWindLayerFt] = useState<0 | 400>(0)
  /* Batch Map, Section 1: the wind layer v3's model (Blend first), the strip at its marker, and the spot's beach for "offshore here". */
  const [windModel, setWindModel] = useState<WindModelChip>('blend')
  /* Batch MAP2, Section 3: the plain vector map in place of the satellite. */
  const [vectorMap, setVectorMap] = useState(false)
  const [windStrip, setWindStrip] = useState<WindStrip | null>(null)
  /* Batch TRUTH, Section 7: wind on is the whole map (wind.css .mode-plan[data-wind-mode]); its bar opens on now. */
  const windMode = weatherLayer === 'wind' && !threeD
  /* Batch NOW, Section 4: the satellite's tiles failed (said on the legend, with a retry). */
  const [satFailed, setSatFailed] = useState(false)
  const [satRetry, setSatRetry] = useState(0)
  /* Batch NOW, Section 2.1: the wind now at the spot, as the Wind page's headline (the same kept answer, the same station), asked only in wind mode. */
  const [briefWx, setBriefWx] = useState<{ key: string; wx: Hourly | null } | null>(null)
  /*
   * SIMPLE-8b, 1.2: the chip row's wind at now is the home's (windAt over this
   * briefing). In wind mode it is asked as before; on the planner map it is
   * only READ, and only when this phone already holds the home's answer
   * (weatherFetchedAt): never a request of the map's own. Asking it on every
   * map was a sixth Open-Meteo request on a load straight to the map, over the
   * weather audit's budget of five (scripts/audit-weather.mjs, gate 10 Dec);
   * read with KEEP_MS so a held answer is never refreshed from here. Without
   * one, the chip keeps the forecast's wind for the hour.
   */
  useEffect(() => {
    if (venue === null) return
    if (!windMode && weatherFetchedAt(briefWindUrl(venue)) === null) return
    const key = `${venue.lat.toFixed(2)},${venue.lon.toFixed(2)}`
    let live = true
    void fetchBriefWind(venue, windMode ? {} : { maxAgeMs: KEEP_MS }).then((wx) => live && setBriefWx({ key, wx }), () => undefined)
    return () => {
      live = false
    }
  }, [windMode, venue?.lat, venue?.lon]) // eslint-disable-line react-hooks/exhaustive-deps
  const windWasOn = useRef(false)
  /* SIMPLE-8c, 5: a chip switch on the Weather map keeps the time on show; the wind coming on does not take it back to now then. */
  const keepAt = useRef<number | null>(null)
  useEffect(() => {
    if (windMode && !windWasOn.current) {
      if (keepAt.current !== null) {
        scrubTo(new Date(keepAt.current))
        keepAt.current = null
      } else {
        scrubTo(new Date())
        pinNow.current = true
      }
    }
    windWasOn.current = windMode
  }, [windMode]) // eslint-disable-line react-hooks/exhaustive-deps
  const [windFacing, setWindFacing] = useState<{ key: string; deg: number | null } | null>(null)
  const windSpotKey = venue === null ? null : `${venue.lat.toFixed(3)},${venue.lon.toFixed(3)}`
  useEffect(() => {
    /* Batch Polish 2, Section 1: the stat strip's wind dot needs the beach's facing too, so it is read at the coast whether or not the wind layer is on. */
    if (((!showSky || skyLayer !== 'wind') && place !== 'coast') || venue === null || windSpotKey === null || windFacing?.key === windSpotKey) return
    let live = true
    void coastFacing({ lat: venue.lat, lon: venue.lon })
      .then((f) => {
        if (live) setWindFacing({ key: windSpotKey, deg: oceanFacing(f) })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [showSky, skyLayer, venue, windSpotKey, windFacing?.key, place])
  /* The layer last picked: a radar time that arrives after the shooter picked something else is dropped (Batch N: Off, then the late answer turned radar back on). */
  const pickedWeather = useRef<WeatherLayer>('off')
  /* SIMPLE-8c, 5: the radar frame a chip switch keeps, while the newest scan's answer is out. */
  const keepRadar = useRef<number | null>(null)
  /* SIMPLE-8c, 1.5: Live · 24 h · 3 days; a way in opens on its layer's own (openingRange). */
  const [mapRange, setMapRange] = useState<MapRange>('24h')
  /*
   * SIMPLE-8d-2, 1 (two maps rule): Off on the Weather map clears the layer IN PLACE: the same map, its
   * zoom and its chip row stay, Off checked. It was the door to the planner's plain map (the place pill,
   * the sheet), a second map. Back leaves as on any layer; a chip draws its layer again where it was.
   */
  const [wmapOff, setWmapOff] = useState(false)
  const pickWeather = (w: WeatherLayer) => {
    pickedWeather.current = w
    if (w !== 'off') setWmapOff(false)
    setTideOn(w === 'tide')
    if (w === 'tide') {
      setRadarAt(null)
      onShowSky(false)
    } else if (w === 'radar') {
      onShowSky(false)
      setRadarLatest(true)
      setRadarOpened((n) => n + 1)
      /* B3.7: the layer is up at once, on the last scan the clock says there is; the service's own word on its newest scan follows. */
      setRadarAt((cur) => cur ?? new Date(Math.floor(Date.now() / 300_000) * 300_000 - 600_000))
      void radarValid().then((v) => {
        /* SIMPLE-8c, 5: a Rain chip that kept an earlier frame holds it; the service's newest is for the radar opened at now. */
        if (pickedWeather.current === 'radar' && keepRadar.current === null) setRadarAt(v ?? new Date(Math.floor(Date.now() / 300_000) * 300_000 - 600_000))
        keepRadar.current = null
      })
    } else {
      setRadarAt(null)
      if (w === 'off') onShowSky(false)
      else {
        onSkyLayer(w === 'wind' ? 'wind' : 'cloud')
        onShowSky(true)
      }
    }
  }
  /*
   * WIND = THE MAP (Batch SIMPLE-2, Section 5; boards Wind_Map, Wind_Charts).
   * The Wind tile (the card request), the Wind chip and the wind card's
   * models open the map on the wind layer at now with the marker on the spot,
   * and put Map | Charts in the top bar; Charts is a page over the map
   * (src/components/WindCharts.tsx). The view holds while a weather layer of
   * the bar is on (Wind · Radar · Clouds, its chips); Back leaves it for the
   * home with the layers off. Nothing here opens Plan a shoot.
   */
  /* Mounted uncovered with the wind on (the home's Wind tile hands over the map that way when the map was not yet mounted): the wind view. */
  const [windView, setWindView] = useState<'map' | 'charts' | null>(() => (!covered && showSky && skyLayer === 'wind' ? 'map' : null))
  const windViewNow = useRef(windView)
  windViewNow.current = windView
  /* B3.3/B3.7: a map mounted straight onto the Weather map is built at the regional view, so nothing is asked at street level first. */
  const [openZoom] = useState<number | null>(() =>
    venue !== null && !covered && typeof window !== 'undefined' && ((showSky && skyLayer === 'wind') || (cardRequest.kind === 'weathermap' && cardRequest.tick > 0) || parseWeatherMapRoute(window.location.search) !== null) ? regionalZoom(venue.lat, window.innerWidth) : null,
  )
  /*
   * THE WEATHER MAP (Batch SIMPLE-5, addendum B3): the wind view is the one
   * Weather map, on any of its three layers. Every way in opens it on the
   * layer it names, at now, regional (about 250 km across, the spot in the
   * middle: src/core/weatherMapRoute.ts regionalZoom); street level only when
   * the shooter pinches in.
   */
  /*
   * SIMPLE-8d-1d, 2: the Weather map opened by a plan-map chip, whose Back is the plan (leaveWind), not the home: the
   * dry run's planner audit found Wind › Back on the home with the planner gone (leaveWind's onHome spends the ask).
   */
  const fromPlanChip = useRef(false)
  const openWeatherNow = useRef<(layer: WeatherMapLayer, v: 'map' | 'charts', at?: number) => void>(() => undefined)
  openWeatherNow.current = (layer, v, at) => {
    fromPlanChip.current = false
    setPage(null)
    setCard(HOME)
    setSheet('peek')
    setThreeD(false)
    setMarkerAt(null)
    keepAt.current = null
    /* An address coming back past the day ahead opens on 3 days, so its time is on the slider. */
    setMapRange(at !== undefined && at - Date.now() > MAX_AHEAD_MS ? '7d' : at !== undefined && at - Date.now() > 24 * 3_600_000 ? '3d' : openingRange(layer))
    setWmapOff(false)
    pickWeather(layer)
    /* G7: a way in is now, and held there; Back or a reload brings the time the address kept (src/core/weatherMapRoute.ts openingAt). */
    scrubTo(new Date(at ?? Date.now()))
    pinNow.current = at === undefined
    setWindView(v)
    if (venue !== null && v === 'map') handle.current?.jumpTo(venue, regionalZoom(venue.lat, typeof window === 'undefined' ? 390 : window.innerWidth))
  }
  const openWind = useCallback((v: 'map' | 'charts') => openWeatherNow.current('wind', v), [])
  const openWeatherMap = useCallback((layer: WeatherMapLayer) => openWeatherNow.current(layer, 'map'), [])
  /* An address coming back (Back, a reload): the layer, at the time it was left at when it wrote one. */
  const restoreWeatherMap = useCallback((r: WeatherMapRoute) => {
    const now = Date.now()
    const at = openingAt('restore', r, now)
    openWeatherNow.current(r.layer, 'map', at === now ? undefined : at)
  }, [])
  const stormLayersOn = lightningOn || warningsOn || tracksOn
  /* Batch SIMPLE-4, Section 2.4: the sun line, the shadows, the moon's lines and the planner's circles, off while any weather layer is on (src/core/mapLines.ts). */
  /* SIMPLE-8d-2, 1: the Weather map with Off picked is still the Weather map: no planner lines on it (the dry run's Off drew the sun line). */
  const extrasShown = pinExtrasShown(weatherLayer, stormLayersOn) && !(WEATHER_MAP_V3 && wmapOff && windView === 'map')
  extrasOn.current = extrasShown
  const layerNow = useNowcast(venue, stormLayersOn || weatherLayer === 'radar')
  const layerCalls = useMemo(() => (layerNow?.radar == null || venue === null ? [] : cellCalls(venue, layerNow.radar.tracks, layerNow.radar.scanAt)), [layerNow, venue])
  const layerUpstream = useMemo(() => (layerNow === null || venue === null ? [] : upstreamWarnings(venue, layerNow.warnings, layerNow.radar)), [layerNow, venue])
  const layerFC = useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (!stormLayersOn || layerNow === null) return null
    const fc = stormOnMap(lightningOn ? (layerNow.strikes ?? []).filter((x) => layerNow.at.getTime() - x.frame.getTime() <= 45 * 60_000) : [], tracksOn ? layerCalls : [], layerNow.at)
    /* The venue's own warnings and the ones upstream of it (Batch L). */
    const warn = warningsOn ? [...(layerNow.alerts ?? []), ...layerUpstream.map((u) => u.alert)].flatMap((a) => (a.polygon === null ? [] : [{ type: 'Feature' as const, properties: { kind: 'warn' }, geometry: a.polygon }])) : []
    return { type: 'FeatureCollection', features: [...fc.features, ...warn].map((f) => ({ ...f, properties: { ...f.properties, layer: true } })) }
  }, [stormLayersOn, layerNow, layerCalls, layerUpstream, lightningOn, tracksOn, warningsOn])
  const layerWords = [weatherLayer === 'off' ? null : weatherLayer[0].toUpperCase() + weatherLayer.slice(1), lightningOn ? 'Lightning' : null, warningsOn ? 'Warnings' : null, tracksOn ? 'Storm tracks' : null].filter((x): x is string => x !== null)
  const allLayersOff = () => {
    pickWeather('off')
    setLightningOn(false)
    setWarningsOn(false)
    setTracksOn(false)
  }
  useEffect(() => {
    /* The slider's time, only while radar is the layer picked: a late tick after Off must not turn it back on (Batch N). */
    const on = (e: Event) => {
      if (pickedWeather.current !== 'radar') return
      const at = (e as CustomEvent<Date | null>).detail
      /* H8: the slider on the newest scan keeps the radar held there; on any other frame it is the shooter's choice. */
      setRadarLatest(isNewestScan(radarListNow.current, at))
      setRadarAt(at)
    }
    window.addEventListener(RADAR_EVENT, on)
    /* The Weather tab's radar strip: "Open on the map" lowers the sheet with the radar on. */
    const open = (e: Event) => {
      pickedWeather.current = 'radar'
      /* H8: a way in, so the newest scan, whatever time the home's storm read had. */
      setRadarLatest(true)
      setRadarOpened((n) => n + 1)
      setRadarAt((e as CustomEvent<Date | null>).detail ?? new Date(Math.floor(Date.now() / 300_000) * 300_000 - 300_000))
      setSheet('peek')
    }
    window.addEventListener(OPEN_RADAR_EVENT, open)
    return () => {
      window.removeEventListener(RADAR_EVENT, on)
      window.removeEventListener(OPEN_RADAR_EVENT, open)
    }
  }, [])
  /* Batch J, Section 5: the best-view wedge and its ranked spots, from Today or Sky fire. */
  useEffect(() => {
    const on = (e: Event) => setBow((e as CustomEvent<GeoJSON.FeatureCollection>).detail)
    window.addEventListener(GUIDE_EVENT, on)
    return () => window.removeEventListener(GUIDE_EVENT, on)
  }, [])
  const home = useCallback(() => setCard(HOME), [])
  /*
   * CLOSING FEATURES IS BACK TO THE MAP (8 Nov). Features opens the sheet to
   * full; closing it only changed the card, so the shoot card came up at full
   * height in its place, which read as the old Plan sheet opening. The sheet
   * goes down with it: the map, the time sheet, nothing else.
   */
  const closeFeatures = useCallback(() => {
    setCard(HOME)
    setSheet('peek')
  }, [])
  /* Which job's tabs sit over the page: Water at the coast, Land inland; Wind is in both, and Water wins when both are on. */
  const pageGroup = useMemo<PageGroupValue | null>(() => {
    if (page === null) return null
    if (groups.water && (page === 'tides' || page === 'surf' || page === 'wind' || page === 'buoys'))
      return { label: 'Water', current: page, onPick: (id) => setPage(id as 'tides'), items: [...(groups.surf ? [{ id: 'surf', label: 'Surf' }] : []), { id: 'tides', label: 'Tides' }, { id: 'wind', label: 'Wind' }, ...(groups.surf ? [{ id: 'buoys', label: 'Buoys' }] : [])] }
    if (groups.land && (page === 'wind' || page === 'terrain'))
      return { label: 'Land', current: page, onPick: (id) => setPage(id as 'wind'), items: [{ id: 'wind', label: 'Wind' }, { id: 'terrain', label: 'Terrain light' }] }
    return null
  }, [page, groups.water, groups.land, groups.surf])
  /* The Tide sheet's month, wind, sea and beach facing: asked only while it is open. */
  const [surfSetting] = useSurfSetting()
  const tideSheet = useTideSheet(calendarOpen || page === 'tides' || page === 'surf' || page === 'wind' || page === 'buoys', venue, tide.status === 'ok' ? tide.station.id : null, surfSetting)
  const skyDay = scrubbedAt === null || venueWindow === null ? null : zonedTimeToUtc(localDate(scrubbedAt, venueWindow.timeZone), '00:00', venueWindow.timeZone)
  const skyline = useMemo<SkylineState>(() => {
    if (card.kind !== 'skyline') return 'loading'
    if (venue === null || scanCtx === null) return 'no-scan'
    if (skyDay === null) return 'loading'
    const r = skylineFor(scanCtx.rasters, buildingList ?? NO_BUILDINGS, pilotAt ?? venue, skyHeight === 'eye' ? EYE_M : pf.heightFt * 0.3048, skyDay, skyHeight === 'eye')
    return r ?? 'off-scan'
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.kind, venue?.lat, venue?.lon, scanCtx, buildingList, pilotAt?.lat, pilotAt?.lon, skyHeight, pf.heightFt, skyDay?.getTime()])
  /* The light map, worked out on the phone while its card is open, and drawn on the map under it. */
  const [lightPreset, setLightPreset] = useState<LightPreset>('golden')
  const [lightState, setLightState] = useState<LightMapState>({ loading: 0 })
  useEffect(() => {
    if (card.kind !== 'lightmap') return
    if (venue === null || scanCtx === null) {
      setLightState('no-scan')
      return
    }
    const win = skyDay === null ? null : presetWindow(lightPreset, venue, skyDay, venueWindow === null ? null : { from: venueWindow.start, to: venueWindow.end })
    if (win === null) {
      setLightState('no-window')
      return
    }
    let live = true
    setLightState({ loading: 0 })
    void lightMapFor(scanCtx.rasters, venue, lightPreset, win, (share) => {
      if (live) setLightState({ loading: share })
    }).then((m) => {
      if (live) setLightState(m)
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.kind, venue?.lat, venue?.lon, scanCtx, lightPreset, skyDay?.getTime(), venueWindow?.start.getTime(), venueWindow?.end.getTime()])
  const lightImage = card.kind === 'lightmap' && typeof lightState === 'object' && 'url' in lightState ? lightState : null
  /* Also in 3D: the plain view draws the same water offshore (src/three/clayScene.ts setSea). */
  const cinema = useCinemaData(card.kind === 'preflight' || flightPlay !== null || threeD, venue, tide, scrubbedAt ?? NO_TIME)

  /*
   * WHAT THE VENUE BAR SAYS. The name is already resolved upstream and is
   * never stale -- see src/core/venueName.ts -- and the date is the shoot's,
   * short, because the bar is a glance not a form.
   */

  /*
   * OPENING A CARD RAISES THE SHEET, by the same rule a position tap does:
   * a card behind an 88px peek is a card nobody can read. It never lowers.
   */
  const openCard = useCallback(
    (kind: CardKind) => {
      setCard((current) => (current.kind === kind ? HOME : ({ kind } as SheetCard)))
      /* Layers is a page of its own: full, and it fits with no scrolling (scripts/audit-overflow.mjs). */
      if (kind === 'layers') setSheet('full')
      else raiseToHalf()
    },
    [raiseToHalf],
  )

  /* Batch Flow, Section 2: the Sky card is a page now; another page opening over it (Tides, Wind…) closes it, so one page is up at a time. */
  useEffect(() => {
    if (page !== null) setCard((c) => (c.kind === 'sky' ? HOME : c))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])
  /* The menu's Sky and About open here, on the card they name, half up. */
  useEffect(() => {
    if (cardRequest.tick === 0) return
    const timer = setTimeout(() => {
      /* Exposure, Tides and Surf are pages of their own (29 Oct); Preflight is its card. */
      /* Settings is a page of its own since 30 Oct (SettingsPage.tsx). */
      if (cardRequest.kind === 'weathermap') {
        /* B3: the home's tiles and its Map button, each on the layer it names. */
        openWeatherMap(cardRequest.layer ?? 'wind')
        return
      } else if (cardRequest.kind === 'windpage') {
        /* POLISH-3 1: the home's Wind tile, the Wind page itself (its map icon is the Wind map). */
        setPage('wind')
        return
      } else if (cardRequest.kind === 'wind' && !WIND_PAGE_OLD_FIRST) {
        /* Batch SIMPLE-2, Section 5: Wind = the map, on its wind layer at now, the marker on the spot. */
        openWind('map')
        return
      } else if (cardRequest.kind === 'exposure' || cardRequest.kind === 'tides' || cardRequest.kind === 'surf' || cardRequest.kind === 'buoys' || cardRequest.kind === 'wind' || cardRequest.kind === 'terrain' || cardRequest.kind === 'settings' || cardRequest.kind === 'about') {
        setPage(cardRequest.kind)
        return
      } else if (cardRequest.kind === 'calendar') {
        /* Batch Pages, Section 3: the Sky page's Calendar button; Batch LIVE 3.5: with its filters. */
        setCalFilters(cardRequest.calFilters ?? [])
        setCalendarOpen(true)
        return
      } else if (cardRequest.kind === 'fly') {
        /* Batch Flow, Section 5: the Drone page's "Fly it yourself": the drone card, then the 3D view. */
        setCard({ kind: 'preflight' } as SheetCard)
        setSheet('full')
        setPendingFly(true)
        return
      } else if (cardRequest.kind === 'preflight') {
        setCard({ kind: 'preflight' } as SheetCard)
        setSheet('full')
        return
      } else {
        /* Batch H: the menu's Sky card names its tab (Sky fire near a sunrise or sunset, else Now). */
        if (cardRequest.kind === 'sky' && cardRequest.skyTab !== undefined) setSkyTab(cardRequest.skyTab)
        setCard({ kind: cardRequest.kind } as SheetCard)
      }
      raiseToHalf()
    }, 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardRequest])
  /*
   * Batch SIMPLE-1, Section 0: LEAVING A MODE CLEARS IT. The map stays mounted
   * under the home, so a drone sheet (Preflight, airspace, the 3D view) left
   * open came back with the map. Each time the home steps off the map it is
   * the map, the marker and the time bar; a page or card asked for on the way
   * (the request above, a tick later) still opens.
   */
  const wasCovered = useRef(covered)
  useEffect(() => {
    const uncovered = wasCovered.current && !covered
    /* Batch SIMPLE-2, Section 5: the home over the wind view ends it, the layer with it: the map the dock opens next is the plain map. */
    if (!wasCovered.current && covered && windViewNow.current !== null) {
      /* oxlint-disable-next-line react/set-state-in-effect -- one reset when the home covers the map */
      setWindView(null)
      allLayersOff()
    }
    wasCovered.current = covered
    if (!uncovered) return
    /* oxlint-disable react/set-state-in-effect -- one reset on the home's way out, not a render loop */
    setCard(HOME)
    setSheet('peek')
    setPendingFly(false)
    setFlightPicking(false)
    setMeasurePins(null)
    setFlySession(null)
    setStand(null)
    setThreeD(false)
    /*
     * Batch SIMPLE-2, Section 5: the home's Wind tile hands the map over with
     * the wind layer on (App: the layer, then the home steps aside); the map
     * comes up as the wind view, Map | Charts at its top, the marker on the
     * spot. A wind card request (openWind) lands the same.
     */
    if (weatherLayer === 'wind') {
      setMarkerAt(null)
      setWindView('map')
    }
    /* oxlint-enable react/set-state-in-effect */
  }, [covered]) // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * THE RELIEF ROUND THE VENUE, for the Terrain tile and its 2D contours
   * (src/lib/terrainRelief.ts). Asked once per venue, when Layers is open or
   * terrain is on: the same elevation tiles terrain already reads.
   */
  const [reliefFor, setReliefFor] = useState<{ key: string; relief: Relief | null } | null>(null)
  const reliefKey = venue === null ? null : `${venue.lat.toFixed(3)},${venue.lon.toFixed(3)}`
  const wantRelief = showTerrain || card.kind === 'layers'
  useEffect(() => {
    if (!wantRelief || venue === null || reliefKey === null || reliefFor?.key === reliefKey) return
    let live = true
    void reliefAround(venue).then((relief) => {
      if (live) setReliefFor({ key: reliefKey, relief })
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantRelief, reliefKey])
  const relief = reliefFor !== null && reliefFor.key === reliefKey ? reliefFor.relief : null
  /* What stands round the venue, for the Day sheet to name what the sun goes behind (src/core/horizonBlocker.ts). */
  const dayAround = useMemo(
    () => ({ buildings: (buildingList ?? []).map((b) => ({ ring: b.ring, heightM: b.height.metres })), trees: [], reliefM: relief?.metres ?? null }),
    [buildingList, relief],
  )
  const flatHere = relief !== null && relief.metres < FLAT_M

  /*
   * EVERY CHIP OPENS ITS PAGE (field test, 30 Oct; docs/navigation.md): Wind
   * the Wind page, Cloud Sky › Sky fire, Tide Water › Tides, Golden Sky ›
   * Now. They opened small cards in the sheet, one tap short of the page.
   */
  const openChip = useCallback(
    (kind: Chip['kind']) => {
      /* SIMPLE-8d-1c, 2 / 8d-1d, 2: on the plan map a chip is read-only: it opens the Weather map on its layer, the Sun, moon, night page (Sunrise) or the Tide page, never a layer here; Back is the plan's (src/lib/planChips.ts planChipDoor). */
      if (PLAN_CHIP_DOORS && planner && (kind === 'golden' || kind === 'wind' || kind === 'cloud' || kind === 'tide')) {
        const door = planChipDoor(kind)
        if (door.to === 'tides') setPage('tides')
        else if (door.to === 'sunmoon') {
          setSkyTab('now')
          setCard({ kind: 'sky' } as SheetCard)
          raiseToHalf()
        }
        else {
          openWeatherMap(door.layer)
          fromPlanChip.current = true
        }
        return
      }
      if (kind === 'tide') setPage('tides')
      else if (kind === 'wind') {
        if (WIND_PAGE_OLD_FIRST) setPage('wind')
        else openWind('map')
      }
      /* Batch Pages, Section 3: the Cloud chip opens the Sky page (src/components/SkyPage.tsx); Golden the sheet's sun, moon and night (no tabs any more). */
      else if (kind === 'cloud') window.dispatchEvent(new CustomEvent(OPEN_SKY_EVENT))
      else if (kind === 'golden') {
        if (card.kind === 'sky' && skyTab === 'now') setCard(HOME)
        else {
          setSkyTab('now')
          setCard({ kind: 'sky' } as SheetCard)
          raiseToHalf()
        }
      } else openCard(kind)
    },
    [openCard, card.kind, skyTab, raiseToHalf, openWind, openWeatherMap, planner],
  )
  const clock = useCallback(
    (at: Date | null) =>
      at === null || venueWindow === null ? null : formatClock(at, venueWindow.timeZone),
    [venueWindow],
  )

  /*
   * THE FOUR CHIPS. The rule is in docs/chips.md and the surface audit holds
   * the count: a chip earns its place only if its value could make you not
   * go. Every value carries its unit, and a value that is not known is a
   * dash rather than a zero.
   */
  /* The nearest station's report, for the one sky word (src/core/skyWord.ts) while the bar is at now. */
  const stationObs = useStationObs(venue)
  /* Batch NOW, Section 4: at night the line through the pin is the moon's while it is up, else none; by day the sun's. */
  const nightAxis = useMemo(() => {
    if (sun === null || sun.altitude >= 0) return undefined
    if (venue === null || scrubbedAt === null) return null
    const m = getMoonArc(scrubbedAt, venue.lat, venue.lon)
    return m.altitude > 0 ? m.azimuth : null
  }, [sun, venue, scrubbedAt])
  const windHeadline = useMemo(() => {
    const now = new Date()
    /* Only at now: a scrubbed hour is the models' own. */
    if (!windMode || venue === null || scrubbedAt === null || Math.abs(scrubbedAt.getTime() - now.getTime()) >= 3_600_000 || briefWx === null || briefWx.key !== `${venue.lat.toFixed(2)},${venue.lon.toFixed(2)}`) return null
    return windNowAt(briefWx.wx, now, stationObs)
  }, [windMode, venue, scrubbedAt, briefWx, stationObs])
  /* Batch 3D, Section 4.1: the same one wind now, at any hour on the bar, for the marker's readout and its hour list to stand on for the hour that holds now. */
  const windAnchor = useMemo(() => {
    const now = new Date()
    if (!windMode || venue === null || briefWx === null || briefWx.key !== `${venue.lat.toFixed(2)},${venue.lon.toFixed(2)}`) return null
    const w = windNowAt(briefWx.wx, now, stationObs)
    return w === null ? null : { at: now, wind: w }
  }, [windMode, venue, briefWx, stationObs])
  const chips: Chip[] = useMemo(() => {
    /* The next golden light from the time on the bar, morning or evening (src/core/goldenNext.ts). */
    const goldenLeft =
      venue === null || scrubbedAt === null
        ? null
        : goldenNext((t) => getPosition(t, venue.lat, venue.lon).altitude, scrubbedAt)
    const atNow = scrubbedAt === null || Math.abs(scrubbedAt.getTime() - Date.now()) <= AT_NOW_MS
    /*
     * ONE WIND NUMBER (SIMPLE-8b, 1.2): at now, the home's wind (src/lib/windNow.ts
     * windAt: the briefing's hour, leaned to the same station), so the chip and
     * the home's Wind tile say one number; another hour on the bar, the forecast's.
     */
    const homeWind = atNow && venue !== null && briefWx !== null && briefWx.key === `${venue.lat.toFixed(2)},${venue.lon.toFixed(2)}` ? chipWindNow(briefWx.wx, new Date(), stationObs) : null
    const groundWind = homeWind?.mps ?? wind?.speedMps ?? null
    const windFrom = homeWind !== null ? homeWind.fromDeg : (wind?.fromDegrees ?? null)
    const overRated =
      ratedWindMps !== null && groundWind !== null && groundWind > ratedWindMps
    /* LOW cloud: the layer that takes the sun away. The card shows all three. */
    const cloudPct = venueCloud?.low ?? null
    /* All three on the chip now (29 Oct): low, mid, high, and whether the models are far apart on low. */
    const layers = venueCloud === null ? null : { low: venueCloud.low, mid: venueCloud.mid, high: venueCloud.high }
    const splitHour = scrubbedAt === null || modelLows === null ? -1 : modelLows.hours.indexOf(nearestHour(scrubbedAt))
    const split = splitHour >= 0 && modelsSplit(modelLows?.lows[splitHour] ?? [])
    /* A saved forecast carries its age onto the chip; a live one carries nothing. */
    const age = forecast.kind === 'saved' ? forecastAge(forecast.fetchedAt, new Date()) : null

    /*
     * Batch Polish 2, Section 1: the stat strip. One line a cell, every one
     * at the time on the bar; the station's report is the Sky page's (it is
     * a reading of now, and the strip follows the bar).
     */
    const tz = venueWindow?.timeZone ?? null
    const sunAlt = venue === null || scrubbedAt === null ? null : getPosition(scrubbedAt, venue.lat, venue.lon).altitude
    const golden = goldenChip(goldenLeft)
    const sunHidden = venue !== null && scrubbedAt !== null && sunHiddenAt(venue, scrubbedAt, venueCloud?.low ?? null, venueCloud?.mid ?? null)
    const facing = windFacing !== null && windFacing.key === windSpotKey ? windFacing.deg : null
    const side = windFrom === null || facing === null ? null : windToBeach(windFrom, facing)
    const sunUp = (sunAlt ?? -1) > -0.8
    /* Batch CORE, Section 4.1: at now, the home's word for this spot (src/lib/skyWordNow.ts), else now's one sky word from the same rule (SIMPLE-8, src/lib/skyNowHere.ts); its own reading for other hours. */
    /* SIMPLE-8d-1c, 2: at now, first the home's own selector on the same briefing hours (src/lib/planChips.ts chipSkyNow); 11 Dec the layers-only word said "Overcast" beside the home's "Partly cloudy". */
    const briefHere = venue !== null && briefWx !== null && briefWx.key === `${venue.lat.toFixed(2)},${venue.lon.toFixed(2)}` ? briefWx.wx : null
    const sky = atNow && venue !== null ? ((briefHere === null ? null : chipSkyNow(venue, briefHere, stationObs, new Date())) ?? skyWordNowFor(venue) ?? skyNowFromLayers(venue, null, layers, stationObs, new Date())?.word ?? null) : (skyCondition({ code: null, layers, day: sunUp, station: null })?.word ?? null)
    const turn = tideCell(nextTurn, tz)
    return [
      /* SIMPLE-8d-1c, 2: on the plan map the first chip is the next sunrise (read-only, src/lib/planChips.ts); the map's is the light.
         SIMPLE-8d-1b 3.2: the light keeps the sky call's "sun behind cloud" (src/lib/useSkyCalls.ts sunHiddenAt), the home's own. */
      planner && momentChip !== null
        ? { kind: 'golden' as const, label: 'PLAN', value: momentChip.value, spoken: `The plan: ${momentChip.spoken}` }
        : planner
        ? { kind: 'golden' as const, label: 'SUNRISE', value: venue === null ? null : sunriseChipValue(new Date(), venue.lat, venue.lon, tz), spoken: `Sunrise: ${(venue === null ? null : sunriseChipValue(new Date(), venue.lat, venue.lon, tz)) ?? 'not known'}` }
        : { ...golden, label: 'LIGHT', value: lightCell(goldenLeft, scrubbedAt, sunAlt, tz, undefined, sunHidden), spoken: `Light: ${lightCell(goldenLeft, scrubbedAt, sunAlt, tz, undefined, sunHidden) ?? 'not known'}` },
      {
        kind: 'wind',
        label: 'WIND',
        /* "6 kt WSW", the speed and where it is from; the dot says offshore, cross or onshore at this beach. */
        value: groundWind === null ? null : `${formatWind(groundWind, units.wind)}${windFrom === null ? '' : ` ${compass(windFrom)}`}`,
        ...(side === null ? {} : { mark: side }),
        spoken: groundWind === null ? 'Wind: not known' : `Wind ${formatWind(groundWind, units.wind)}${windFrom === null ? '' : ` from the ${compass(windFrom)}`}${side === null ? '' : `, ${side === 'cross' ? 'cross-shore' : side}`}`,
        urgent: overRated,
        age: groundWind === null ? null : age,
      },
      {
        kind: 'cloud' as const,
        label: 'SKY',
        value: sky,
        spoken: layers === null ? 'Sky: not known' : `Sky: ${sky ?? 'not known'}. Cloud ${layersLine(layers)}${split ? ', models split' : ''}`,
        age: cloudPct === null ? null : age,
      },
      /* Inland, no tide anywhere (30 Oct): the cell goes with Water. */
      ...(!groups.water && place === 'inland' ? [] : [{
        kind: 'tide' as const,
        /* The next turn after the time on the bar, high or low, and which way the water is going until then. */
        label: 'TIDE',
        value: turn?.text ?? null,
        ...(turn === null ? {} : { mark: turn.going, shared: turn.shared }),
        spoken: turn === null ? 'Tide: not known' : `Tide ${turn.going}, ${nextTurn?.kind} at ${clock(nextTurn?.at ?? null) ?? ''}${tide.status === 'ok' ? `, ${stationLabel(tide.station)} station` : ''}`,
      }]),
    ]
  }, [venue, venueWindow, scrubbedAt, wind, ratedWindMps, nextTurn, venueCloud, forecast, units, clock, modelLows, groups.water, place, windFacing, windSpotKey, stationObs, briefWx, planner, tide, momentChip])

  /*
   * WHICH GOES BAND THE SKY LAYER PAINTS, from the sun's altitude: visible
   * light has nothing to show after dark, and the infrared band does.
   */
  const skyBand = goesBandFor(sun?.altitude ?? -90)

  /* "at 7:36 AM Wed" on the strip while the bar is away from now; the venue's zone after it when it is not this phone's. */
  const stripNow = useNow(60_000)
  const zoneShort = venueWindow?.timeZoneShort ?? ''
  const stripAt = stripWhen(scrubbedAt, stripNow, venueWindow?.timeZone ?? null)
  const stripLine = stripAt === null ? (zoneShort === '' ? null : `${zoneShort} times`) : `${stripAt}${zoneShort === '' ? '' : ` ${zoneShort}`}`

  /*
   * BATCH DRONE, SECTION 3: ONE MARKER AND ONE TIMELINE BAR.
   *
   * The marker is where the layer is read: the spot, until the map is held
   * somewhere else (the long press means "move the marker" while a layer's
   * bar is up; measure otherwise, docs/gestures.md). "◎ back to spot" puts it
   * back, and a new spot does too. It is a point on this phone only: the
   * forecasts it asks for are rounded to 2 decimals like every other.
   */
  const [markerAt, setMarkerAt] = useState<LatLon | null>(null)
  useEffect(() => setMarkerAt(null), [venue?.lat, venue?.lon])
  const marker = markerAt ?? venue
  const timelineLayer: TimelineLayer | null = threeD ? null : weatherLayer === 'wind' || weatherLayer === 'clouds' || weatherLayer === 'tide' ? weatherLayer : null
  const timelineUp = timelineLayer !== null && (card.kind === HOME.kind || card.kind === 'wxlayer') && venueWindow !== null && scrubbedAt !== null
  /* Batch SIMPLE-2, Section 5: the wind view lasts while one of its bar's layers is on in 2D; Layers off (or the tide) ends it. */
  const radarBarUp = weatherLayer === 'radar' && !threeD && (card.kind === HOME.kind || card.kind === 'wxlayer')
  const windViewOn = windView !== null && !threeD && (weatherLayer === 'wind' || weatherLayer === 'radar' || weatherLayer === 'clouds')
  const leaveWind = () => {
    setWmapOff(false)
    setWindView(null)
    allLayersOff()
    setMarkerAt(null)
    /* SIMPLE-8d-1d, 2: from a plan-map chip, Back is the plan as it was left (the ask and its positions are App's, untouched). */
    if (fromPlanChip.current) {
      fromPlanChip.current = false
      setMapFrom(null)
      setPage(null)
      /* SIMPLE-8d-1e 4: and framed as Done landed it, every position and the aim (src/core/planFrame.ts), not where the Weather map left the camera. */
      const framed = planFramePoints(plan.map((p) => p.position), venue)
      if (framed.length > 0) window.setTimeout(() => handle.current?.fitAll(framed), 60)
      return
    }
    /* Addendum 4, E3: opened from a Surf · Tide · Wind · Buoys page's map, Back is that page again (src/lib/mapBack.ts). */
    const to = mapBack(mapFrom)
    setMapFrom(null)
    if (to.kind === 'page') {
      setPage(to.page)
      return
    }
    setPage(null)
    onHome?.()
  }
  /* The time a drag began, while it lasts: the map holds its frames for it (no refetch while scrubbing). */
  const [scrubHeld, setScrubHeld] = useState<Date | null>(null)
  const tz = venueWindow?.timeZone ?? 'UTC'
  const barDay = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).format(stripNow)
  const span = useMemo(() => barSpan(new Date(), tz), [tz, barDay]) // eslint-disable-line react-hooks/exhaustive-deps
  const windHours = useMemo<WindHour[]>(() => {
    if (windStrip === null) return []
    const mps = onBar(windStrip.mps, windStrip.from, span)
    const gust = onBar(windStrip.gust, windStrip.from, span)
    const dir = onBar(windStrip.fromDeg, windStrip.from, span)
    return mps.map((v, i) => ({ mps: v, gustMps: gust[i], fromDeg: dir[i] }))
  }, [windStrip, span])
  const briefHours = useBriefHours(marker, timelineLayer === 'clouds')
  /* Batch FIX 2.5: radar's bar carries the chance of rain at the spot, the past 2 h and the next 24, from the same briefing answer (no new request). */
  const radarUp = weatherLayer === 'radar' && !threeD
  /* Batch SIMPLE-4, Section 2.2: the radar's frames, each with its own time, and which of them the map holds for the view (MapView's preload). */
  const radarFrameList = useRadarFrames(radarUp)
  radarListNow.current = radarFrameList
  /* H8: what the map draws and the chip says: the newest scan while held there, else the frame asked for. */
  const radarShown = shownRadarAt(radarFrameList, radarAt, radarLatest)
  const [radarReady, setRadarReady] = useState<boolean[]>([])
  /*
   * THE ADDRESS IS THE SCREEN (Batch SIMPLE-5, B3.1; src/core/weatherMapRoute.ts).
   * While the Weather map is up the address says its layer and time
   * (?layer=radar&t=now): entering pushes an entry, switching layers or
   * times replaces it, leaving takes it off. Back (the arrow, the phone's
   * gesture or button) pops that entry and the map leaves the way it came;
   * an address that names a layer opens the map on it. The layer used last
   * is kept on the phone for the Map button.
   */
  /*
   * Not windViewOn: the 3D view over the Weather map is a look at the same place, not a way out of the map. With
   * 3D in it, the address went (history.back()) and Back landed on whatever was before the map: in the gate's
   * overflow walk a /settings left in the address, which opened Settings under the 3D view (5 Dec).
   */
  const routeLayer: WeatherMapLayer | null = windView !== null && (weatherLayer === 'wind' || weatherLayer === 'radar' || weatherLayer === 'clouds') ? weatherLayer : null
  /* Now: the radar on its newest scan (the service's latest, whatever the clock), the bar within half an hour of now. */
  const newestScan = radarFrameList === null || radarFrameList.length === 0 ? null : radarFrameList[newestIndex(radarFrameList)].at.getTime()
  const routeT: 'now' | number =
    routeLayer === 'radar'
      ? radarAt === null || radarLatest || newestScan === null || Math.abs(radarAt.getTime() - newestScan) < 60_000 || Math.abs(radarAt.getTime() - Date.now()) < 15 * 60_000
        ? 'now'
        : Math.round(radarAt.getTime() / 60_000) * 60_000
      : scrubbedAt === null || Math.abs(scrubbedAt.getTime() - Date.now()) < 30 * 60_000
        ? 'now'
        : Math.round(scrubbedAt.getTime() / 600_000) * 600_000
  useEffect(() => {
    if (typeof window === 'undefined') return
    const here = () => window.location.pathname
    const cur = parseWeatherMapRoute(window.location.search)
    if (routeLayer === null) {
      if (cur === null) return
      /* The layer went another way (Off on the bar, the home over it): the entry goes, and the Back that takes it is not the shooter's. */
      if ((window.history.state as { wmap?: boolean } | null)?.wmap === true) {
        ownBack.current = true
        cancelUrlWrite()
        window.history.back()
      } else replaceUrlNow(here() + weatherMapSearch(window.location.search, null) + window.location.hash, window.history.state)
      return
    }
    const next = { layer: routeLayer, t: routeT }
    const url = here() + weatherMapSearch(window.location.search, next) + window.location.hash
    /*
     * SIMPLE-8d-0, 1: the time moves in 10-min slots, so a drag or Play across 3 days wrote here on every
     * slot and Safari threw "replaceState() more than 100 times per 10 seconds" through the Planner. The
     * entry is pushed once (real navigation); every change after it is one trailing, debounced replace
     * (src/lib/urlWrite.ts), skipped when the address already says it. Asked even when the address
     * matches: the latest ask replaces a waiting one, so a drag that comes back writes nothing.
     */
    if (cur === null) pushUrl(url, { wmap: true })
    else replaceUrl(url)
    try {
      localStorage.setItem(LAST_LAYER_KEY, routeLayer)
    } catch {
      /* private mode: the Map button opens the plain map */
    }
  }, [routeLayer, routeT])
  const ownBack = useRef(false)
  const leaveNow = useRef(leaveWind)
  leaveNow.current = leaveWind
  const coveredNow = useRef(covered)
  coveredNow.current = covered
  useEffect(() => {
    const onPop = () => {
      /* SIMPLE-8d-0, 1: a replace still waiting belonged to the entry just left. */
      cancelUrlWrite()
      const r = parseWeatherMapRoute(window.location.search)
      if (ownBack.current) {
        ownBack.current = false
        return
      }
      if (r === null) {
        if (windViewNow.current !== null) leaveNow.current()
      } else if (!coveredNow.current) restoreWeatherMap(r)
    }
    window.addEventListener('popstate', onPop)
    /* Opened at an address that names a layer: the map on it. */
    const first = parseWeatherMapRoute(window.location.search)
    const t = first === null || coveredNow.current ? 0 : window.setTimeout(() => restoreWeatherMap(first), 0)
    return () => {
      window.removeEventListener('popstate', onPop)
      clearTimeout(t)
    }
  }, [restoreWeatherMap])
  /*
   * G7: HELD AT NOW. The bar is a fraction of the shoot window, so the opening's
   * instant moves when the window changes or arrives after the map opened; while
   * nobody has moved the time, the map goes back to now.
   */
  const windowKey = venueWindow === null ? null : `${venueWindow.start.getTime()}-${venueWindow.end.getTime()}`
  useEffect(() => {
    if (routeLayer === null || venueWindow === null) return
    if (!backToNowPinned(pinNow.current, scrubbedAt?.getTime() ?? null, Date.now())) return
    scrubTo(new Date())
    pinNow.current = true
  }, [routeLayer, windowKey]) // eslint-disable-line react-hooks/exhaustive-deps
  /* The arrow: back through the entry the map pushed, so the arrow and the phone's Back are one path. */
  const leaveWeatherMap = () => {
    cancelUrlWrite()
    if ((window.history.state as { wmap?: boolean } | null)?.wmap === true && parseWeatherMapRoute(window.location.search) !== null) window.history.back()
    else leaveWind()
  }
  /* B3.8: which layer, for the audits, beside the map's own word (data-weather-layer). */
  const weatherMapOn = routeLayer !== null
  const rainHours = useBriefHours(venue, radarUp)
  const rainStrip = useMemo(() => {
    if (!radarUp || rainHours === null) return null
    const { span: s, nowX } = rainSpan(stripNow)
    return { values: hoursOnBar(rainHours, 'precipitation_probability', s), span: s, nowX }
  }, [radarUp, rainHours, stripNow])
  const cloudHours = useMemo(() => hoursOnBar(briefHours, 'cloud_cover', span), [briefHours, span])
  /* SIMPLE-8, 1.5: the layers by the same hours, so the bar's header says the readout's words for a high-only hour. */
  const cloudLayerHours = useMemo(() => [hoursOnBar(briefHours, 'cloud_cover_low', span), hoursOnBar(briefHours, 'cloud_cover_mid', span), hoursOnBar(briefHours, 'cloud_cover_high', span)] as const, [briefHours, span])
  const tideWeek = useTideWeek(tide.status === 'ok' ? tide.station.id : null, span, timelineLayer === 'tide')
  const tideProblem =
    tide.status === 'no-station' || tide.status === 'unavailable' || tideWaited(tide) ? tideNoneWords(tide, { waiting: '' }) : (tideWeek?.problem ?? null)
  /* The marker's readout for clouds and tide (the wind layer writes its own from the same point). */
  const markerLines = useMemo<string[]>(() => {
    if (scrubbedAt === null) return []
    if (timelineLayer === 'clouds') {
      const pct = briefHours === null ? null : hourlyAt(briefHours, 'cloud_cover', scrubbedAt)
      const layers = briefHours === null ? null : (['low', 'mid', 'high'] as const).map((k) => hourlyAt(briefHours, `cloud_cover_${k}`, scrubbedAt))
      /* Batch SIMPLE-7, S2.11: high cloud only is "Thin high cloud · sky shows through", never "100% cloud" (src/core/markerReadout.ts cloudLines). */
      return cloudLines(pct, layers === null ? null : [layers[0], layers[1], layers[2]])
    }
    if (timelineLayer === 'tide') {
      if (tideWeek === null || tideWeek.curve.length === 0) return [tideProblem ?? 'Reading the tide…']
      const st = tideStateAt(tideWeek.curve, tideWeek.extremes, scrubbedAt)
      return tideLines(st?.feet ?? null, st?.direction ?? null, st?.next == null ? null : { kind: st.next.kind, feet: st.next.feet, at: formatClock(st.next.at, tz) })
    }
    return []
  }, [timelineLayer, scrubbedAt, briefHours, tideWeek, tideProblem, tz])
  /* The chip under the top bar, in plain words (Batch SIMPLE-5, B3.6: "Wind at ground level", "Rain radar · 5:20 PM"); "Tide · Lynnhaven Inlet station". The wind's model sits under More. */
  const layerSource =
    timelineLayer === 'wind' || timelineLayer === 'clouds' || (weatherLayer === 'radar' && !threeD)
      ? weatherChipText(weatherLayer === 'radar' ? 'radar' : timelineLayer === 'wind' ? 'wind' : 'clouds', { windFt: windLayerFt, at: weatherLayer === 'radar' ? radarShown : scrubbedAt, timeZone: venueWindow?.timeZone ?? null })
      : timelineLayer === 'tide'
        ? tide.status === 'ok'
          ? `Tide · ${stationLabel(tide.station)} station`
          : 'Tide'
        : timelineLayer === 'clouds'
          ? 'Clouds · cover by the hour'
          : null
  /* "Hold anywhere to move the marker", for 4 s after a layer comes up (ux-rules 2). */
  const [holdHint, setHoldHint] = useState(false)
  useEffect(() => {
    if (timelineLayer === null) return
    setHoldHint(true)
    const t = setTimeout(() => setHoldHint(false), 4000)
    return () => clearTimeout(t)
  }, [timelineLayer])
  const markerMoved = markerAt !== null

  /*
   * THE WEATHER MAP, MAP FIRST (Batch SIMPLE-8c, Sections 1-4; boards
   * docs/mockups/map3r.png, map3w.png, map3x.png). Behind WEATHER_MAP_V3
   * (src/core/weatherMapV3.ts): the chip row in the top bar, one card at the
   * bottom, the answer bubble on the marker. The old bar, its day chips and
   * hour strip, the radar legend in the sheet and the readout card are the
   * flag off, kept.
   */
  const v3On = WEATHER_MAP_V3 && weatherMapOn && windView === 'map' && !threeD
  /* SIMPLE-8d-2, 1: the Weather map with Off picked: its chips and its look, no layer, no card. */
  const v3OffOn = WEATHER_MAP_V3 && wmapOff && windView === 'map' && !threeD && weatherLayer === 'off'
  const v3Shell = v3On || v3OffOn
  const chipLayer: MapLayer = routeLayer ?? 'wind'
  /* Rain on 24 h or 3 days: the model's rain, blue, from the clouds' own grid; the radar steps aside. */
  const rainForecastOn = v3On && weatherLayer === 'radar' && mapRange !== 'live'
  const radarLiveOn = v3On && weatherLayer === 'radar' && mapRange === 'live'
  const v3Span = useMemo(() => rangeSpan(mapRange, Math.floor(stripNow.getTime() / 60_000) * 60_000, tz), [mapRange, stripNow, tz])
  const v3At = radarLiveOn ? (radarShown?.getTime() ?? null) : (scrubbedAt?.getTime() ?? null)
  const v3Stops = useMemo(() => (radarLiveOn && radarFrameList !== null ? radarFrameList.map((f) => f.at.getTime()).filter((t) => t >= v3Span.from - 600_000 && t <= v3Span.to + 600_000) : null), [radarLiveOn, radarFrameList, v3Span])
  /* The frame on show: its own kind from the list; before the list has come, a scan time already past is a scan. */
  const v3Frame = !radarLiveOn || radarShown === null ? null : (radarFrameList?.find((f) => f.at.getTime() === radarShown.getTime())?.kind ?? (radarShown.getTime() <= Date.now() ? 'radar' : 'nowcast'))
  /* SIMPLE-8d-2c, 5.3: under zoom 4 the Clouds layer is the world's mosaic (GMGSI, hourly), its hour the newest published at or before the frame (src/core/gmgsi.ts). */
  const gmgsiTimesList = useGmgsiTimes(satelliteDrawn(showSky, skyLayer, sky.frameAt))
  const gmgsiAt = useMemo(() => (sky.frameAt === null || gmgsiTimesList === null ? null : gmgsiFrame(sky.frameAt, gmgsiTimesList)), [sky.frameAt, gmgsiTimesList])
  const cloudSrc = cloudSource(mapZoom)
  const v3Tag = sourceTag({
    layer: chipLayer,
    range: mapRange,
    radarFrame: v3Frame,
    /* The wind's number at now leaned to the spot's station (the one wind now): real data. */
    stationNow: windHeadline !== null && stationObs !== null && v3At !== null && Math.abs(v3At - Date.now()) <= NOW_SLACK_MS,
    satellite: sky.source.kind === 'satellite' && sky.frameAt !== null && (cloudSrc === 'goes' || gmgsiAt !== null),
    satelliteAt: cloudSrc === 'gmgsi' ? gmgsiAt : sky.frameAt,
    satelliteWord: CLOUD_SOURCE_WORD[cloudSrc],
    timeZone: tz,
    /* SIMPLE-8d-2, 2: days 4-7 say "less sure". */
    lessSure: v3At !== null && lessSure(v3At, stripNow.getTime()),
  })
  /*
   * The grid under Rain: its rain (blue) on 24 h, 3 days and 7 days, the clouds' own request. On Live it is
   * still asked (the hour that holds now, so 24 h opens drawn) but nothing is drawn under the radar (SIMPLE-8d-2b, 1: the cloud
   * glow under the rain is gone, on every range).
   */
  const rainGridOn = v3On && weatherLayer === 'radar'
  /* SIMPLE-8d-2i, 7: the forecast rain's grid covers the view plus a 25% margin (src/core/rainGridSpan.ts), so its faded edge is off screen. */
  const rainBox = useMemo(() => (venue === null ? null : rainGridSpan(viewBounds, venue)), [viewBounds, venue?.lat, venue?.lon]) // eslint-disable-line react-hooks/exhaustive-deps
  const rainBoxKey = rainBox === null ? null : `${rainBox.centre.lat},${rainBox.centre.lon},${rainBox.halfSpanMeters}`
  const rainBoxKept = useMemo(() => rainBox, [rainBoxKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const { cells: rainCells, failed: rainGridFailed } = useRainGridState(venue, rainGridOn ? (rainForecastOn ? scrubbedAt : stripNow) : null, venueWindow?.timeZone ?? null, rainGridOn, rainBoxKept)
  const underRain = useMemo(() => (!rainGridOn || rainCells === null || !rainForecastOn ? null : rainCells), [rainGridOn, rainForecastOn, rainCells])
  /* Live rain: the home's own reading (the same radar, stations and nowcast as its rain banner), at the marker. */
  const liveRain = useFogRain(radarLiveOn ? marker : null, stripNow, tz, { radar: layerNow?.radar ?? null })
  const inches = units.distance === 'ft'
  const bubbleLines = useMemo<string[]>(() => {
    if (!v3On || v3At === null || marker === null) return []
    if (weatherLayer === 'radar') {
      if (mapRange === 'live') return [...liveRainBubble(liveRain.rain, v3At, Date.now(), tz, inches)]
      /* SIMPLE-8d-0, 3b: the bubble reads the very cells the layer draws (underRain); a failed grid says so. */
      return [...forecastRainBubbleOr(rainCells === null ? null : rainCells.map((c) => ({ at: c.at, rain: c.rain ?? null })), rainGridFailed, marker, dayHour(v3At, tz, stripNow.getTime()), inches)]
    }
    if (weatherLayer === 'clouds') {
      const at = new Date(v3At)
      const read = (k: string) => (briefHours === null ? null : hourlyAt(briefHours, k, at))
      const day = getPosition(at, marker.lat, marker.lon).altitude > 0
      return [...cloudBubble(read('cloud_cover'), read('cloud_cover_low'), read('cloud_cover_mid'), read('cloud_cover_high'), day)]
    }
    return []
  }, [v3On, v3At, marker, weatherLayer, mapRange, liveRain.rain, rainCells, rainGridFailed, tz, inches, briefHours, stripNow])
  /*
   * The bubble's door: the layer's own page (1.4). Wind's is the one Wind page,
   * Charts over the map (SIMPLE-8, 4.12; "Charts stays on the Wind page"), its
   * Map the map again; Rain's the Weather page; Clouds' the Sky page.
   */
  const openBubble = useCallback(() => {
    if (routeLayer === 'wind') setWindView('charts')
    else window.dispatchEvent(new CustomEvent(routeLayer === 'radar' ? OPEN_WEATHER_EVENT : OPEN_SKY_EVENT))
  }, [routeLayer])
  /* The slider and Play: the radar's frames live, the forecast's hours otherwise. */
  const onV3At = (ms: number) => {
    if (radarLiveOn) {
      const at = new Date(ms)
      setRadarLatest(isNewestScan(radarListNow.current, at))
      setRadarAt(at)
      return
    }
    /* SIMPLE-8d-2, 2: days 4-7 are 3-hourly: the slider holds a time there to its 3-hour slot. */
    scrubTo(new Date(mapRange === '7d' ? weekSnap(ms, Date.now()) : ms))
  }
  const onV3Range = (r: MapRange) => {
    if (r === mapRange) return
    const next = rangeSpan(r, Date.now(), tz)
    setMapRange(r)
    if (weatherLayer === 'radar' && r === 'live') {
      setRadarLatest(true)
      return
    }
    scrubTo(new Date(clampTo(next, v3At ?? Date.now())))
  }
  /* A chip keeps the time on show (5), held to the range. */
  const pickV3 = (l: MapLayer) => {
    if (l === chipLayer && !v3OffOn) return
    setWmapOff(false)
    const keep = v3At === null ? null : clampTo(v3Span, v3At)
    keepAt.current = keep
    keepRadar.current = l === 'radar' && mapRange === 'live' && keep !== null && Math.abs(keep - Date.now()) > NOW_SLACK_MS ? keep : null
    pickWeather(l)
    if (keep === null) return
    if (l === 'radar' && mapRange === 'live') {
      if (keepRadar.current !== null) {
        setRadarLatest(false)
        setRadarAt(new Date(keep))
      }
      return
    }
    scrubTo(new Date(keep))
    if (l !== 'wind') keepAt.current = null
  }
  /* 1.6: "Hold anywhere to move the marker", a first-use tip; × or a hold puts it away for good. */
  const [tipOpen, setTipOpen] = useState(() => !holdTipSeen())
  const closeTip = () => {
    setTipOpen(false)
    markHoldTipSeen()
  }
  /* Offline (5): the card says how old the picture is, "as of 2:10 PM". */
  const v3AsOf = useMemo(() => {
    if (!v3On || online) return null
    const saved = weatherLayer === 'radar' && mapRange === 'live' ? (radarShown?.getTime() ?? null) : venue === null ? null : weatherFetchedAt(briefWindUrl(venue))
    return saved === null ? '—' : formatClock(new Date(saved), tz)
  }, [v3On, online, weatherLayer, mapRange, radarShown, venue, tz])
  /*
   * ONE BANNER OVER THE MAP (Batch FIX 2.2, src/lib/nearMe.ts mapBanner): the
   * status line's lines that must show (where you are, no signal, the weather
   * service) and the ones that can wait (the backup nudge, special light now),
   * told to App, which holds the "Near you" card, with whether a layer's bar
   * is up (then neither shows: the layer is the map).
   */
  const hardStatus = locateNote ?? offlineStatus ?? weatherBusy
  /*
   * SIMPLE-8d-1b, 2: the night state, one line on the shoot card: "Sun's
   * down · next light 7:07a" (src/core/afterDark.ts). Not the map's status
   * line: a line there pushed the chip strip 9 px over the rail (surface
   * audit, dry run 2).
   */
  const nightWords = useMemo(() => {
    const tz = venueWindow?.timeZone ?? null
    if (sun === null || venue === null || scrubbedAt === null || tz === null || sun.altitude > LIGHT_OVER_DEG) return null
    const light = nextLight(scrubbedAt, venue.lat, venue.lon, tz)
    return light === null ? null : nightLine(light, tz)
  }, [sun, venue, scrubbedAt, venueWindow])
  const softStatus = (backupReminder == null ? null : backupReminder.line) ?? specialStatus
  const bannerLayerUp = timelineUp || (weatherLayer === 'radar' && !threeD)
  useEffect(() => {
    onBannerRoom?.({ layerUp: bannerLayerUp, hardStatus: hardStatus !== null, softStatus: softStatus !== null, centre: mapCentre })
  }, [onBannerRoom, bannerLayerUp, hardStatus, softStatus, mapCentre])
  const onTimelinePick = (p: TimelinePick) => {
    if (p !== 'off') return pickWeather(p)
    /* SIMPLE-8d-2, 1: on the Weather map, Off stays on this map (v3OffOn). */
    if (v3On) setWmapOff(true)
    /* B3.2: Off on the bar is the plain map next time too (the Map button). */
    try {
      localStorage.setItem(LAST_LAYER_KEY, 'off')
    } catch {
      /* private mode */
    }
    allLayersOff()
  }

  const weatherCommon = {
    at: scrubbedAt,
    timeZone: venueWindow?.timeZone ?? null,
    timeZoneAbbr: venueWindow?.timeZoneShort ?? null,
    wind,
    levels: windLevels,
    past: windPast,
    gustMps,
    windAt,
    windHeight,
    ratedWindMps,
    ratedWindSource,
    tide,
    tideNow,
    tideExtremes,
    cloud: venueCloud,
    forecast,
    forecastReason,
    units,
  }

  /*
   * HOME: THE SHOOT. The window, and the positions as thumbnails in a row
   * with a + at the end. Not a list of rows -- a shoot is a handful of places
   * you are going to stand, and a row of pictures is how that reads.
   */
  /*
   * SAVE FOR OFFLINE, AND THE SAVED AREAS: the map's, not the planner's. On
   * the shoot card as before, and on the map's own sheet (Batch SIMPLE-2,
   * Section 0), so nobody has to plan a shoot to keep a place for no signal.
   */
  const offlineCards = (
    <>
      <VenuePackCard
        centre={venue}
        name={venueNameLine}
        shootAt={venueWindow?.start ?? null}
        timeZone={venueWindow?.timeZone ?? null}
        online={online}
      />
      <OfflineAreas
        packed={packTick >= 0 && packFor(venue) !== null}
        venueCache={venueCache}
        getView={getView}
        venueName={venueNameLine}
        online={online}
      />
    </>
  )

  /*
   * SIMPLE-8d-1b, 2: ONE SAVE-OFFLINE ROW on the plan sheet. The shoot card
   * showed the Save for offline box and then "This venue is saved for offline
   * · Take this area offline · Saved on this phone 6 areas": the same thing
   * twice. Now one row; the saved areas are under its Manage.
   */
  const [offlineManage, setOfflineManage] = useState(false)
  const planOfflineRow = (
    <>
      <VenuePackCard
        centre={venue}
        name={venueNameLine}
        shootAt={venueWindow?.start ?? null}
        timeZone={venueWindow?.timeZone ?? null}
        online={online}
        manage={{ open: offlineManage, onToggle: () => setOfflineManage((v) => !v) }}
      />
      {offlineManage ? (
        <OfflineAreas
          packed={packTick >= 0 && packFor(venue) !== null}
          venueCache={venueCache}
          getView={getView}
          venueName={venueNameLine}
          online={online}
        />
      ) : null}
    </>
  )

  const shootCard = (
    <div className="shootc">
      <div className="shootc__head">
        {/*
          * THE SAME NAME AS THE TOP BAR. This carried the town, and at the
          * pier it read "Virginia Beach, Vi..." under a bar that said the
          * pier's name: two names for one place (27 Oct, from the phone).
          */}
        <span className="shootc__title">{venueNameLine}</span>
        <span className="shootc__when num" data-positions={plan.length}>
          {venueWindow === null
            ? '—'
            : `${clock(venueWindow.start) ?? '—'}–${clock(venueWindow.end) ?? '—'}`}
          {/* SIMPLE-8d-1b, 2: never "0 positions". Working says so; nothing placed says nothing here, and why below. */}
          {plan.length > 0
            ? ` · ${plan.length} ${plan.length === 1 ? 'position' : 'positions'}`
            : generation.status === 'working'
              ? ' · Finding spots…'
              : ''}
        </span>
      </div>
      {/* The saved window is over, or for the other half of the day: one tap moves it to now. */}
      {nightWords !== null ? (
        <p className="shootc__now" data-night-line>{nightWords}</p>
      ) : planNow === null ? null : (
        <p className="shootc__now">
          That window is not now.{' '}
          <button type="button" className="btn btn--small" onClick={onPlanForNow}>
            Plan for now
          </button>
        </p>
      )}

      {selected !== null ? (
        <PositionCard
          planned={selected}
          shootAt={scrubbedAt}
          timeZone={venueWindow?.timeZone ?? null}
          tide={tideNow}
          onClose={() => onSelect(null)}
          count={plan.length}
          onDelete={onDeletePosition}
          onDuplicate={onDuplicatePosition}
          isolated={isolatedId === selected.position.id}
          onIsolate={onIsolate}
          onMove={onMovePosition}
          onSetOptic={onSetOptic}
          onSetAltitude={onSetAltitude}
          onSetShotType={onSetShotType}
          onSetYaw={onSetYaw}
          kit={kitProfile}
          selection={kitSelection}
          marks={marks}
          subject={venue}
          pilotAt={pilotAt}
          onPlacePilot={() => onPlacingPilot(true)}
          onStandHere={
            venue === null || !labs3D
              ? undefined
              : () => {
                  if (no3D()) return
                  setStand(standAtPosition(selected, kitProfile, venue, Date.now()))
                  setThreeD(true)
                  /* The eye-level view needs the screen: the sheet goes down to its time bar. */
                  setSheet('peek')
                }
          }
              />
      ) : (
        <>
          {/*
            * THE TWO THINGS YOU DO FROM HERE, AT THE HEAD OF THE LIST THEY
            * ADD TO. Add a position by hand, or ask for a plan.
            *
            * THEY WERE UNDER THE STATUS PARAGRAPH, which put both of them off
            * the bottom of the sheet at HALF: the screen said "no positions
            * yet" and the only two controls that fix that were somewhere
            * below the fold. A message that names a missing thing has to
            * offer the thing, and on the home card the offer comes first.
            *
            * Everything else that used to be in this footer -- start the
            * shoot, the airspace jump -- belongs to the stage that does it,
            * and the nav reaches every stage now.
            */}
          <div className="shootc__acts">
            {/*
              * A 32px SQUARE + WHEN IDLE, A SENTENCE WHEN ARMED.
              *
              * The + is at the head of the list it adds to and needs no
              * label there: it is the universal shape, and the aria-label
              * carries the words for anybody who cannot see it.
              *
              * ARMED IS DIFFERENT, and it is the one state that must use
              * words. "The button is lit" does not tell you the next thing
              * to do is tap the map, and an armed map that looks like an
              * ordinary map is how somebody drops a position by accident.
              */}
            <button
              type="button"
              className={`shootc__add${placing ? ' shootc__add--armed' : ''}`}
              aria-pressed={placing}
              aria-label={placing ? 'Stop placing positions' : 'Add a position'}
              onClick={() => onPlacing(!placing)}
            >
              {placing ? 'Tap the map · stop' : '+'}
            </button>
            <button type="button" className="shootc__gen" onClick={onGenerate}>
              Suggest
            </button>
          </div>

          {/* SIMPLE-8d-1b, 2: Both · Ground · Air only when the plan holds both (Both was picked and both came back). */}
          {showsPlatformTabs(platformCounts) ? (
            <PlatformFilter
              value={platformFilter}
              onChange={onPlatformFilter}
              counts={platformCounts}
              hidden={hiddenByPlatform}
              airAvailable={airAvailable}
            />
          ) : null}
          <ShotList
            plan={visiblePlan}
            planCoverage={null}
            desiredShots={desiredShots}
            selectedId={selectedId}
            onPick={onPickAndRaise}
          />
          <PlanStatus
            generation={generation}
            onEmptyFix={onEmptyFix}
            onFixBlock={onFixBlock}
            planCoverage={planCoverage}
            siteNote={siteNote}
            terrainNote={terrainNote}
            positionNote={positionNote}
          />

          {/*
            * SAVE OFFLINE STAYS ON THE SHOOT, because it is about this shoot:
            * the photos for these positions, on this phone, for a place with
            * no signal. It was in a footer under five sections; it is one
            * control on the card about the thing it saves.
            */}
          {/*
            * THE SHOOT DAY IN THE PHONE'S CALENDAR: the window, golden hour
            * starting, and the end of civil twilight for the strobe, each with
            * an alarm. Times from src/core/shootIcs.ts.
            */}
          {venueWindow === null || venue === null ? null : (
            <button
              type="button"
              className="btn btn--small plan__ics"
              data-plan-ics
              onClick={() => {
                /* SIMPLE-8c, 0 (decided 11 Dec): the plan's link in the event, as Saved › This plan's Add to calendar has it (src/lib/planShare.ts calendarLink). */
                void calendarLink(window.location.href, planToSave?.() ?? null).then((link) =>
                  saveText(
                    shootDayIcs({
                      name: venueNameLine,
                      lat: venue.lat,
                      lon: venue.lon,
                      start: venueWindow.start,
                      end: venueWindow.end,
                      stamp: new Date(),
                      uid: `scoutngo-${venue.lat.toFixed(5)}-${venue.lon.toFixed(5)}-${venueWindow.start.toISOString()}`,
                      link,
                    }),
                    'text/calendar;charset=utf-8',
                    `scoutngo-shoot-${venueWindow.start.toISOString().slice(0, 10)}.ics`,
                  ),
                )
              }}
            >
              Add to calendar, with alarms
            </button>
          )}

          {/*
            * ON THE DAY, WITH A DRONE IN THE PLAN: today's restrictions. The
            * count is what the TFR fetch found; a link, never a verdict:
            * nothing here ever says there are none.
            */}
          {venueWindow !== null &&
          (airPositions > 0 || platformFilter === 'air') &&
          isEventDay(venueToday(venueWindow.start, venueWindow.timeZone), venueWindow.timeZone, new Date()) ? (
            <p className="eventday">
              <a href={TFR_URL} target="_blank" rel="noreferrer noopener">
                Check today's flight restrictions
              </a>
              {/* Batch SIMPLE-1, Section 1: what the TFR fetch found, never "not checked" (src/core/tfrLine.ts). */}
              <span className="eventday__why"><TfrToday at={venue} timeZone={venueWindow.timeZone} /></span>
            </p>
          ) : null}

          <FieldPackControl
            pack={pack}
            matches={packIsCurrent}
            positions={plan.length}
            state={packState}
            timeZone={venueWindow?.timeZone ?? null}
            onPrepare={onPreparePack}
          />

          {/*
            * THE MAP, OFFLINE. The venue saves itself; a trip is taken by
            * hand, size first. See OfflineAreas.tsx.
            */}
          {/* SAVE FOR OFFLINE: the whole venue, size first, Wi-Fi first (src/lib/venuePack.ts); one row (SIMPLE-8d-1b, 2). */}
          {planOfflineRow}
        </>
      )}
      {/* The cloud along each position's sightline and the wind at the drone's height: a Plan thing, so their doors are here (Batch E). */}
      <CardMore
        links={[
          { label: 'Cloud along each position’s view', onOpen: () => openCard('cloud') },
          { label: 'Wind at your flight height', onOpen: () => openCard('wind') },
          /* Batch H: the call sheet's door, now the menu is cards and four rows. */
          { label: 'Call sheet', onOpen: () => openCard('callsheet') },
        ]}
      />
    </div>
  )

  /*
   * LAYERS AT THE LOWEST DETENT: WHAT IS ON, IN ONE LINE. The peek is the time
   * strip's room, and Layers has no time strip, so dragged to the bottom the
   * sheet showed its grab handle over empty black (29 Oct, from the home-screen
   * icon). Now it says which layers are drawn, e.g. "Satellite · Shadows".
   */


  /*
   * FEATURES (Batch K addendum, E): one home per item. Every tile of the old
   * Map & layers sheet and every dock button is here, in the menu, or on the
   * time sheet (Back to now is its ↺); see FeaturesSheet.tsx.
   */
  /* Batch Map, Section 0: the icon tiles in the token roles, not their own hexes. */
  const COLOR = { storm: 'var(--tile-shoot)', shoot: 'var(--caution)', drone: 'var(--tile-fish)', map: 'var(--surface-3)' }
  /* Batch N C1: the photo layers only when Shoot is picked, or nothing is yet (src/lib/activities.ts). */
  const [picked] = useActivities()
  const photoTools = showsPhotoTools(picked)
  /* Batch Map, Section 4: every switch the old sheet had, by id; Features v3 picks its rows from them. */
  const featureSwitches = [

        { id: 'lightning', label: 'Lightning', on: lightningOn, color: COLOR.storm, icon: featIcon(FEAT_PATH.bolt), note: 'last 45 min', onToggle: () => { setLightningOn(!lightningOn); if (!lightningOn) { setCard({ kind: 'wxlayer' }); setSheet('half') } } },
        { id: 'warnings', label: 'Warnings', on: warningsOn, color: COLOR.storm, icon: featIcon(FEAT_PATH.warn), onToggle: () => { setWarningsOn(!warningsOn); if (!warningsOn) { setCard({ kind: 'wxlayer' }); setSheet('half') } } },
        { id: 'tracks', label: 'Storm tracks', on: tracksOn, color: COLOR.storm, icon: featIcon(FEAT_PATH.track), onToggle: () => { setTracksOn(!tracksOn); if (!tracksOn) { setCard({ kind: 'wxlayer' }); setSheet('half') } } },

        { id: 'shadows', label: 'Shadows', on: showSun, color: COLOR.shoot, icon: featIcon(FEAT_PATH.shadow), onToggle: () => onShowSun(!showSun) },
        { id: 'sun', label: 'Sun arc', on: showArc, color: COLOR.shoot, icon: featIcon(FEAT_PATH.arc), onToggle: () => onShowArc(!showArc) },
        { id: 'moon', label: 'Moon path', on: moonOn, color: COLOR.shoot, icon: featIcon(FEAT_PATH.moon), onToggle: () => {
          if (!moonOn) {
            /* The first time only: what the moon lines are. */
            try {
              if (localStorage.getItem(MOON_HINT_KEY) === null) {
                localStorage.setItem(MOON_HINT_KEY, '1')
                setMoonHint(true)
              }
            } catch {
              /* No storage: no hint, the lines still say what they are. */
            }
          }
          setMoonOn(!moonOn)
        } },
        { id: 'cones', label: 'Cones', on: coneMode === 'all', color: COLOR.shoot, icon: featIcon(FEAT_PATH.cone), onToggle: () => onConeMode(coneMode === 'all' ? 'none' : 'all') },
        { id: 'lightmap', label: 'Light map', on: card.kind === 'lightmap', color: COLOR.shoot, icon: featIcon(FEAT_PATH.light), note: scanCtx === null ? 'needs the scan' : undefined, onToggle: () => openCard('lightmap') },

        /* As the old tile: the state says what is on the map; on also opens the card; failed, it is its own Retry. */
        { id: 'airspace', label: 'Airspace', on: airspaceOn, color: COLOR.drone, icon: featIcon(FEAT_PATH.air), note: !airspaceOn ? undefined : airspaceFailed ? LAYER_FAILED : airspaceOverlay === null ? 'Loading' : airspaceDense ? 'zoom for grid' : undefined, onToggle: () => { if (airspaceOn && airspaceFailed) { setAirspaceFailed(false); return } if (!airspaceOn) setCard({ kind: 'airspace' }); setAirspaceOn(!airspaceOn) } },
        { id: 'hazards', label: 'Hazards', on: marks.length > 0, color: COLOR.drone, icon: featIcon(FEAT_PATH.hazard), note: marks.length === 0 ? 'none marked' : `${marks.length} marked`, onToggle: () => setCard({ kind: 'hazards' }) },

        { id: 'labels', label: 'Labels', on: showLabels, color: COLOR.map, icon: featIcon(FEAT_PATH.label), onToggle: () => onShowLabels(!showLabels) },
        { id: 'buildings', label: 'Buildings', on: showBuildings, color: COLOR.map, icon: featIcon(FEAT_PATH.building), note: showBuildings && buildingsNote !== null ? buildingsNote : undefined, onToggle: () => (showBuildings && buildingsNote === LAYER_FAILED ? setBuildingsAttempt((n) => n + 1) : onShowBuildings(!showBuildings)) }
  ]
  const featureById = (id: string) => featureSwitches.find((f) => f.id === id) ?? null
  /* SIMPLE-8d-1c, 2: the Weather row, Hazards, Light map, Skyline, Sun arc and Moon path, for the audits only (src/lib/planAuditRows.ts). Read once a mount. */
  const auditRows = auditRowsOn
  const featuresCard = (
    <FeaturesSheet
      weather={weatherLayer}
      onWeather={(w) => {
        pickWeather(w)
        /* Radar (8 Nov): down to the map, its legend in the time sheet's place at the foot (RadarLegend). */
        if (w === 'radar') { setCard({ kind: 'wxlayer' }); setSheet('peek') }
        else if (w !== 'off') { setCard({ kind: 'wxlayer' }); setSheet('half') }
      }}
      rows={[
        ...(PLAN_MAP_TRIM ? [] : [featureById('lightning'), featureById('warnings')]),
        /* "Sun and moon lines" (board FeaturesV3): the sun's lines and arc and the moon's path, one switch. Shown when Shoot is picked or nothing is (Batch M). */
        photoTools ? { id: 'sunmoon', label: 'Sun and moon lines', on: showSun || showArc || moonOn, icon: featIcon(FEAT_PATH.arc), onToggle: () => { const next = !(showSun || showArc || moonOn); onShowSun(next); onShowArc(next); setMoonOn(next) } } : null,
        /* SIMPLE-8d-1b, 2: Airspace with a drone in the plan (Drone or Both) only. */
        PLAN_MAP_TRIM && platformFilter === 'ground' ? null : featureById('airspace'),
      ].filter((x): x is NonNullable<typeof x> => x !== null)}
      withWeather={auditRows}
      moreRows={[...(PLAN_MAP_TRIM ? ['hazards', 'buildings'] : ['tracks', 'hazards', 'buildings', 'labels']).filter((id) => auditRows || !AUDIT_ONLY_ROWS.includes(id)).map(featureById), ...(PLAN_MAP_TRIM ? [] : [{ id: 'terrain', label: 'Terrain shading', on: showTerrain && !flatHere, icon: featIcon('M1 13l4-6 3 4 2-3 5 5z'), note: flatHere ? 'flat here' : undefined, onToggle: () => turnTerrain(!showTerrain) }]), ...['cones', 'lightmap', 'shadows', 'sun', 'moon'].filter((id) => auditRows || !AUDIT_ONLY_ROWS.includes(id)).map(featureById)].filter((x): x is NonNullable<typeof x> => x !== null && (photoTools || !PHOTO_LAYERS.includes(x.id)))}
      links={[
        { label: 'Airspace over this venue', onClick: () => openCard('airspace') },
        ...(auditRows ? [{ label: 'What is mapped here', onClick: () => openCard('hazards') }] : []),
      ]}
      /* Batch MAP2, Section 3: Satellite · Map · 3D, Map the plain vector map in the app's colours; the old terrain shading is a switch under More. */
      base={threeD ? '3d' : vectorMap ? 'map' : 'satellite'}
      onBase={(b) => {
        if (b === '3d') { if (!threeD) toggleThreeD(); return }
        if (threeD) toggleThreeD()
        setVectorMap(b === 'map')
      }}
      baseNote={threeDNote}
      /* SIMPLE-8d-1b, 2: one 3D control, the map's own button; Map style is Satellite · Map. */
      with3D={!PLAN_MAP_TRIM && (labs3D || threeD)}
      tools={[
        ...(onViewfinder === undefined ? [] : [{ label: 'Viewfinder', icon: featIcon('M1 8s2.5-4.5 7-4.5S15 8 15 8s-2.5 4.5-7 4.5S1 8 1 8zM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'), onClick: onViewfinder }]),
        { label: 'Measure', icon: featIcon('M2 12 12 2l2 2L4 14zM5 9l1 1M7 7l1 1M9 5l1 1'), on: measurePins !== null, onClick: () => { setMeasurePins((pins) => (pins === null ? [] : null)); setSheet('peek') } },
        /* SIMPLE-8d-1c, 2: the Skyline tool is the audits' only (src/lib/planAuditRows.ts). */
        ...(auditRows ? [{ label: 'Skyline', icon: featIcon('M2 14V8h3v6M6 14V4h4v10M11 14V7h3v7'), on: card.kind === 'skyline', onClick: () => openCard('skyline') }] : []),
        /* Batch Polish, Section 2: "Plan a shoot" lives here when Shoot is picked; the map's top bar is back · spot · locate. */
        ...(planShoot === false || onHome === undefined ? [] : [{ label: 'Plan a shoot', icon: featIcon('M8 3v10M3 8h10'), on: onShootSetup === undefined ? placing : false, onClick: onShootSetup ?? (() => onPlacing(!placing)) }]),
      ]}
      credit="Imagery Esri · labels OpenFreeMap"
      about={
        <p className="tiles__prose">
          Measure draws a line between two points you tap; a long press on the map starts one too. Cones are what each position can actually frame. Buildings &ldquo;None mapped&rdquo; is the map being empty, not the ground. The sun arc is where the sun rises and sets. Shadows are thrown from the marked heights. Radar is LibreWXR&rsquo;s rain (the national radars, NOAA&rsquo;s in the US; past the radars&rsquo; reach a satellite estimate, drawn only when Satellite rain estimate is on under the radar bar&rsquo;s ⋯), or Iowa State&rsquo;s national composite when that does not load: the past two hours, then LibreWXR&rsquo;s nowcast, a projection; light rain is drawn faint; Wind the forecast&rsquo;s wind as streaks; Clouds the GOES satellite and the forecast&rsquo;s low, mid and high cloud. Lightning is NOAA&rsquo;s 15-minute strike maps; Warnings the NWS&rsquo;s polygons. Hazards are what you marked plus what OpenStreetMap has. Labels are place names over the imagery. Airspace draws controlled airspace as white dashes, the FAA grid squares with the most LAANC can approve on each, and restricted areas and national parks in red. Terrain shades the slopes and draws a contour every 10 m (brighter every 50 m), and feeds the horizon and the sun curve; where the ground round the venue rises less than 15 m it reads Flat here and draws nothing.
        </p>
      }
    />
  )

  /*
   * ONE SWITCH, EXHAUSTIVE BY CONSTRUCTION. A new card is a new member of the
   * union and TypeScript asks for its body here; there is no list to forget
   * to append to.
   */
  const cardBody = ((): ReactNode => {
    switch (card.kind) {
      case 'shoot':
        /* Batch NOW, Section 4.2: in wind mode the sheet is the wind's time bar alone; the planner ("0 positions · Suggest · BOTH GROUND AIR") never shows under it. */
        if (windMode) return null
        /*
         * Batch SIMPLE-2, Section 0: THE PLANNER IS NOT THE MAP'S SHEET. Raised
         * by its handle, or left up when a card closed, the sheet showed the
         * shoot card, and that read as Plan a shoot opening on the map. It is
         * the shoot card only on the planner's ask, a position tapped, or one
         * being placed; otherwise the map's own sheet, its layers and tools.
         */
        if (planner || selected !== null || placing) return shootCard
        return (
          <Card title="Map" onClose={closeFeatures}>
            {featuresCard}
            {offlineCards}
          </Card>
        )
      case 'wind':
        return (
          <WindCard
            wind={wind}
            levels={windLevels}
            gustMps={gustMps}
            ratedWindMps={ratedWindMps}
            ratedWindSource={ratedWindSource}
            atLabel={clock(scrubbedAt)}
            units={units}
            onClose={home}
            onModels={() => (WIND_PAGE_OLD_FIRST ? setPage('wind') : openWind('charts'))}
          />
        )
      case 'cloud':
        return (
          <Card title="Cloud" at={clock(scrubbedAt)} onClose={home}>
            <WeatherPanel {...weatherCommon} show="cloud" />

            {/*
              * THE SATELLITE LAYER'S KEY LIVES HERE, WITH THE SUBJECT IT IS
              * ABOUT.
              *
              * It was in the conditions SECTION, which the shell rebuild
              * deleted -- and for a while the Cloud tile in Layers turned on
              * a layer that painted colours across the map with nothing
              * anywhere to say what they meant and no way to change what it
              * painted. A layer with no key is decoration; a layer whose
              * picker has no home is a feature hiding its own dependency,
              * which is shape D in docs/failure-modes.md.
              *
              * The cloud card is the right home rather than a convenient
              * one: the sky layer paints cloud, and this card is the one
              * about cloud. One subject, two views of it -- the forecast
              * number and the satellite picture.
              */}
            {!showSky ? null : (
              <SkyLegend
                band={skyBand}
                advice={zoomAdvice(skyBand, venue?.lat ?? 0, mapWidth, mapZoom)}
                sky={sky}
                clock={(at) =>
                  venueWindow === null
                    ? `${formatClock(at, 'UTC')} UTC`
                    : formatClock(at, venueWindow.timeZone)
                }
                boundary={
                  venueWindow === null
                    ? null
                    : boundaryNote(new Date(), (at) => formatClock(at, venueWindow.timeZone))
                }
                onZoomOut={(zoom) => handle.current?.zoomTo(zoom)}
                layer={skyLayer}
                onLayer={onSkyLayer}
                windHeight={windHeight}
                at={scrubbedAt}
                dayHour={(t) => {
                  const tz = venueWindow?.timeZone ?? 'UTC'
                  return `${new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(t)} ${formatClock(t, tz).replace(/:00 /, ' ')}`
                }}
                satFailed={satFailed}
                onSatRetry={() => {
                  setSatFailed(false)
                  setSatRetry((n) => n + 1)
                }}
                ratedWindMps={ratedWindMps}
              />
            )}

            {/* The cameras show the sky the forecast is modelling. */}
            <CardMore links={[{ label: 'Sky cameras near here', onOpen: () => openCard('cams') }]} />
          </Card>
        )
      case 'lightmap':
        return (
          <LightMapSheet
            state={lightState}
            preset={lightPreset}
            onPreset={setLightPreset}
            timeZone={venueWindow?.timeZone ?? 'UTC'}
            scanYear={scanCtx?.scan.year ?? null}
            morning={venue !== null && skyDay !== null && venueWindow !== null && morningShoot(venue, skyDay, { from: venueWindow.start, to: venueWindow.end })}
            onClose={home}
            scanOffer={<ScanOffer venue={venue} buildings={buildingList ?? NO_BUILDINGS} why="The light map is worked out from the 3D scan of this place, kept on this phone." />}
          />
        )
      case 'skyline':
        return (
          <SkylineSheet
            state={skyline}
            timeZone={venueWindow?.timeZone ?? 'UTC'}
            from={pilotAt === null ? 'the venue pin' : 'where you stand'}
            height={skyHeight}
            droneFt={pf.heightFt}
            onHeight={setSkyHeight}
            onClose={home}
            scanOffer={<ScanOffer venue={venue} buildings={buildingList ?? NO_BUILDINGS} why="The skyline is drawn from the 3D scan of this place, kept on this phone." />}
          />
        )
      case 'preflight':
        return (
          <PreflightSheet
            pf={pf}
            picking={flightPicking}
            onPick={setFlightPicking}
            onPlay={() => playFlight(false)}
            onFly={startFly}
            with3D={labs3D}
            onRecord={() => playFlight(true)}
            recordNote={recordNote}
            renderShare={renderShare}
            look={look}
            onLook={setLook}
            clip={recordedClip}
            onPlacePilot={() => onPlacingPilot(true)}
            pilotSet={pilotAt !== null}
            onViewfinder={onViewfinder}
            onClose={home}
            hasDrone={kitProfile.drones.some((x) => bag.droneIds.includes(x.id))}
          />
        )
      case 'golden':
        return (
          <Card title="The light" at={clock(scrubbedAt)} onClose={home}>
            {venue === null || scrubbedAt === null ? null : <LightNowBlock at={scrubbedAt} venue={venue} units={units} />}
            <SunReadout venueWindow={venueWindow} />
            {/*
              * WHAT THE PHASE REQUIRES, which came off the time scrubber when
              * that became a 34px control. It is a statement about the light
              * phase, and this is the card about the light phase.
              */}
            <PhaseRule
              phase={nightPhase}
              flying={{ airPositions, dronePlatform: platformFilter === 'air' }}
            />

            {/*
              * WHEN IS THE SUN BEHIND THAT BUILDING. It was the first row of
              * the Sky card, above a list of meteor showers -- a question
              * about the sun's bearing today, filed under what the sky does
              * over the next thirty nights. The sky card was the tallest in
              * the app at 94% of the two-viewport limit, and this is why.
              *
              * It is the same subject as the rest of this card: where the
              * light comes from, asked forward in time instead of now.
              */}
            <details className="sunwhen">
              <summary className="sunwhen__head">
                <span className="sunwhen__name">When is the sun here again</span>
                <span className="sunwhen__why">Pick a point and get the dates and times</span>
              </summary>
              <div className="sunwhen__body">
                <SunSearchPanel
                  venue={venue}
                  timeZone={venueWindow?.timeZone ?? null}
                  timeZoneAbbr={venueWindow?.timeZoneShort ?? null}
                  target={aimAt}
                  picking={placingAim}
                  onPickTarget={() => onPlacingAim(!placingAim)}
                />
              </div>
            </details>
            <CardMore
              links={[
                { label: 'The sun through the day', onOpen: () => openCard('suncurve') },
                /*
                 * THE SKY CARD'S DOOR. It used to be opened from the cloud
                 * card's "Sky cameras near here" row -- which was already
                 * the wrong name for it, and became no door at all when the
                 * cameras were split onto their own card. The list is what
                 * the sky does at this venue over the next thirty nights,
                 * which is the same subject as the light asked much further
                 * forward, so it opens from here.
                 */
                { label: 'The next 30 nights', onOpen: () => openCard('sky') },
              ]}
            />
          </Card>
        )
      case 'suncurve':
        return venue === null || venueWindow === null ? (
          <Card title="The day" onClose={home}>
            <p className="card2__source">Set the venue and this fills in.</p>
          </Card>
        ) : (
          <Card title="The day" onClose={home}>
            <SunCurve
              start={venueWindow.start}
              end={venueWindow.end}
              value={scrub}
              onChange={onScrub}
              at={scrubbedAt ?? venueWindow.start}
              venue={venue}
              horizon={horizonProfile}
              around={dayAround}
              timeZone={venueWindow.timeZone}
              timeZoneAbbr={venueWindow.timeZoneShort}
              terrainOn={showTerrain}
              onShowTerrain={turnTerrain}
            />
          </Card>
        )
      case 'callsheet':
        return (
          <Card title="Call sheet" onClose={home}>
            {/* The shot list moved here from Setup (27 Oct): it is the shoot's brief, not its place. */}
            <label className="field shotbox">
              <span className="field__label">Shot list{desiredShots.length === 0 ? '' : ` · ${desiredShots.length}`}</span>
              <textarea
                className="input shotbox__text"
                rows={4}
                value={shotListText}
                placeholder="One shot per line. The plan has to cover these, and anything no position covers is marked."
                onChange={(event) => onShotListText(event.target.value)}
              />
            </label>
            <CallSheetCard context={callSheetContext} onOpenKey={() => setPage('settings')} />
          </Card>
        )
      case 'sky':
        return (
          /* Batch Flow, Section 2: not a sheet over the map any more: a page of its own, Sky color in full or the sun, moon and night. */
          <PageShell kind="mpage" title={skyTab === 'fire' ? 'Sky color' : 'Sun, moon, night'} sub={`${venueNameLine} · now`} ground="night" onBack={home} onMap={() => { const door = mapDoor(skyTab === 'fire' ? 'sky-fire' : 'sky-night'); if (door === 'planner') home(); else openWeatherMap(door) }} how={null}>
            {venue === null || venueWindow === null || scrubbedAt === null ? (
              <SkyPanel
                venue={venue}
                timeZone={venueWindow?.timeZone ?? null}
                timeZoneAbbr={venueWindow?.timeZoneShort ?? null}
                horizon={horizonProfile}
                kit={kitProfile}
                now={skyNow}
              />
            ) : (
              <SkyCard
                onViewfinder={onViewfinder}
                units={units}
                more={
                  <CardMore
                    links={[
                      { label: 'The light through your window', onOpen: () => openCard('golden') },
                      { label: 'The sun through the day', onOpen: () => openCard('suncurve') },
                      { label: 'Plan a moonrise', onOpen: () => openCard('moonrise') },
                      { label: 'Sky cameras near here', onOpen: () => openCard('cams') },
                    ]}
                  />
                }
                venue={venue}
                timeZone={venueWindow.timeZone}
                timeZoneAbbr={venueWindow.timeZoneShort}
                at={scrubbedAt}
                tab={skyTab}
                onMoonOpen={setMoonOpen}
                onJump={scrubTo}
                target={aimAt}
                picking={placingAim}
                onPickTarget={() => onPlacingAim(!placingAim)}
                onPlanMoonrise={() => openCard('moonrise')}
                onOpenNow={onOpenNow}
                placeName={venueNameLine}
                horizon={horizonProfile}
                events={
                  <SkyPanel
                    venue={venue}
                    timeZone={venueWindow.timeZone}
                    timeZoneAbbr={venueWindow.timeZoneShort}
                    horizon={horizonProfile}
                    kit={kitProfile}
                    now={skyNow}
                  />
                }
              />
            )}
            {/*
              * THE CAMERAS ARE THEIR OWN CARD NOW.
              *
              * This card was the tallest in the app -- 1589px, 94% of the
              * two-viewport limit -- because it held three subjects: where
              * the sun is today, what the sky does over the next thirty
              * nights, and which cameras are pointed at it this minute. The
              * first went to the light card; the cameras are here.
              *
              * AND IT FIXES A MISLABELLED DOOR. The cloud card's row read
              * "Sky cameras near here" and opened this card, which is mostly
              * meteor showers. Now it opens the cameras.
              */}
            {/*
              * THE OLD CARDS, AT HOME (Batch E, 1 Nov). They were a list under
              * every Sky tab, Sky fire included, where none of them belonged.
              * The light, the sun, the moon and the cameras are Sky › Now's;
              * the cloud along each position's view is the shoot card's in
              * Plan; the wind at flight height is the Wind page's button.
              */}
            {/* Batch I: one row, not four, on the first screen. */}
            {/* Batch K, Section 7: the line-up and these links are one row inside Sky › Now (SkyCard's `more`), so the page fits. */}
            {/* Batch I: the Viewfinder, a front-row button on the Sky pages too. */}
            {/* Not on Weather: its one screen has no room, and the design has none there (Batch K addendum A). */}
            {/* Batch L: not on Sky fire either: its Viewfinder is beside Sunrise and Sunset, where a sticky footer cannot cover the page's foot. */}
            {onViewfinder === undefined || skyTab === 'fire' ? null : (
              <div className="skyfoot">
                <button type="button" className="skyfoot__vf" onClick={onViewfinder}>
                  <svg className="bbtn__glyph" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="7" width="18" height="13" rx="2" />
                    <circle cx="12" cy="13.5" r="3.5" />
                    <path d="M8 7l1.5-2.5h5L16 7" />
                  </svg>
                  Viewfinder
                </button>
              </div>
            )}
          </PageShell>
        )
      case 'cams':
        return (
          <Card title={camKindShown === 'road' ? 'Road cameras' : 'Sky cameras'} onClose={home}>
            <CamList venue={venue} wind={wind} units={units} kind={camKindShown} onKind={setCamKindShown} />
          </Card>
        )
      case 'hazards':
        return (
          <Card title="Hazards" onClose={home}>
            <HazardPanel
              marks={marks}
              kind={markKind}
              onKind={onMarkKind}
              drawing={markDrawing}
              onDrawing={onMarkDrawing}
              draft={markDraft}
              onFinishLine={onFinishLine}
              onCancelLine={onCancelLine}
              selected={selectedMark}
              onSelect={onSelectMark}
              onChange={onChangeMark}
              onDelete={onDeleteMark}
              marking={marking}
              onMarking={onMarking}
              date={shootDate}
              latitude={venue?.lat ?? null}
            />
          </Card>
        )
      case 'airspace':
        return (
          <Card title="Airspace" onClose={home}>
            <AirspacePanel
              venue={venue}
              altitudeFeet={airAltitudeFeet}
              laanc={laanc}
              onLaanc={onLaanc}
              approvedCeiling={approvedCeiling}
              onApprovedCeiling={onApprovedCeiling}
              timeZone={venueWindow?.timeZone}
            />
          </Card>
        )
      case 'layers':
        return (
          <Card title="Map" onClose={closeFeatures}>
            {featuresCard}
          </Card>
        )
      case 'wxlayer':
        return (
          <Card title={layerWords.join(' · ') || 'Weather'} onClose={home}>
            {windMode && scrubbedAt !== null ? <WindHours at={scrubbedAt} from={new Date(windStrip?.from ?? Math.floor(Date.now() / 3_600_000) * 3_600_000)} strip={windStrip?.mps ?? []} unit={units.wind} timeZone={venueWindow?.timeZone ?? 'UTC'} /> : null}
            <WeatherLayerCard
              cloudLabel={
                sky.source.kind === 'satellite'
                  ? { text: `Satellite ${formatClock(sky.source.frameAt, venueWindow?.timeZone ?? 'UTC')}`, failed: satFailed }
                  : scrubbedAt === null
                    ? null
                    : { text: `Forecast · ${new Intl.DateTimeFormat('en-US', { timeZone: venueWindow?.timeZone ?? 'UTC', weekday: 'short' }).format(scrubbedAt)} ${formatClock(scrubbedAt, venueWindow?.timeZone ?? 'UTC').replace(/:00 /, ' ')}`, failed: false }
              }
              onCloudRetry={() => {
                setSatFailed(false)
                setSatRetry((n) => n + 1)
              }}
              layer={weatherLayer} alerts={layerNow?.alerts ?? []} upstream={layerUpstream} dist={units.distance === 'ft' ? 'mi' : 'km'} timeZone={venueWindow?.timeZone ?? 'UTC'} windFt={windLayerFt} onWindFt={setWindLayerFt} />
          </Card>
        )
      case 'moonrise':
        return (
          <Card title="Moonrise" onClose={home}>
            {moonriseInput === null ? (
              <p className="moonrise__none">Set the venue first: the moonrise is worked out for a place.</p>
            ) : (
              <MoonriseCard
                input={moonriseInput}
                target={aimAt}
                picking={placingAim}
                onPickTarget={() => onPlacingAim(!placingAim)}
                units={units}
                context={callSheetContext}
                onOpenKey={() => setPage('settings')}
                onLineUp={(first, lens) => {
                  if (aimAt === null) return
                  if (no3D()) return
                  const body = kitProfile.bodies.find((b) => bag.bodyIds.includes(b.id) && b.role !== 'drone')
                  const kitLens = lens === null ? undefined : kitProfile.lenses.find((l) => l.id === lens.id)
                  const sensor = body !== undefined && kitLens !== undefined ? effectiveSensor(kitLens, body) : 'fullFrame'
                  scrubTo(first.at)
                  setStand(standForLineUp(first, aimAt, lens, sensor, Date.now()))
                  setThreeD(true)
                  setSheet('peek')
                }}
              />
            )}
          </Card>
        )
    }
  })()

  return (
    <div
      className="mode-plan"
      data-weather-layer={weatherLayer}
      /* Batch SIMPLE-5, B3.1: the Weather map is the whole map on every layer, not only Wind: the planner's chrome steps aside the same way. */
      data-wind-mode={windMode || weatherMapOn || v3OffOn ? "" : undefined}
      data-layer-mode={timelineUp ? timelineLayer ?? undefined : undefined}
      /* SIMPLE-8c, 1.1: the Weather map, map first: the planner's chrome and the sheet step aside (src/styles/weathermap.css). */
      data-wmap={v3Shell ? '' : undefined}
      data-wmap-off={v3OffOn ? '' : undefined}
      style={
        {
          ['--sheet-live-height' as string]: `${sheetHeight}px`,
          ['--dock-height' as string]: `${dockHeight}px`,
          /*
           * How far down the venue bar and the chip row reach. The map's own
           * scale bar and attribution ride up with the sheet; this is the
           * ceiling that stops them riding up behind the chips.
           */
          ['--top-chrome' as string]: `${topChrome}px`,
          /*
           * READ AT RUNTIME, not guessed. The row changes height when it collapses
           * and when the platform counts gain a digit, and the hazard panel
           * is positioned below it: a hard-coded number here is how a panel
           * ends up across the button that closes it, which is exactly what
           * the panel audit caught.
           */
          ['--hud-height' as string]: `${hudHeight}px`,
        } as React.CSSProperties
      }
    >
      {mapMounted ? (
        <Suspense fallback={null}>
          {/* Batch CORE, Section 2.3: a map crash says so here; Back is the home. */}
          <ScreenBoundary name="Map" onBack={() => onHome?.()}>
          <MapView
            infoNotes={shadows === null || threeD ? [] : shadowKeyNotes(shadows, scanYearUsed, sunriseWords)}
            airspace={airspaceOn ? airspaceOverlay : null}
            onAirspaceDense={setAirspaceDense}
            measurePins={measurePins ?? undefined}
            onMeasureAt={onMeasureAt}
            onFlightAt={pf.addPoint}
            flight={card.kind === 'preflight' ? pf.features : null}
            guide={layerFC === null ? bow : { type: 'FeatureCollection', features: [...(bow?.features ?? []), ...layerFC.features] }}
            /* SIMPLE-8c, 3: on a forecast range the radar steps aside for the model's rain (rainCells). */
            radarAt={rainForecastOn ? null : radarShown}
            rainEstimate={rainEstimate}
            radarFrames={radarUp && !rainForecastOn ? radarFrameList : null}
            rainCells={underRain}
            onRadarReady={setRadarReady}
            waterline={waterline !== null && waterline !== 'no-offset' ? { url: waterline.url, coordinates: waterline.coordinates } : null}
            lightmap={lightImage === null ? null : { url: lightImage.url, coordinates: lightImage.coordinates }}
            onHorizon={setHorizonProfile}
            handle={mapHandle}
            venue={venue}
            onVenueChange={onVenueChange}
            mode={
              marking
                ? 'mark'
                : placing
                  ? 'add'
                  : placingPilot
                    ? 'pilot'
                    : placingAim
                      ? 'aim'
                      : measurePins !== null
                        ? 'measure'
                        : flightPicking && card.kind === 'preflight'
                          ? 'flight'
                          : null
            }
            marks={marks}
            markDraft={markDraft}
            onMarkAt={onMarkAt}
            onSelectMark={onSelectMark}
            onAddAt={onAddAt}
            plan={extrasShown ? visiblePlan : NO_POSITIONS}
            conePlan={extrasShown ? conePlan : NO_POSITIONS}
            isolatedId={isolatedId}
            pilotAt={pilotAt}
            onPilotMove={onPilotMove}
            onAimAt={onAimAt}
            onPositionMove={onPositionMove}
            onLongPress={
              v3On
                ? (p: LatLon) => {
                    setMarkerAt(p)
                    if (tipOpen) closeTip()
                  }
                : timelineLayer !== null
                  ? setMarkerAt
                  : onMeasurePress
            }
            marker={v3On || timelineLayer !== null ? marker : null}
            markerLayer={v3On ? (weatherLayer === 'clouds' ? 'clouds' : weatherLayer === 'radar' ? 'radar' : null) : timelineLayer === 'clouds' || timelineLayer === 'tide' ? timelineLayer : null}
            markerLines={v3On ? bubbleLines : markerLines}
            /* SIMPLE-8c, 1.4: the answer bubble on the marker, its tap the layer's page. */
            bubbleOpen={v3On ? openBubble : null}
            scrubHeld={scrubHeld}
            sunAzimuth={sun === null ? null : sun.azimuth}
            axisAzimuth={nightAxis}
            sunAltitude={sun?.altitude ?? null}
            showSky={showSky}
            /* B3.4: city and water names over the Weather map's dark ground, never under its controls (MapLabels). */
            showLabels={showLabels || weatherMapOn || v3OffOn}
            showTerrain={showTerrain}
            contours={relief === null || flatHere ? null : relief.contours}
            onTerrainPaused={setTerrainPaused}
            showBuildings={showBuildings}
            buildings={buildingData}
            skyFrameAt={sky.frameAt}
            gmgsiAt={gmgsiAt}
            skyFadeFrameAt={sky.fadeFrameAt}
            skyFade={sky.fade}
            skyForecast={sky.cells}
            skyLayer={skyLayer}
            windMeters={weatherLayer === 'wind' ? (windLayerFt === 0 ? GROUND_WIND_METERS : windLayerFt * 0.3048) : windHeight.feet === null ? GROUND_WIND_METERS : windHeight.feet * 0.3048}
            ratedWindMps={ratedWindMps}
            skyForecastOpacity={sky.opacity}
            sunOverlay={
              /* Batch NOW, Section 4: at night the sun's line goes and the moon's comes, when it is up, without the switch. */
              sunOverlay === null || venue === null || scrubbedAt === null
                ? sunOverlay
                : (() => {
                    const night = sun !== null && sun.altitude < 0
                    const arc = moonOn || night ? getMoonArc(scrubbedAt, venue.lat, venue.lon) : null
                    /* Without the switch, only the moon's own line, and only while it is up. */
                    const moon = moonOn ? arc : arc !== null && arc.altitude > 0 ? { ...arc, rise: null, set: null } : null
                    return { ...sunOverlay, altitude: sun?.altitude ?? null, ...(moon === null ? {} : { moon }) }
                  })()
            }
            shadowFeatures={extrasShown ? shadowFeatures : null}
            shadowPaint={extrasShown ? shadowPaint : null}
            linkPins={camPins}
            rayClock={venueWindow === null ? undefined : (at: Date) => formatClock(at, venueWindow.timeZone)}
            /* Batch Map, Section 1; SIMPLE-2, Section 5.4: every sun and moon line steps aside while a weather layer is on (the dashed axis too), and comes back when it is off. */
            showSun={showSun}
            showArc={showArc}
            sunLines={extrasShown}
            windModel={windModel}
            windAt={scrubbedAt}
            windWeek={weatherMapOn && mapRange === '7d'}
            windUnit={units.wind}
            windTempUnit={units.temperature}
            windSpot={venue}
            windFacing={windFacing !== null && windFacing.key === windSpotKey ? windFacing.deg : null}
            windHeadline={windHeadline}
            windAnchor={windAnchor}
            satRetry={satRetry}
            onSatFailed={setSatFailed}
            onWindStrip={setWindStrip}
            /* B3.4: under a weather layer, the dark vector map (land, sea, coastline), never the satellite. */
            vectorBase={(vectorMap || weatherMapOn || v3OffOn) && !threeD}
            vectorDark={weatherMapOn || v3OffOn}
            /* SIMPLE-8b, 1.2: the planner map on the Weather map's dark satellite (src/components/MapView.tsx groundDark): one map, two jobs. */
            groundDark={!weatherMapOn}
            openZoom={openZoom}
            selectedId={selectedId}
            onSelect={onSelectAndRaise}
            onPitchChange={setPitch}
            onBearingChange={setMapBearing}
            onViewChange={(zoom: number, width: number, bounds?: BuildingsBox) => {
              setMapZoom(zoom)
              setMapWidth(width)
              if (bounds !== undefined) setViewBounds({ south: bounds.south, west: bounds.west, north: bounds.north, east: bounds.east })
              /* Batch TRUTH, Section 5: the buildings follow the view, and only when it leaves their box (src/core/buildingsBox.ts). */
              if (bounds !== undefined && venue !== null) setBuildingsArea((cur) => buildingsBox(bounds, venue, cur))
            }}
            /* SIMPLE-8c, 1.1: no sheet under the Weather map; its one card floats over the map. */
            bottomInset={v3Shell ? 0 : sheetHeight}
          />
          </ScreenBoundary>
        </Suspense>
      ) : null}

      {calendarOpen && venue !== null && venueWindow !== null ? (
        <CalendarPage
          venue={venue}
          timeZone={venueWindow.timeZone}
          stationId={tide.status === 'ok' ? tide.station.id : null}
          tideData={tideSheet}
          windUnit={units.wind}
          onPlan={(date, at) => {
            setCalendarOpen(false)
            onJumpDay(date, at)
          }}
          onClose={() => setCalendarOpen(false)}
          initialFilters={calFilters}
        />
      ) : null}
      {page === 'exposure' ? <ExposurePage kit={kitProfile} bag={bag} onClose={() => setPage(null)} /> : null}
      {/* Water's pages (Surf · Tides · Wind) or Land's (Wind · Terrain light) as tabs over each (docs/navigation.md). */}
      <PageGroup.Provider value={pageGroup}>
      {/*
       * THE DETAIL PAGES v2 (Batch N, Sections 1-4; boards docs/mockups/Detail2*):
       * Surf · Tide · Wind · Buoys in the home's look, a back button and the four
       * as tabs; "How we got this ›" and "See on map ›" at the foot.
       */}
      {(page === 'surf' || page === 'tides' || page === 'wind' || page === 'buoys') && venue !== null && venueWindow !== null ? (() => {
        const props = {
          venue: { lat: venue.lat, lon: venue.lon },
          placeName: venueNameLine,
          timeZone: venueWindow.timeZone,
          units,
          ground: groundOf(getPosition(new Date(), venue.lat, venue.lon).altitude, null, false),
          onBack: () => {
            setPage(null)
            /* Batch SIMPLE-2, Section 5: the Wind page opened from Charts' "More details ›" goes back to Charts. */
            if (page === 'wind' && windViewOn) return
            onPageBack?.()
          },
          /*
           * Addendum 4, E2: the tabs' Wind is the one Wind page on Charts (over the map), Back to this page (src/lib/detailTabs.ts detailSwitch).
           * SIMPLE-8, 4.12: Surf › Wind is that page's Charts in this shell, the beach first (src/components/WindPageV2.tsx WindPageOne), its map icon the Wind map.
           */
          onSwitch: (id: DetailId) => {
            const to = detailSwitch(id, page, WIND_TAB_DATA_PAGE || WIND_PAGE_OLD_FIRST || WIND_ONE_PAGE)
            if (to.kind === 'page') {
              setPage(to.page)
              return
            }
            setMapFrom(to.back)
            openWind('charts')
          },
          /* Batch Beach, Section 5: the map's Back returns to this page (Wind Data → Map → Back → Wind Data). */
          /* Addendum 4, E3: the Weather map on its layer for the page (src/core/mapDoor.ts), never the planner map. */
          onMap: () => {
            const door = mapDoor(page)
            setMapFrom(page)
            if (door === 'planner') setPage(null)
            else openWeatherMap(door)
          },
          /* Batch Flow, Section 6: the Wind page's Map: the map's moving wind, at the spot. */
          onWindMap: () => {
            if (windViewOn) {
              setPage(null)
              setWindView('map')
              return
            }
            setMapFrom(page)
            setPage(null)
            setRadarAt(null)
            onSkyLayer('wind')
            onShowSky(true)
          },
          drone: surfDrone !== null ? { name: surfDrone.name, maxWindMps: surfDrone.ratedMps } : picked !== null && picked.includes('drone') ? { name: 'drone', maxWindMps: null } : null,
        }
        return page === 'surf' ? <SurfPageV2 {...props} /> : page === 'tides' ? <TidePageV2 {...props} /> : page === 'wind' ? <WindPageV2 {...props} /> : <BuoysPageV2 {...props} />
      })() : null}
      {/* Batch SIMPLE-2, Section 5 (board Wind_Charts): Wind › Charts over the map; Map (or a swipe right) is the map again. */}
      {windViewOn && windView === 'charts' && page === null && venue !== null && venueWindow !== null ? (
        <WindCharts
          venue={{ lat: venue.lat, lon: venue.lon }}
          placeName={venueNameLine}
          timeZone={venueWindow.timeZone}
          units={units}
          ground={groundOf(getPosition(new Date(), venue.lat, venue.lon).altitude, null, false)}
          onBack={leaveWind}
          onMap={() => setWindView('map')}
          onMore={() => setPage('wind')}
          /* The map layer's own hours when its marker is on the spot, so Map and Charts draw the same bars. */
          strip={markerAt === null && weatherLayer === 'wind' ? windStrip : null}
          /* SIMPLE-8, 4.12: the grid's amber is over the drone's rating when one is in the bag. */
          droneMps={surfDrone?.ratedMps ?? null}
          droneName={surfDrone?.name ?? null}
        />
      ) : null}
      {page === 'settings' ? (
        <SettingsPage
          feedPlace={venue}
          units={units}
          onUnits={onUnits}
          showNumbers={showNumbers}
          onShowNumbers={onShowNumbers}
          venue={venue === null ? null : { lat: venue.lat, lon: venue.lon, name: venueNameLine }}
          place={place}
          drone={kitProfile.drones.find((x) => bag.droneIds.includes(x.id)) ?? null}
          showTerrain={showTerrain}
          onShowTerrain={onShowTerrain}
          showLabels={showLabels}
          onShowLabels={onShowLabels}
          newBuild={newBuild}
          onHow={() => onHow('computed')}
          onAbout={() => setPage('about')}
          onShowHome={onShowHome}
          onKit={onEditKit}
          onExport={onExport}
          onImport={onImport}
          plans={plans}
          onClose={closeRoutedPage}
        />
      ) : null}
      {/* About, a page of its own like Settings (Batch E): its own route, a back arrow, normal scroll. */}
      {page === 'about' ? (
        <Page title="About" className="aboutpage" back onClose={closeRoutedPage}>
          <AboutSheet onHow={onHow} />
        </Page>
      ) : null}
      {page === 'terrain' && venue !== null && scrubbedAt !== null && venueWindow !== null ? (
        <TerrainLightPage venue={venue} at={scrubbedAt} timeZone={venueWindow.timeZone} horizon={horizonProfile} onTerrain={() => onShowTerrain(true)} onJump={scrubTo} onClose={() => setPage(null)} />
      ) : null}
      </PageGroup.Provider>
      {compareOpen ? <ComparePhoto fallbackAt={venue} distanceUnit={units.distance} onClose={() => setCompareOpen(false)} /> : null}

      {threeD && venue !== null && venueWindow !== null && scrubbedAt !== null ? (
        <Suspense fallback={null}>
          <Clay3D
            venue={venue}
            venueLabel={venueNameLine}
            at={scrubbedAt}
            timeZone={venueWindow.timeZone}
            sheetOpen={sheet !== 'peek'}
            moonShown={moonOpen && card.kind === 'sky'}
            pins={threeDPins}
            stand={stand}
            onLeaveStand={() => setStand(null)}
            onBack2D={() => {
              /* Batch LIVE, Section 5.2: "3D didn't load · Back to 2D"; Batch SIMPLE-1, Section 4: also after the third lost context. */
              logTouch('3D: Back to 2D (not shown in 10 s, or the graphics lost too often)')
              setFlySession(null)
              setStand(null)
              setThreeD(false)
            }}
            onCompare={() => setCompareOpen(true)}
            flight={flightPlay}
            sea={cinema}
            onFlightTime={scrubTo}
            fly={flySession}
            onCrash={(message, stack) => {
              /* Batch Flow, Section 1: back to the drone card; Batch CORE, Section 2.3: the card says which screen and why, and the phone's log keeps it. */
              const which = flySession !== null ? 'Fly' : '3D'
              logTouch(`3D crashed: ${message}`)
              recordError(which, message, new Date(), stack)
              setFlySession(null)
              setThreeD(false)
              setCard({ kind: 'preflight' } as SheetCard)
              setScreenFail({ title: `${which} didn't load`, message })
            }}
            onLanded={(track, clip) => {
              setFlySession(null)
              if (track.length > 1) pf.setFlown(track)
              if (clip !== null) {
                setRecordedClip(clip)
                setRecordNote('Your flight, recorded and watermarked.')
              }
              /* Back to the card, open (openCard would toggle it shut). */
              setCard({ kind: 'preflight' } as SheetCard)
            }}
            onRecorded={(clip: Blob | null, note: string) => {
              setRecordNote(note)
              setRecordedClip(clip)
              setRenderShare(null)
            }}
            onRenderProgress={setRenderShare}
          />
        </Suspense>
      ) : null}

      {/*
        * ONE ROW OF REVEALS, and every one of them opens something rather than
        * stating something.
        *
        * THE VENUE SEARCH IS GONE. The venue is set in SETUP, on a screen built
        * around exactly that, with result merging, a confirm step and a
        * draggable pin. A second search bar here was a second way to do a job
        * that already has a home, sitting on top of the map it would move.
        * Changing the venue means stepping back to SETUP, which the rail does.
        *
        * THE SUN READOUT IS GONE TOO. It printed the same azimuth and altitude
        * the scrubber prints, one screen-height apart, and the scrubber's
        * version is the honest one: those numbers belong to a MOMENT, and the
        * scrubber is what chooses the moment.
        */}
      {/*
        * ARMED, SAID ON THE MAP IN WORDS. The button says what it is for; this
        * says what the map is now waiting for, where the waiting happens. An
        * icon would be one more thing to decode on a screen that just lost two
        * markers for being undecodable.
        */}
      {/*
        * THE SUN'S SIDE OF THE MAP, A FAINT WARM EDGE. Which way the light
        * comes from, before reading any number: the edge of the screen facing
        * the sun, turned with the map. Only while the sun is up; at night
        * there is no side to show.
        */}
      {sun === null || sun.altitude <= 0 ? null : (
        <div
          className="suntint"
          aria-hidden="true"
          style={{ ['--sun-side' as string]: `${(sun.azimuth - mapBearing + 360) % 360}deg` }}
        />
      )}
      {headingNote === null ? null : <Toast message={headingNote} onDone={dismissHeadingNote} />}
      {crashNote === null ? null : <Toast message={crashNote} onDone={() => setCrashNote(null)} />}
      {screenFail === null ? null : <ScreenFailCard title={screenFail.title} message={screenFail.message} onBack={() => setScreenFail(null)} />}
      {memoryCard === null ? null : (
        <ScreenFailCard
          title={memoryCard.title ?? MEMORY_TITLE}
          message={memoryCard.message}
          backLabel={BACK_TO_2D}
          onBack={() => setMemoryCard(null)}
          waitLabel={TRY_AGAIN}
          onWait={memoryCard.noRetry === true ? undefined : () => {
            /* The user's tap, the only thing that clears the failure (Batch SIMPLE-4, Section 0). */
            const retry = memoryCard.retry
            clearFailed3D()
            setMemoryCard(null)
            logTouch('3D: Try again after a failure for memory (the user tapped)')
            retry?.()
          }}
        />
      )}
      {moonHint ? <Toast message="Moon: where it rises and sets today." onDone={() => setMoonHint(false)} /> : null}
      {!placing ? null : (
        <p className="tapnote">{placeBlocked ?? placingHint('position', addsAir ? 'air' : 'ground')}</p>
      )}
      {/*
        * The same affordance for the pilot, with its own words, because
        * "tap where you'll stand" is what the other one says and these are
        * two different standing places.
        */}
      {!placingPilot ? null : <p className="tapnote">{placingHint('pilot', 'ground')}</p>}
      {!placingAim ? null : (
        <p className="tapnote">Tap the thing you want the sun behind.</p>
      )}
      {/*
        * THE SHADOW LEGEND: what the dark shapes are and what is missing from
        * them. A building OpenStreetMap gives no height for casts nothing here,
        * and the count says how many that is rather than letting a sunny
        * patch read as sun. It speaks for the 2D map's shadow shapes, so not
        * over the 3D view, which has its own legend and drew this one on top
        * of it; and, like the rail and the dock, not with the sheet at full,
        * when it rode up the screen into the chip row.
        */}
      {shadows === null || threeD || sheet === 'full' || !debugTouch ? null : (
        /*
         * ONE SHORT LINE over the map (27 Oct), and now only with Debug touch
         * on (Batch H, 2 Nov: "Shadows: 822 buildings · 305 no height" is a
         * count for whoever is checking the data, not for a photographer).
         * Everyone has the whole of it in the map's "i".
         */
        <p className="shadowkey num" role="status">
          {shadowKeyLine(shadows, sunriseWords)}
        </p>
      )}
      {!showWaterline || sheet === 'full' ? null : (
        <p className="tapnote tapnote--closable num" role="status">
          <span className="tapnote__text">{waterlineLine(waterline, units)}</span>
          <button type="button" className="tapnote__close" onClick={() => setShowWaterline(false)} aria-label="Hide the waterline">
            ×
          </button>
        </p>
      )}
      {measurePins === null ? null : (
        <p className="tapnote tapnote--measure tapnote--closable num" role="status">
          <span className="tapnote__text">{measureWords(measurePins, units.distance)}</span>
          <button type="button" className="tapnote__close" onClick={() => setMeasurePins(null)} aria-label="Stop measuring">
            ×
          </button>
        </p>
      )}

      {/*
        * THE CONTROL ROW, COLLAPSED ONCE THERE IS A PLAN.
        *
        * Measured at 390x844 it was 150px over three lines, 18 percent of the
        * screen before any map. One line was the alternative and is not
        * possible: the controls are about 650px of legible text end to end,
        * and the only way to fit them is icons, which trades the thing that
        * makes a control usable in sun for space that can be found another
        * way. See src/core/hud.ts for the reasoning in full.
        *
        * THE PLATFORM SWITCH STAYS because it is the only one here that
        * changes what the NEXT TAP DOES rather than what is drawn, and it
        * carries the counts that say whether the filter is hiding anything.
        */}
      {/*
        * NOTHING FLOATS OVER THE TOP-LEFT OF THE MAP ANY MORE.
        *
        * The HUD was two rows of word-pills: the platform switch, a LESS/MORE
        * disclosure, and up to six reveals. Every one of them has a better
        * home:
        *
        *   the platform switch is a filter, so it moved to the head of the
        *   list it filters, inside the sheet
        *
        *   Conditions, Sun when, Airspace, Layers and Hazards are content, so
        *   they are sections in the sheet
        *
        *   the LESS/MORE disclosure went with them: there is nothing left to
        *   disclose, so a control for disclosing it is a control for nothing
        *
        * What acts on the map immediately with no surface at all is in the
        * rail on the right edge. That is the whole rule, and the layers
        * control is the test of it: it looks small enough to put in the rail
        * and it has content, so it is a section.
        */}

      {/*
        * THE SKY KEY, only while the layer is on.
        *
        * It carries the colour table NASA GIBS publishes for the band on
        * screen, and the zoom warning when one satellite pixel has grown
        * bigger than the view. Both are about the layer, so both live with it
        * rather than in a panel somewhere else.
        */}
      {/*
        * THE RAIL. Four icons, right edge, and nothing else floats.
        *
        * THE RULE IT ENFORCES: a control belongs here only if it acts on the
        * map IMMEDIATELY and opens NO surface. Sun overlay, pitch reset,
        * locate and fit-all all do exactly that. Layers looks small enough to
        * belong and does not qualify, because it has content, and content
        * lives in the sheet. That exception is the one worth refusing.
        */}
      {/*
        * AND IT IS GONE AT FULL, because at FULL there is no map to steer.
        *
        * CAUGHT IN A SCREENSHOT, not by a check, which is the part worth
        * recording. The sheet at full covers 92% of the screen and the rail
        * kept floating above it: four map controls on roughly 40x130px of the
        * shoot line and the scrubber's right edge. The new surface audit
        * passed it, because the rail is an allowed surface and the assertion
        * only asked what covers the MAP, never what covers the sheet.
        *
        * That is the same blind spot the deleted PROTECTED list was invented
        * to patch, arriving in new clothes exactly as predicted. The fix is
        * the general rule rather than another entry: a surface may not cover
        * another surface, asserted pairwise by position in audit-surface.mjs,
        * three elements and no list.
        *
        * Hiding it is right rather than merely convenient. Every control here
        * acts on the map immediately, and at full the map is 6.7% of the
        * screen -- there is nothing left to act on, and the shooter at full
        * is reading, not steering.
        */}
      {/*
        * THE VENUE BAR AND THE CHIPS SIT OVER THE MAP, not in the sheet. They
        * are what the map is OF -- where, when, and the four numbers that
        * could make you not go -- so they stay put while the sheet changes
        * what it is about.
        */}
      <TopBar
        onMenu={onMenu}
        menuOpen={menuOpen}
        pill={
          v3Shell ? (
            /* SIMPLE-8c, 1.2: ‹ back and one glass chip row, Wind · Rain · Clouds; one tap switches. */
            <div className="windtop" data-wind-view={windView ?? undefined}>
              <WeatherChips layer={v3OffOn ? 'off' : chipLayer} onPick={pickV3} onOff={() => onTimelinePick('off')} />
            </div>
          ) : windViewOn && weatherLayer !== 'wind' ? (
            /* Batch SIMPLE-5, B3.1: one screen, the Weather map; its name in the pill's place (Charts is the wind's, so it shows on Wind). */
            <div className="windtop" data-wind-view={windView ?? undefined}>
              <p className="windtop__title" data-weather-map-title>Weather map</p>
            </div>
          ) : windViewOn ? (
            /* Batch SIMPLE-2, Section 5 (board Wind_Map): Map | Charts in the pill's place, the app's one segmented pill. */
            <div className="windtop" data-wind-view={windView ?? undefined}>
              <div className="ui-seg" role="tablist" aria-label="Wind views">
                {WIND_TABS.map((t) => (
                  <button key={t.id} type="button" role="tab" aria-selected={windView === t.id} className={`ui-seg__opt${windView === t.id ? ' ui-seg__opt--on' : ''}`} data-wind-tab={t.id} onClick={() => setWindView(t.id)}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          ) :
          /*
           * THE PILL NAMES THE PLACE AND THE DAY, and a tap goes to search it,
           * which is what a search pill is for. The venue bar this replaced
           * carried the same two facts in a row of its own.
           */
          /* Batch MAP2, Section 3: the place pill opens the spot search (search v2); Shoot setup is the +. */
          <button type="button" className="pill-venue" onClick={onSearch} aria-label="Find a spot">
            {/* Batch Flow, Section 2: the spot's name, the whole pill (the day is on the time bar). */}
            <span className="pill-venue__name">{awayLabel(venueNameLine, venue, viewBounds, units.distance === 'ft')}</span>
          </button>
        }
        onAdd={onShootSetup ?? (() => onPlacing(!placing))}
        adding={onShootSetup === undefined ? placing : false}
        /* Batch Flow, Section 2: the + is "Plan a shoot" (where's the shoot, the next setup), there only when Shoot is picked. */
        addLabel={onShootSetup === undefined ? undefined : 'Plan a shoot'}
        addHidden={planShoot === false || onHome !== undefined}
        menuHidden={onHome !== undefined}
        onBack={
          windViewOn || v3OffOn
            ? leaveWeatherMap
            : onHome === undefined
            ? undefined
            : () => {
                const to = mapBack(mapFrom)
                setMapFrom(null)
                if (to.kind === 'page') setPage(to.page)
                else onHome()
              }
        }
        onLocate={onLocate}
        locating={locating}
        locateNote={null}
        /* On the map the line under the chips says it in words, with the saved data's time: the dot would say it twice. */
        online={online || offlineStatus !== null}
      />

      {/* The one status line: where you are, no signal, the weather service, the backup nudge, special light on now; first that applies. */}
      {/* Batch Map A3: a triple tap on the status line or the chips' words shows the network debug lines (the home's, src/components/NetDebug.tsx). */}
      <div className="netdebug__tap" onClick={(e) => (e.detail >= 3 && !(e.target as Element).closest('button, a') ? setNetDebug(true) : undefined)}>
      <ChipRow
        chips={chips}
        active={page === 'tides' ? 'tide' : card.kind}
        onOpen={openChip}
        measureRef={measureChips}
        /* SIMPLE-8d-1c, 2: the plan map's tide chip names its station, under the strip. */
        when={planner && chips.some((c) => c.kind === 'tide') && tideStationLine(tide) !== null ? [stripLine, tideStationLine(tide)].filter((x) => x !== null).join(' · ') : stripLine}
        status={hardStatus ?? (nearUp ? null : softStatus)}
        statusAction={
          locateNote !== null
            ? { label: locating ? 'Finding you…' : 'Retry', onClick: onLocate }
            : hardStatus === null && !nearUp && backupReminder != null
              ? { label: 'Back up', whole: true, onClick: backupReminder.onBackup, dismiss: { label: 'Not now', mark: '×', onClick: backupReminder.onDismiss } }
              : undefined
        }
        onStatus={hardStatus === null && !nearUp && backupReminder == null && specialStatus !== null ? () => window.dispatchEvent(new CustomEvent(OPEN_SKY_EVENT)) : undefined}
      />
      </div>
      {netDebug ? <NetDebug onClose={() => setNetDebug(false)} /> : null}

      {sheet === 'full' ? null : (
      <MapRail
        threeD={threeD}
        onThreeD={labs3D || threeD ? toggleThreeD : undefined}
        threeDNote={threeDNote}
        bearing={mapBearing}
        heading={followHeading}
        onCompass={onCompass}
        onFeatures={() => (card.kind === 'layers' ? closeFeatures() : openCard('layers'))}
        featuresOpen={card.kind === 'layers'}
      />
      )}

      {/* Batch DRONE, Section 3: what the layer is read from, under the search, and the marker's hint and way home over the bar. */}
      {!v3On && (timelineUp || (weatherMapOn && weatherLayer === 'radar')) && layerSource !== null && sheet !== 'full' ? (
        <p className="lmark-source" data-layer-source data-chip-layer={weatherMapOn ? routeLayer ?? undefined : undefined}>
          {layerSource}
        </p>
      ) : null}
      {v3On && venueWindow !== null ? (
        <>
          {/* SIMPLE-8c, 1.6: the first-use tip, and the way back to the spot once the marker is moved, over the card. */}
          {tipOpen && !markerMoved ? <HoldTip onClose={closeTip} /> : null}
          {markerMoved ? (
            <button type="button" className="wmap-back lmark-back" data-back-to-spot onClick={() => setMarkerAt(null)}>
              ◎ back to spot
            </button>
          ) : null}
          {/* SIMPLE-8c, 1.5: ONE card for all three layers. */}
          <WeatherMapCard
            layer={chipLayer}
            range={mapRange}
            onRange={onV3Range}
            span={v3Span}
            at={v3At}
            /* The radar's newest scan IS now on Live ("Now 4:10p RADAR · LIVE"), however many minutes old it is. */
            now={radarLiveOn && newestScan !== null && v3At === newestScan ? newestScan : stripNow.getTime()}
            timeZone={tz}
            onAt={onV3At}
            stops={v3Stops}
            tag={v3Tag}
            asOf={v3AsOf}
            windUnit={units.wind}
            onHold={setScrubHeld}
          />
        </>
      ) : null}
      {!v3On && timelineUp && sheet === 'peek' && (holdHint || markerMoved) ? (
        <div className="lmark-hint" style={{ bottom: `${sheetHeight + dockHeight + 10}px` }}>
          {holdHint ? <p className="lmark-hint__words">Hold anywhere to move the marker</p> : null}
          {markerMoved ? (
            <button type="button" className="lmark-back" data-back-to-spot onClick={() => setMarkerAt(null)}>
              ◎ back to spot
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Batch K addendum, D: what weather is on the map, one chip under the top bar; ✕ turns it all off. */}
      {layerWords.length === 0 || sheet === 'full' ? null : (
        <div className="wxchip" role="status">
          <button type="button" className="wxchip__name" onClick={() => setCard({ kind: 'wxlayer' })}>{layerWords.join(' · ')}</button>
          <button type="button" className="wxchip__off" aria-label="Turn the weather layers off" onClick={allLayersOff}>✕</button>
        </div>
      )}

      {/* The dock is gone (Batch K addendum, D): Moon path and Cones are in Features, Calendar is Sky › Calendar, Viewfinder is in Features and the menu, Back to now is the ↺ on the time sheet. */}

      <BottomSheet
        /* Room for the time bar: its date line and its strip, measured, not the old one-line scrubber. */
        peekPx={timelineUp ? (!WIND_BAR_FIVE_DAY && (timelineLayer === 'wind' || timelineLayer === 'clouds') ? DAY_BAR_PEEK_PX : timelineLayer === 'wind' ? WIND_PEEK_PX : LAYER_PEEK_PX) : radarBarUp ? RADAR_PEEK_PX : PLAN_PEEK_PX}
        detent={sheet}
        onDetentChange={setSheet}
        onHeightChange={setSheetHeight}
        reservedBottom={dockHeight}
        reservedTop={topChrome}
        /* PLAN A SHOOT v2, 8 (plan2-78): the plan's map sheet in the brand look, glass as the Day sheet and the plan's cards, while the planner is up. */
        glass={PLAN_SHOOT_V2 && planner}
        peek={
          <div className="peek">
            {/*
              * PEEK IS THE SCRUBBER, AND A LINE ONLY WHEN THERE IS ONE.
              *
              * It used to be a summary, a full width primary and a secondary
              * row, 176px of it, while the scrubber sat in its own bar below.
              * Two bars for two things that are read together.
              *
              * THE SHOOT LINE IS GONE FROM THE IDLE PEEK. It read "Shoot
              * setup · 11:00-15:00 EDT · Brew River Dock Bar, Salisbury MD",
              * which is exactly what the venue bar says a hundred pixels
              * above it -- and the peek is at the top of the sheet, so every
              * card in the app started fifty pixels lower to make room for a
              * repeat. It comes back while a plan generates, because the step
              * count is reported nowhere else.
              *
              * WHAT IT IS NOT IS A LOST TAP TARGET: the grabber above raises
              * the sheet, and so does tapping any card the sheet is showing.
              */}
            {peekStatus === null ? null : (
              <button type="button" className="peek__line" onClick={onPeekTap}>
                <span className="peek__label">{peekStatus.label}</span>
                <span className="peek__value">{peekStatus.line}</span>
              </button>
            )}

            {/* Batch Beach, Section 5: the old horizontal layer strip at peek is gone; the layers button opens the Map sheet, one layers UI. */}

            {/*
              * THE TIME STRIP, ONLY WHERE TIME CHANGES THE READING.
              *
              * It used to be here unconditionally, which put a 250px time
              * panel above the layer tiles and above About. Which cards it
              * belongs on is one table in src/lib/sheetCard.ts rather than a
              * condition repeated at eleven call sites.
              */}
            {/* In 3D the time bar always shows: the light, the shadows and the sky all run on it. Batch I: not over Sky fire, Special or Calendar, which read their own events. */}
            {/* Radar on (8 Nov): its legend and timeline take the time bar's place here, up at every height of the sheet. */}
            {/* Only on the map's own view (the home card, the radar card): a card that reads a moment keeps its time strip (Batch N; the surface audit). */}
            {v3Shell ? null : radarBarUp ? (
              <>
                {/* Batch SIMPLE-2, Section 5: the bar's own chips over the radar's legend, so Wind · Radar · Clouds is one bar whichever is on. */}
                <div className="ltl ltl--radar" data-layer-timeline="radar">
                  <div className="ltl__row">
                    <LayerChips layer="radar" onPick={onTimelinePick} estimate={{ on: rainEstimate, onToggle: pickRainEstimate }} />
                  </div>
                </div>
                <RadarLegend key={radarOpened} estimate={rainEstimate} frames={radarFrameList} ready={radarReady} calls={layerCalls} strikes={layerNow?.strikes ?? []} timeZone={venueWindow?.timeZone ?? 'UTC'} rain={rainStrip} inches={units.distance === 'ft'} />
              </>
            ) : timelineUp && timelineLayer !== null && venueWindow !== null && scrubbedAt !== null ? (
              /* Batch DRONE, Section 3: the one timeline bar for wind, clouds and tide, docked in the time sheet's place. */
              <LayerTimeline
                layer={timelineLayer}
                span={span}
                at={scrubbedAt}
                now={stripNow}
                timeZone={venueWindow.timeZone}
                lat={venue?.lat ?? 0}
                lon={venue?.lon ?? 0}
                onAt={scrubTo}
                onNow={onBackToNow}
                onHold={setScrubHeld}
                onPick={onTimelinePick}
                wind={timelineLayer === 'wind' ? { hours: windHours, unit: units.wind, limitMps: ratedWindMps, levelFt: windLayerFt, onLevel: setWindLayerFt, model: windModel, onModel: setWindModel } : undefined}
                tide={timelineLayer === 'tide' ? { curve: tideWeek?.curve ?? [], extremes: tideWeek?.extremes ?? [], problem: tideProblem } : undefined}
                percent={timelineLayer === 'clouds' ? cloudHours : undefined}
                cloudLayers={timelineLayer === 'clouds' ? cloudLayerHours : undefined}
              />
            ) : ((!TIME_MATTERS[card.kind] || (card.kind === 'sky' && skyTab !== 'now')) && !threeD) || venueWindow === null || scrubbedAt === null ? null : (
              <TimeBar
                at={scrubbedAt}
                lat={venue?.lat ?? 0}
                lon={venue?.lon ?? 0}
                timeZone={venueWindow.timeZone}
                moon={moonOn}
                onAt={scrubTo}
                /* Batch K addendum, D: the ↺ is Back to now (the dock's job): the venue, north up, flat, the current time. */
                onReset={() => {
                  if (followHeading) onCompass()
                  handle.current?.setBearing(0)
                  handle.current?.setPitch(0)
                  if (venue !== null) handle.current?.flyTo(venue)
                  onBackToNow()
                }}
                onHoldReset={onShootWindow}
              />
            )}
          </div>
        }
        half={
          /*
           * ONE SUBJECT. The sheet shows exactly one card, because its
           * content IS a SheetCard and that union has one member at a time.
           *
           * WHAT THIS REPLACES: five sections in one scroll -- Conditions,
           * Sky, Sun curve, Layers, Hazards -- stacked, the first of them
           * 1937 px tall. Reading the wind meant scrolling past the tide, the
           * cloud, the airspace and the sun. See src/lib/sheetCard.ts.
           */
          <div className="sheet__card" data-card={card.kind}>
            {cardBody}
          </div>
        }
        full={null}
      />

      {/* The mode rail only. The scrubber moved into the sheet's peek. */}
      <div className="dock" ref={measureDock}>
        {footer}
      </div>
    </div>
  )
}
