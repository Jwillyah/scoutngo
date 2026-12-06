# Launch checklist (iPhone, and Android from SIMPLE-5)

Twenty checks, run by hand on the real iPhone, from the home-screen icon unless it says Safari tab. Each has what to do and what a pass looks like. "Automated by" names the browser audit (scripts/audit-*.mjs, listed in scripts/gate/run-audits.mjs) that covers part of it in a fake-network desktop browser. No audit has run on a real iPhone, so every item here still needs your hands.

Write "pass" or "fail + screenshot" next to each. Any fail stops the launch.

---

## 1. Cold open
Do: Force-quit the app. Open it from the home-screen icon.
Pass: The home shows within a few seconds. The spot name, the Weather tile and five tiles (Sky + Drone, Wind + Tide, Surf wide) are there. Tap any tile: it looks pressed at once and its page follows within about a beat, never a frozen screen; tapping twice opens one page. No blank screen, no error card, no spinner stuck for more than 10 seconds. The home does not scroll.
Automated by: home fit (audit-home-fit.mjs) and briefing (audit-briefing.mjs) for the layout; tap paint (audit-tap-paint.mjs) for tap → page at 4× CPU; service worker (audit-sw-update.mjs) for a cold launch. The real-phone speed is not automated.

## 2. Open after 6 hours
Do: Open the app, note the time on the weather strip, leave the phone locked for 6 hours or more (overnight is fine), then open the app.
Pass: The strip starts at the current hour, not 6 hours ago. Nothing says "now" about old data. Any value older than it should be shows its age ("from 9:12 AM") or a dash. The tiles are not blank.
Automated by: service worker (audit-sw-update.mjs) covers a new build being picked up. Stale data after hours is not automated.

## 3. Open offline
Do: Open the app once with signal. Turn on airplane mode. Force-quit. Open the app again.
Pass: The app opens. Sun, moon and the saved spot still show. Anything that needs the network shows a dash or "from <time>", never a zero or a made-up number. The map shows the tiles you looked at before.
Automated by: offline (audit-offline.mjs) and service worker (audit-sw-update.mjs).

## 4. Airplane mode on, then off
Do: With the app open on the home, turn airplane mode on. Wait 30 seconds. Turn it off. Wait 30 seconds.
Pass: While offline the data shows its age and the app does not crash or jump to another screen. After signal returns, the home refreshes by itself or on a pull or reopen, and the ages go away.
Automated by: weather (audit-weather.mjs) covers a failed request keeping the last value and its age. The return of signal on a phone is not automated.

## 5. 3D off by default on the iPhone (Labs)
Do: On a phone that never touched the switch, open Menu > Settings > Labs and read the "3D and Fly" switch. Open the map and look for the 3D button. Then switch it on, open 3D and Fly 10 times each (alternating), and note any reload.
Pass:
- The switch starts OFF on the iPhone, and the map has no 3D button.
- Switched on, every open works. Or it shows "3D needs more memory than this phone allows", with Back to 2D, and stays on 2D: no reload loop, and nothing reopens 3D until you tap Try again.
- 10 clean opens each for 3D and Fly is the bar for turning the default back on (src/config/flags.ts IOS_LABS_3D_DEFAULT_ON).
Automated by: menu (the default is off on an iPhone), 3d guard (a failure stays failed, no automatic retry), 3d context, 3d five (memory doesn't climb over repeated opens). None of these runs on a real iPhone's memory limit.

## 6. Storm-day screens
Do: On a day with storms in the forecast, or when the gate fixture is the only storm you have, compare against the storm fixture screenshots. Open the home, the Weather page, the map on the Radar layer.
Pass: Storms and lightning are said as facts with their source. The app does not tell you to leave, land or stay in. It never says an area is clear. The home may show a rain or storm line; the Weather page opens at the right hour.
Automated by: weather (audit-weather.mjs), map layers (audit-map-layers.mjs). The storm-day look itself is not automated; there is no storm fixture you can load on the phone.

## 7. Sunset window screens
Do: In the afternoon before sunset, open the home, then Sky (Sunset tab), then the Day sheet.
Pass: The home shows a gold moment card for the sunset when it is worth it. The Sky page opens on the answer in plain words (Go, Maybe or Skip) with the times. The Day sheet shows the golden and blue bands at the same times as the Sky page. Same number everywhere.
Automated by: sky page (audit-sky.mjs), sky fire (audit-skyfire.mjs), day sheet (audit-day-sheet.mjs), one number (audit-one-number.mjs).

## 8. Swell fixture
Do: At a coastal spot (Virginia Beach pier is the fixture spot), open the Surf tile, then each tab: Now, Week, Cams, Buoys.
Pass: Now shows a one-line surf call and the swell, tide and water numbers. Week shows days with bars. Cams lists cams with no duplicates (Sandbridge and VB Pier once each). Buoys shows buoy readings with their age. Missing values are dashes.
Automated by: tap in (audit-tapin.mjs) for the page layout; one surface (audit-surface.mjs). The numbers against the real sea are not automated.

## 9. Find a spot: open and close
Do: On the home, tap the spot name at the top. Type a beach name. Tap a result. Then open it again and close it without picking (Back, or the close control).
Pass: The picker opens at once with the search box ready. A search finds the place, picking it moves the home and the map to it. Closing leaves the spot unchanged. No black or empty sheet.
Automated by: taps (audit-taps.mjs), safari tab (audit-safari-tab.mjs), near banner (audit-near-banner.mjs) for the banner following the spot. Search against a real place name is not automated.

## 10. Back from every page
Do: From the home open each of these and go back with the on-screen Back (and the iPhone swipe-from-left-edge): each tile page, Weather, Sky, the map, Menu, Settings, About, Saved, Calendar, Day sheet, Plan a shoot, Viewfinder, Best sky near me.
Pass: Each Back returns to the screen you came from, never to a blank screen and never out of the app. Nothing is stuck under the status bar or home bar. Reaching the home again shows the same spot.
Automated by: reachability (audit-reachability.mjs), taps (audit-taps.mjs), menu (audit-menu.mjs), standalone (audit-standalone.mjs). A full walk with the iPhone edge swipe is not automated.

## 11. Radar play
Do: Open the map. In the bar at the foot choose Radar. Tap play.
Pass: The radar frames step forward in time, the clock on the bar changes with them, and it loops or stops at the end. Tap pause and it stops. The picture is not black. The words say how old the newest frame is.
Automated by: map layers (audit-map-layers.mjs), weather (audit-weather.mjs). Playback on a phone is not automated.

## 12. Wind layer at now and +24 h
Do: Open the map, choose Wind. Note an arrow and the speed. Drag the time bar (or tap a day tab) to about 24 hours ahead.
Pass: At now the wind is shown and labelled a forecast model, not "observed". At +24 h the arrows and numbers change, the time label shows the new day and hour, and the day bar shows a max for each day. Dragging with a finger down moves only the time, not the map. "now" brings you back.
Automated by: wind (audit-wind.mjs), gesture (audit-gestures.mjs), projection (audit-projection.mjs).

## 13. Saved spots: add and remove
Do: Menu > Saved. Add the current spot with a name. Reopen Saved and check it is there. Pick it from Find a spot. Then remove it.
Pass: It appears with its name and the count in the Menu row goes up. Picking it moves the app there. Removing it takes it out of both lists, and an undo is offered where the action can be undone. Nothing leaves the phone.
Automated by: menu (audit-menu.mjs), privacy (audit-privacy.mjs), what leaves (audit-leaves.mjs) for the privacy side. Add and remove are covered by unit tests only (src/components/savedLists.test.tsx), not a browser audit.

## 14. Day sheet share
Do: Menu > Plan a shoot (it opens the Day sheet first). Tap "Share as image". Share to Notes or Messages, or save to Photos.
Pass: A picture of the day sheet appears, then the iPhone share sheet. The picture shows the spot name, the date and the light bands, with no cut-off text. If the picture cannot be drawn, the note says so in words.
Automated by: day sheet (audit-day-sheet.mjs) covers the page and the picture dialog. The real iPhone share sheet is not automated.

## 15. Standalone and Safari tab
Do: Run checks 1, 9 and 12 once in a Safari tab and once from the home-screen icon.
Pass: In both, nothing important sits under the status bar or the home bar, no button is out of reach, and no label covers a control. The Safari tab bars do not hide the bottom buttons.
Automated by: standalone (audit-standalone.mjs), safari tab (audit-safari-tab.mjs), overflow (audit-overflow.mjs), label collision (audit-labels.mjs), clean map (audit-clean-map.mjs).

## 16. Refresh: open after 2 hours (SIMPLE-5)
**Waits for SIMPLE-5 Section 0 (the refresh engine), not on main yet (5 Dec).** Until it lands, run the Do steps and note what you see; the Pass words describe the engine's build.
Do: Open the app on Wi-Fi and note the times. Lock the phone for 2 hours or more. Open the app from the icon. Don't touch anything for 10 seconds.
Pass: The saved values show at once, a thin line runs at the top while it refreshes, and within 10 seconds every tile is fresh: no "x h ago" on any tile, the hour strip's Now is this hour, and no phrase has a time already gone ("clears 2p" at 4 PM is a fail). Sun, moon and tide never say "couldn't refresh". If a refresh fails there is ONE line at the top, "Couldn't refresh · showing 4:02 PM · Retry", and no Retry on the tiles.
Automated by: the refresh audit (scripts/audit-refresh.mjs), which lands with Section 0. Not automated on a phone that iOS suspended.

## 17. Refresh: open after airplane mode (SIMPLE-5)
**Waits for SIMPLE-5 Section 0 (the refresh engine), not on main yet (5 Dec).** Until it lands, run the Do steps and note what you see; the Pass words describe the engine's build.
Do: Open the app. Turn airplane mode on, force-quit, open the app: note the top line. Turn airplane mode off and wait 30 seconds without touching anything.
Pass: Offline there is ONE line, "Offline · saved at <time>", and the saved values. When the signal returns the app refreshes on its own and the line goes away.
Automated by: offline (audit-offline.mjs). The phone's own network change is not automated.

## 18. Refresh: pull on the home (SIMPLE-5)
**Waits for SIMPLE-5 Section 0 (the refresh engine), not on main yet (5 Dec).** Until it lands, run the Do steps and note what you see; the Pass words describe the engine's build.
Do: On the home, pull down once. Then open each tile's page and come back.
Pass: Every tile refreshes on one pull, Sky included (on 4 Dec Sky stayed "3 h ago" after a pull). Settings › Debug › Last errors lists any failed request with its endpoint, status, time and online state.
Automated by: the refresh audit (scripts/audit-refresh.mjs), which lands with Section 0.

## 19. Sky "look" at sunset (SIMPLE-5)
Do: An hour before sunset, read the Sky tile and the Sky page's Sunset tab. Stand where you can see the sun go down.
Pass: "look" names the direction the sun sets (about WSW in December in Virginia), never the opposite side. Colour on the other side is in words, "pink ENE (behind you)". "Color on now" shows only when the call is Likely and the gap toward the sun was seen in the last 30 minutes; otherwise "Sunset window now · color unlikely". After sunset the time reads "Sunset was …", never as if it's coming.
Automated by: sky page (audit-sky.mjs), one number; the 4 Dec Norfolk case is a unit test (tests/skyMiss1204.test.ts). The real sky is yours.

## 20. Search a business and paste a link (SIMPLE-5)
Do: Find a spot: type "Zekes restaurant Virginia beach". Then type a street address with no commas. Then paste a Google Maps link to any place (long form, from Share › Copy link opened in a browser).
Pass: Zeke's is found with its type and town. The address lands on the right street. The pasted link moves the app to that place, and nothing but the search query leaves the phone. A short maps.app.goo.gl link says it can't be read here.
Automated by: unit tests on recorded answers (tests/searchPlaces.test.ts: 24 of 30 measured, the bar of 27 not met; five local restaurants are not in OpenStreetMap). The live run is scripts/measure-search-places.mjs.
