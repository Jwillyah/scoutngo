/*
 * FLAGS: things that are cut from the screen but not deleted (Batch SIMPLE-1,
 * Section 1: "hide, don't delete"). Each is a const, off, with its code still
 * in the tree, so putting one back is changing one word. A flag is not a
 * setting: nothing reads it from the phone, and there is no UI for it.
 */

/**
 * The Drone page's Plan tab: turn back by, sun at 400 ft, sun in the lens,
 * lens fog, the flight-log import. OFF because the turn-back figure is not
 * verified (Jwilly, 18 Nov). With it off the tab is not drawn and no caller
 * can reach it: DronePage maps `plan` to Preflight (src/core/dronePage.ts
 * droneTabFor). It also carries the old "Preflight check" and "Plan the
 * flight" buttons, which come back with it.
 */
export const DRONE_PLAN_TAB = false

/**
 * The four one-line rows under the Wind tab's bars (Airspace · Battery · Sky ·
 * GPS). OFF: Airspace, Battery and Kp are Preflight's rows now, and the Wind
 * tab is the wind.
 */
export const DRONE_WIND_ROWS = false

/**
 * The Tide page's old body (Batch Pages, Batch N: the day's curve you can
 * scrub, four tiles, the mirror-morning list) as the page itself. OFF: the
 * Tide page is the tap-in skeleton now (Batch SIMPLE-2, Section 1, board
 * Page_Tide), and the old body is what "More details ›" opens, unchanged.
 * On, the old body opens first and there is no skeleton page.
 */
export const TIDE_PAGE_OLD_FIRST = false

/**
 * Batch SIMPLE-2, Section 0: the planner's other doors, the ones SIMPLE-1
 * kept beyond Menu › Plan a shoot and the explicit "Plan a shoot ›" / "Plan ›"
 * buttons: the map's Features › Plan a shoot tool, Now › Plan here, the
 * Viewfinder's "Set up a place". OFF: the map
 * is a map, and the planner opens from the Menu and the Plan buttons only
 * (src/lib/planner.ts). On, each of those taps opens it again.
 */
export const PLANNER_EXTRA_DOORS = false

/**
 * The Drone page's SIMPLE-1 layout (a swiped Wind · Airspace · Preflight
 * track with its own pill and a foot with two buttons). OFF: the Drone page is
 * the tap-in skeleton now (Batch SIMPLE-2, Section 4, board Drone_Preflight):
 * tabs Preflight · Wind · Airspace, opening on Preflight. The tab contents
 * are the same either way.
 */
export const DRONE_PAGE_OLD_LAYOUT = false

/**
 * The Weather page's old body (the hours strip, six tiles, the 7 days, the
 * radar strip, the marine line). OFF: the Weather page is the tap-in skeleton
 * now (Batch SIMPLE-2, Section 4, board Page_Weather), and the old body is what
 * "More details ›" opens, unchanged. On, the old body opens first.
 */
export const WEATHER_PAGE_OLD_FIRST = false

/**
 * Addendum 5, F5: the Weather page as two pages, the tap-in skeleton ("Now ·
 * 18 h line", four rows) with "More details ›" opening the tile grid (Batch
 * SIMPLE-2, Section 4; WEATHER_PAGE_OLD_FIRST then picks which opens first).
 * OFF: ONE Weather page: the headline, the hour strip, one chart (labelled,
 * the fog window shaded), the six tiles, the 7 days, the radar; every door
 * lands on it (src/lib/weatherDoor.ts). On, the two pages come back unchanged.
 */
export const WEATHER_TWO_PAGES = false

/**
 * Batch SIMPLE-7, Section 1, W1: the Weather page AND the Just weather home as
 * mockup A "Sky Glass" (docs/mockups/simple7/wx_A.png): the drawn sky behind,
 * glass cards, the summary in sentences, 48 hours, 7 days, the radar, eight
 * tiles (src/components/WeatherGlass.tsx). ON. Off: Addendum 5's one page and
 * H1.1's Just weather home come back unchanged. On, the old one page is still
 * what Feels like, UV, Humidity and Visibility open (its hour chart), what the
 * fog line's door opens (its fog window) and what an hour of the home's strip
 * opens (that hour).
 */
export const WEATHER_GLASS = true
/** SIMPLE-8, 4.3: the Weather page's Averages tile ("+4° above the usual high") is off: the app fetches no climate normals (decided 9 Dec, skip for v1). */
export const WEATHER_AVERAGES_TILE = false
/** SIMPLE-8b, 1.11 (9 Dec 5:58 PM): the Weather page said "near Norfolk" twice, the header's "near Norfolk · now" and the hero's own name over the temperature. OFF: the header alone says where; the hero's name (and its tap to change the spot) is kept behind this. */
export const WEATHER_HERO_SPOT = false

/**
 * Batch SIMPLE-8, item 3 ("Weather page"; phone check 8 Dec 7:59 AM): an hour
 * of the home's strip put THAT hour in the Weather page's header ("10 AM ·
 * Few clouds · 48° · 7 kt") with a "Back to now" button, while the tiles
 * under it said now ("Clear · 12 kt NNE"): it read as a contradiction. OFF:
 * the header always says now and there is no "Back to now"; an hour of the
 * home's strip opens the Sky Glass page with that hour highlighted in its
 * 48-hour strip, its values said there, and a tap on an hour of that strip
 * does the same. On: the old one page with the hour in its header and "Back
 * to now", unchanged.
 */
export const WEATHER_HOUR_HEADLINE = false

/**
 * The Surf page's old body (the headline, the day's range chart, the buoy
 * card, the cam link, the week, the field report) as the page itself. OFF:
 * the Surf page is the tap-in skeleton now (Batch SIMPLE-2, Section 4, boards
 * Surf_Now and Surf_Cams: tabs Now · Week · Cams · Buoys), and the old body is
 * what "More details ›" opens, unchanged. On, the old body opens first.
 */
export const SURF_PAGE_OLD_FIRST = false

/**
 * POLISH-3 3: the blue Surf detail page (src/components/SurfPageV2.tsx
 * SurfBody in the DetailShell: the headline, the range chart, the buoy card,
 * the cam, the week, the field report), what the Surf page's "More details ›"
 * opened. OFF: no way in; the Surf page (src/components/SurfGlass.tsx) carries
 * the "range, not a promise" chart with its buoy dots itself (the same
 * component, src/components/SurfRangeChart.tsx), and its Buoys tab is the full
 * buoy list with travel times; "More details ›" is not drawn. The code stays.
 * On, the button and the page come back unchanged (SURF_PAGE_OLD_FIRST then
 * picks which opens first).
 */
export const SURF_DETAIL_PAGE = false

/**
 * Batch SIMPLE-2, Section 2: the Batch M home (Today · Tomorrow · Week
 * pages, its cards with charts, the "Next:" line, the Radar / Viewfinder /
 * Preflight button). OFF: the home is the tile home (src/components/
 * TileHome.tsx, boards Home_P_*). On, the old home comes back unchanged.
 */
export const HOME_OLD = false

/**
 * Batch SIMPLE-2, Section 3: the menu's live cards (the spot, Weather, Surf,
 * Wind, Tide, Sky, Drone) and its Cams and Kit rows, each a second way to a
 * page the home's tiles open (docs/batches/simple-audit.md, section 3). OFF:
 * the menu is the eight rows of board Home_Menu (src/lib/menu.ts MENU_LIST).
 */
export const MENU_CARDS = false

/**
 * Batch SIMPLE-2, Section 2: Batch M's "pick any" activities (the sheet with
 * Continue and Settings' five toggles). OFF: one persona, one tap
 * (src/lib/persona.ts). On, the multi-pick sheet and toggles come back; they
 * write the persona's store (src/lib/activities.ts), the first pick leading.
 */
export const ACTIVITY_MULTI = false

/**
 * Batch SIMPLE-6, H4: the SIMPLE-2 one-tap "What do you do outside?" (five
 * rows, a tap picks one and goes on, "Not now") and Settings' one-answer
 * rows. OFF: pick all that apply (src/components/ActivityPicker.tsx
 * PicksPicker, Done and "Show me everything"), and Settings › What I do the
 * same toggles with "Show on home". On, the one tap comes back; it writes
 * the same store (src/lib/persona.ts writePersona).
 */
export const PICKER_ONE_TAP = false

/**
 * SIMPLE-8b 1.12 (10 Dec fresh-install test): the first run's order is
 * "What do you do outside?" → "Where do you go outside?" → the home. ON: the
 * landing's Open brings the picker first on a phone that never answered it
 * (src/lib/persona.ts pickerDue); Done or "Show me everything" goes on to the
 * where page, whose ‹ comes back to the picker. OFF: Batch M's order, where
 * first and the picker over the home after the first spot (still the way a
 * phone that skips the where page, a pin dropped on the map, is asked).
 */
export const WHAT_BEFORE_WHERE = true

/**
 * Batch SIMPLE-2, Section 4: the old Sun · Moon · Night page (Batch DRONE,
 * Section 4; src/components/SunMoonNightPage.tsx) as a page of its own. OFF:
 * it folds into the Sky page's Tonight and Night tabs (mockups Sky_Tonight,
 * Sky_Night), and a call that would open it opens Sky › Night instead. On,
 * the old page opens as before and Sky › Night's "More details ›" reaches it.
 */
export const SKY_SUN_MOON_NIGHT_PAGE = false

/**
 * Batch SIMPLE-2, Section 5 (boards Wind_Map, Wind_Charts): the Wind page v2
 * (src/components/WindPageV2.tsx: the compass dial, the next 12 hours, its
 * Data | Map toggle) as what Wind opens. OFF: Wind is the map, on the wind
 * layer at now with the marker on the spot, and Map | Charts at its top;
 * Charts is the tap-in skeleton (src/components/WindCharts.tsx), and the old
 * page is what its "More details ›" opens, unchanged. On, Wind opens the old
 * page first, as before.
 */
export const WIND_PAGE_OLD_FIRST = false

/**
 * SIMPLE-8, 4.12 (decided 9 Dec, 8:34 AM; mockups docs/mockups/wind_A.png,
 * wind_A2.png): ONE Wind page with two tabs, Map | Charts. Charts is the one
 * page's body (src/components/WindChartsBody.tsx), and Surf › Wind (the Wind
 * page v2's place among Surf · Tide · Wind · Buoys) draws the same body with
 * the beach card first and no Data | Map toggle; its map icon is the Wind
 * map. OFF: Charts is the tap-in hero, bars and rows again, and Surf › Wind
 * the v2 page with its compass and its Data | Map toggle.
 */
export const WIND_ONE_PAGE = true

/**
 * SIMPLE-8, 4.12: Wind › Charts' "More details ›" row (it opened the Wind
 * page v2, a third wind page). OFF: no row; the code is kept. On, the row
 * comes back and opens the v2 page as before.
 */
export const WIND_CHARTS_MORE = false

/**
 * Batch SIMPLE-3, Section 5b (board Wind_Bar_8): the map's wind and clouds
 * bar as day tabs over one day of 24 hourly bars (src/components/LayerTimeline.tsx,
 * src/core/dayBar.ts). OFF: the day bar. On, the Batch SIMPLE-2 bar comes back:
 * five days squeezed into one strip, an arrow every sixth hour, the flag on
 * the thumb. The tide's bar is the five-day strip either way.
 */
export const WIND_BAR_FIVE_DAY = false

/**
 * SIMPLE-8c, 1 (decided 9 Dec; boards docs/mockups/map3r.png, map3w.png,
 * map3x.png): the Weather map, map first. ON: the chip row Wind · Rain ·
 * Clouds beside ‹ back, the answer bubble on the dot-and-ring marker, one
 * bottom card (Play, the big time and its tag, Live · 24 h · 3 days, one
 * slider, the scale). OFF: the old timeline bar with its day chips and hour
 * strip, the radar legend in the sheet, Map | Charts and the readout card,
 * unchanged (1.5: "drop the day chips and the hour bar strip", hidden here).
 */
export const WEATHER_MAP_V3 = true

/**
 * SIMPLE-8c decisions (11 Dec evening, 1): "Keep the Off chip in the map chip
 * row and remove More › Off." OFF: the layer bar's ⋯ menu has no "Layers off";
 * the chip row ends with Off instead (LayerChips, as the Weather map's
 * WeatherChips). ON: the ⋯ menu's "Layers off" comes back and the row has
 * three chips, as before.
 */
export const MORE_MENU_OFF = false

/**
 * Batch SIMPLE-3, Section 4 (board Day_Sheet): ☰ › Plan a shoot opens the Day
 * sheet (src/components/DaySheetPage.tsx), and its "Add positions ›" is the
 * planner, unchanged. OFF: Plan a shoot opens the planner directly, as before.
 */
export const DAY_SHEET_FIRST = true

/*
 * Batch SIMPLE-3, Section 3.2 (mockups Sky_Sunrise2, Sky_Sunset2): the Sky
 * page's Sunrise and Sunset tabs draw the sky scene (src/components/
 * SkyScene.tsx: every layer at its height, lit undersides, fog, water or
 * land). ON: SIMPLE-2's flat picture (src/components/SkyPicture.tsx) instead.
 */
export const SKY_PICTURE_FLAT = false

/**
 * Batch SIMPLE-4, Section 0 (field 29 Nov: Fly reloaded the app out of
 * memory, then Safari's "A problem repeatedly occurred"): Labs › 3D and Fly
 * starts OFF on an iPhone or iPad, and on elsewhere. Turn this to true once 3D
 * and Fly have each passed 10 opens in a row on a real iPhone, written down
 * in docs/batches/simple4-decisions.md. A choice made on the phone, either
 * way, wins over it (src/core/lite3d.ts labs3DOn).
 */
export const IOS_LABS_3D_DEFAULT_ON = false

/**
 * Batch SIMPLE-4, Section 5.8 (Jwilly, 30 Nov 4:02 PM): the "N of 5" badge
 * beside the Sky color verdict. OFF: the call is the call; how many models
 * agree is in "Why", behind Settings › Show forecast details. On, the badge
 * comes back beside the verdict.
 */
export const SKY_AGREE_BADGE = false

/**
 * Batch SIMPLE-5, Section 2 (Jwilly, 4 Dec): the home's Fish tile, and the
 * Water tile the Fish persona swapped in for Drone. OFF: the home is five
 * tiles in one order for every persona, Weather (wide) · Sky + Drone · Wind +
 * Tide · Surf (wide) (src/core/homeTiles.ts tileOrder). The tide turn and the
 * moon are on the Tide page; the tile's code stays in the tree. On, the
 * six-tile, persona-ordered home comes back.
 *
 * Addendum 6, G3 (6 Dec): this is the Fish flag for the whole app, not just
 * the tile. Off, Fish is also out of "What do you do outside?" and Settings ›
 * What I do (src/lib/persona.ts personasShown, src/lib/activities.ts
 * activitiesShown), and a stored Fish persona reads as not yet answered.
 * src/components/fishHidden.test.tsx and scripts/audit-pages.mjs hold it.
 */
export const HOME_FISH_TILE = false

/**
 * Addendum 6, G5: the home's fog moment card ("FOG NOW · Fog on the beach",
 * src/core/homeTiles.ts fogMoment). OFF: the fog is a line of the home's one
 * alert strip (src/core/alertStrip.ts), not a second card. On, the card comes
 * back (still through src/core/fogRisk.ts fogSay) and the strip keeps its line.
 */
export const HOME_FOG_MOMENT = false

/**
 * Addendum 6, G5: the home's NWS warning moment card (Batch SIMPLE-4, 3.6,
 * src/core/homeTiles.ts warningMoment). OFF: a warning in force is the alert
 * strip's red line, with its window and its text a tap away; the card said
 * the same thing a second time. On, the card comes back above the tiles.
 */
export const HOME_WARNING_MOMENT = false

/**
 * SIMPLE-5 addendum 6, G4: "Try Beach · Park · Lake" on the empty first page
 * of "Where do you go?" (Batch CORE, Section 6.5). OFF: the page is the
 * title, the search, "Use my location once" and Your spots; a chip that types
 * "beach " led straight to "Beach, North Dakota". On, the chips come back.
 */
export const PICKER_TRY_CHIPS = false

/**
 * SIMPLE-5 addendum 6, G4: the picker's All · Spots · Beaches · Towns tabs.
 * OFF: every answer already sits under its group's heading (Spots, Beach
 * accesses, Towns…), at most 6 and 4 a group, on one scroll; a tab only hid
 * rows, never found more, and took a row above the answers. On, they come
 * back, and Beaches holds our own spots too (src/core/spotSearch.ts inChip).
 */
export const PICKER_TABS = false

/**
 * SIMPLE-5 addendum 6, G4 ("the top half is empty"): the first run's title,
 * search and Try chips sat mid-screen (Batch DRONE, Section 6.6). OFF: they
 * start at the top like every page. On, the mid-screen block comes back.
 */
export const PICKER_FIRST_MIDSCREEN = false

/**
 * SIMPLE-6, H3 ("Use my location once" goes straight home): the list step
 * after the location (the six nearest spots and "Right here", SIMPLE-5 G4).
 * OFF: the tap opens the home at the place itself, and the nearest spots are
 * the home's spot ⌄ (Nearby, then Your spots, then the search). On, the list
 * step comes back.
 */
export const PICKER_LOCATE_LIST = false

/**
 * SIMPLE-5 addendum 5, F4: Surf › Cams' big preview box (CamBig, and the
 * pick-then-tap-again list, src/components/SurfCams.tsx). OFF: the list is
 * the page, and one tap on a row opens the owner's own page (the same link
 * out), the last one opened starred at the top. The box was empty for every
 * cam (none may play in the app), so it cost a tap and showed nothing. On,
 * the box and the picking list come back.
 */
export const SURF_CAM_PREVIEW = false

/**
 * Addendum 5, F1 + E5: the "Refreshing" pill a released pull showed for 1.2 s.
 * OFF: the one refresh indicator is the thin line at the top of the home
 * (src/components/RefreshLine.tsx), shown only past 400 ms; on 6 Dec 8:59 the
 * pill and "Offline · forecast from 8:53 AM" showed at once. The pull's own
 * "Pull to refresh" / "Release to refresh" stay while the finger is down. On,
 * the pill comes back after a release.
 */
export const HOME_PULL_REFRESHING_PILL = false

/*
 * Batch SIMPLE-6, H8 ("Radar: no fake rain", 6 Dec 4:20 PM near Norfolk). The
 * radar layer drew the GOES infrared picture under its rain at 45 % opacity
 * (aa40db3, Batch K "radar over cloud"). NASA's infrared tiles colour cold
 * cloud tops green and blue, the radar's own light-rain colours: under a dry
 * mid deck the 3:30 PM frame read as rain over all of Hampton Roads. Only
 * frames older than the satellite's latency had a picture, so the newest scan
 * and the nowcast looked clean. Off: the Clouds layer is where the satellite is.
 */
export const RADAR_CLOUD_UNDER = false

/**
 * Batch SIMPLE-6, H5: the pull's words, "Pull to refresh" / "Release to
 * refresh", the pill that moved down OVER the Weather tile's hour strip while
 * the page stayed still (6 Dec 4:17 PM). OFF: the page slides down and one
 * small spinner turns in the gap above it (src/core/pullGesture.ts,
 * src/components/PullIndicator.tsx). On, the pill comes back as well.
 */
export const HOME_PULL_WORDS = false

/**
 * SIMPLE-8, 3.1 and 4.13: the home header's "SURF FIRST" / "WEATHER FIRST"
 * pill (and "Drone first", "Everything") is jargon and took the header's
 * room; ☰ › Settings › What I do changes it. OFF: the pill shows only on a
 * phone that has picked nothing yet ("Pick yours", the first run's way in).
 * On, every mode's pill again.
 */
export const HOME_PERSONA_PILL = false

/**
 * Batch SIMPLE-6, H5: the app's own pull in a Safari or Chrome TAB. OFF: the
 * pull is the installed app's only (src/lib/displayMode.ts); a tab relies on
 * the refresh on open, on return and every 10 min (src/lib/freshness.ts).
 */
export const HOME_PULL_IN_TAB = false
/**
 * SIMPLE-7, S2.3 ("Surf page = mockup surf_A.png"): the Surf page as the
 * tap-in skeleton (src/components/SurfTapIn.tsx: tabs Now · Week · Cams ·
 * Buoys, the hero, rows Best · Tide · Swell · Water). OFF: the Surf page is
 * the Sky Glass page (src/components/SurfGlass.tsx), the Weather page's
 * drawn sky and glass cards, one answer on top and the cards under it. On,
 * the tap-in page again, unchanged.
 */
export const SURF_TAPIN_PAGE = false

/**
 * SIMPLE-7, S2.3 ("Remove the little horizon line drawing, confusing"): the
 * cam rows' horizon line with the sun and moon on it (src/components/
 * SurfCams.tsx CamHorizonArt). OFF: no drawing on a cam row; the row says
 * which way the cam faces in words. On, the drawing again.
 */
export const CAM_HORIZON_ART = false

/**
 * SIMPLE-8, 1.2 ("Remove the empty card beside it"): a Surf page tile with
 * nothing to say (the Swell tile when the read has no parts) is not drawn;
 * the tile left alone on its row takes the row. On, the empty tile with its
 * "the forecast did not say" again.
 */
export const SURF_EMPTY_TILES = false

/**
 * SIMPLE-7, S2.10 (mockups sky_A.png, sky_night_A.png): the Sky page in the
 * Sky Glass style. On: Sunset / Sunrise open on the call, the Color tonight
 * card (the best-spot map, Color tonight's own kept answer; a tap opens the
 * full page), The light, the Why · Call today · Moon · Cams tiles and "How was
 * it?"; the light rows, the drawing, the why lines and the station rows sit
 * behind More details. Night: one computed answer, the next moment, the two
 * weeks and the Dark nights · Meteors · Milky Way · Full moon tiles. Now: Rare
 * light only when it fires. OFF: the SIMPLE-5 rows layout, unchanged.
 */
export const SKY_GLASS_PAGE = true

/**
 * SIMPLE-7, S2.9 item 3 and S2.10: the home's drawn sky (TileHome) is W1's
 * engine (src/components/SkyGlass.tsx, src/lib/useSkyGlassNow.ts), the same
 * the Weather and Sky pages draw, so the three always match. The ground class
 * (home--golden …) stays src/core/liveSky.ts's. OFF: the live-sky drawing
 * (src/components/LiveSky.tsx), unchanged. Settings › Live sky off still
 * draws nothing.
 */
export const HOME_SKY_GLASS = true


/**
 * SIMPLE-5 addendum 4, E2 ("Wind: keep Map + Charts, ONE Charts page"): the
 * Surf · Tide · Wind · Buoys tabs' Wind opening its own data page (the Wind
 * page v2, src/components/WindPageV2.tsx). OFF: that tab opens the one Wind
 * page on its Charts view (src/components/WindCharts.tsx), the same page the
 * home's Wind tile reaches, and its Back returns to the tab it came from
 * (src/lib/detailTabs.ts detailSwitch). On, the tab opens the v2 page again.
 */
export const WIND_TAB_DATA_PAGE = false

/**
 * SIMPLE-5 addendum 4, E2: the Wind page v2's compass circle (the satellite
 * picture under it) drawn with no beach: "No beach within 4,921 ft to draw".
 * OFF: the circle is drawn only at a real beach, with the coastline under it
 * and the beach line on it (src/core/windDial.ts dialShown); elsewhere it is
 * gone. On, it comes back everywhere.
 */
export const WIND_DIAL_INLAND = false

/**
 * SIMPLE-5 addendum 3, D3 ("One Tide page, merge, don't add"): the Tide
 * page's "More details ›", the old body (today's curve, four tiles, the
 * mirror-mornings list) as a second Tide page with its own headline and
 * chart (8:44 PM, 5 Dec: "Low 2:31a" there, "Falling" here). OFF: one Tide
 * page (src/lib/tidePage.ts tidePageModel), the same from the home's tile
 * and the Surf · Tide · Wind · Buoys tabs, with no More details. On, the
 * second page comes back behind More details, unchanged.
 */
export const TIDE_MORE_DETAILS = false

/**
 * SIMPLE-8, 4.10 (Tide page C, 9 Dec): the Tide page's old rows (Next low,
 * Next high, Range with the moon, Mirror morning, Station, Water) under the
 * curve. OFF: the page is the Now line, the curve, Good windows, the next
 * three highs and lows, Next 7 days and the source line with the station;
 * the mirror morning is a day's line on the 7-day page. On, the rows come
 * back under the curve, unchanged (src/lib/tidePage.ts still builds them).
 */
export const TIDE_PAGE_ROWS = false

/**
 * SIMPLE-5 addendum 3, D2 ("Test flight on the Drone page"): Fly's door on
 * Drone › Preflight only while Settings › Labs is on, worded "Plan the
 * flight". OFF: "Test flight" is on Preflight on every phone, and the tap
 * lets the guards decide per device (src/components/PlanMode.tsx no3D: Labs
 * off says so, a phone that ran out of memory gets "3D needs more memory than
 * this phone allows · Back to 2D", never a reload). On, the old door again.
 */
export const DRONE_FLY_LABS_ONLY = false

/*
 * SIMPLE-8, 4.2: the public "Our record" page (src/components/OurRecordPage.tsx,
 * src/lib/ourRecordData.ts). Off: nothing opens it and nothing asks for its
 * file until the job that writes the file is placed and the page has a place
 * in the app (docs/our-record.md, open questions 1 and 3, Jwilly's).
 */
export const OUR_RECORD_PAGE = false

/**
 * SIMPLE-8d-1b, 2 (shoot trim, 11 Dec walkthrough): the plan map's sheet does
 * one job, where to stand. ON: Lightning, Warnings and Storm tracks (the
 * weather map's job), the Labels switch (labels stay on), Terrain shading
 * ("flat here") and the duplicate 3D in Map style (the map's own 3D button
 * stays) are hidden; Airspace only with a drone in the plan (Drone or Both).
 * Off, every row is back as it was. Hidden, not deleted.
 */
export const PLAN_MAP_TRIM = true

/**
 * SIMPLE-8d-1c, 2 (shoot trim, "Tapping a chip opens the weather map (or the
 * tide page) and back returns to the plan"): on the plan map, Sunrise opens the
 * plan's Sun, moon, night page (its light card works with no signal), Wind the Weather map on Wind, Sky the Weather map on Clouds, Tide
 * the Tide page (src/lib/planChips.ts planChipDoor); Back is the plan, its
 * positions as they were. ON since SIMPLE-8d-1d, 2: the safari tab audit holds
 * Sunrise to that page and Sky to the Weather map, the planner audit walks
 * each door and Back, and the offline audit opens the light card from it with
 * no signal. Off, the plan map's chips open what they did before (Golden the
 * sun, moon and night page, Cloud the Sky page).
 */
export const PLAN_CHIP_DOORS = true

/**
 * SIMPLE-8d-2c 1 (Jwilly, 22 Dec: "the week strip replaces the old 7-day chart
 * on the Surf page"): the Surf page's Week card is the day view alone, the
 * strip on top (src/components/SurfGlass.tsx DayView). OFF: the old 7-day
 * range chart (WeekRange) is hidden, not deleted; true draws it under the day
 * view again, as SIMPLE-8d-2b 4 had it.
 */
export const SURF_WEEK_RANGE_CHART = false

/**
 * SIMPLE-8d-2c 2.1 (truth 22 Dec): a sunrise or sunset spot qualifies only
 * when its view faces the sun at the event (src/core/bestSky.ts facesTheSun:
 * within ±60°, or inside its own wider open view). OFF: the 7 Dec ranking,
 * where a spot facing away could be the pick on cloud lit overhead (Rudee
 * Inlet at sunset, "faces away from the sun").
 */
export const SKY_FACE_SUN_ONLY = true

/**
 * PLAN A SHOOT v2 (27 Dec; patch plan2-12, sections 1 and 2, boards PS_Pick and
 * PS_Kit): the Day sheet's "Add positions ›" opens Pick the shot
 * (src/components/PickShotPage.tsx) on the Day sheet's own day and spot, and
 * "Plan this ›" hands the map the picked moment (src/core/shootPlan.ts
 * mapHandoff): its day, an hour either side, the time bar on the moment, the
 * planner's shoot card up. The kit is a sheet over it, asked once
 * (src/components/KitSheet.tsx). ON. Off: "Add positions ›" opens the old
 * setup wizard as before (the 22 Dec test: the day picked was dropped and the
 * map opened on today), unchanged.
 *
 * Section 8 (patch plan2-78): the old flow is behind this flag too. On,
 *   - Drone › Preflight's "Plan a shoot ›" and Sky › Night's "Plan ›" open
 *     Pick the shot on their own day (Sky Night's moment already picked,
 *     src/core/planDoor.ts), not the wizard on today;
 *   - Menu › Kit, Settings › Camera + lenses and Drone, and the map's Edit
 *     kit open the Kit sheet over the screen (KitSheet `over`), not the old
 *     Kit drawer (src/components/KitProfile.tsx: its "02", its squares,
 *     "Shelve"; still the wizard's own drawer);
 *   - the plan's map sheet is glass (BottomSheet `glass`, app.css
 *     .sheet--glass) while the planner is up, not the navy panel;
 *   - Menu › Plan a shoot with no place yet opens the search, not the wizard.
 * Off, every one of them is as it was. Nothing is deleted.
 */
export const PLAN_SHOOT_V2 = true

/**
 * PLAN A SHOOT v2: Pick the shot › Other time › "Set up place and window by
 * hand ›" opens the old setup wizard (Where · When · How). ON, and since
 * section 8 (plan2-78) the ONLY way into the wizard with PLAN_SHOOT_V2 on
 * (the first run's pin aside, src/lib/planner.ts FIRST_PIN): the audits that
 * walk the wizard go this way, scripts/preflight.mjs goToStage('setup') and
 * openPlanner, used by audit-api-urls, audit-callsheet, audit-labels,
 * audit-locate, audit-offline, audit-overflow, audit-safari-tab and
 * audit-surface. Off, the wizard has no door with PLAN_SHOOT_V2 on.
 */
export const PLAN_V2_BY_HAND = true
