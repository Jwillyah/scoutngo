# Batch SIMPLE-8c · Weather map redesign · (run after 8b leftovers land)

**Rules:**
- orchestrator, **max 3 agents at a time**, one gate at a time;
- quiet load, 45-min gate limit, two strikes parks the piece as a patch;
- contact sheets at 390×844 + 412×915 + largest text size;
- hard stop 7 h;
- hide, don't delete; model proposes, code computes; nothing about the user leaves the phone.

Mockups (copy into docs/mockups/): map3r.png (Rain, 3 ranges), map3w.png (Wind/Clouds/Rain cards), map3x.png (Windy-style wind + rain over clouds). Rejected, for reference only: map7_both.png (day chips), map7b_both.png (scrolling tape), map5_all.png (5 layouts; E was chosen).

## P0 · SOLVED 11 Dec 8:32 AM: cause was Settings › Cellular › Safari switched OFF on Jwilly's phone (Home Screen apps use Safari's cellular permission). Turned on → works. Remaining P0 work: only (a) the on-phone Debug log and (b) the clear message when the installed app gets no response while the phone has a connection: "Can't reach the internet from the app. Check Settings › Cellular › Safari is on." + Retry; (c) show the last cached forecast with "as of …" instead of dashes. Skip the deep cellular investigation below.

## (old) P0 · The app doesn't work on cellular (10 Dec 12:01 PM + 1:22 PM, LTE and 5G) · DO THIS FIRST
On LTE and 5G, every network call fails while everything computed on the phone works:
- The temp shows "…", the hours show "—", and the page says "Reading the forecast…" forever;
- "No 7 days: Could not reach the weather service.";
- "Radar did not answer.";
- "Couldn't refresh · Retry";
- Sunset 4:48 and the Moon (local math) show fine.

On WiFi the same build works. The S2.1 cellular fix in SIMPLE-7 didn't solve it.

**Find the real cause, don't guess:**
1. Every network call (our /api, Open-Meteo, radar, NOAA, NWS) logs to the on-phone Debug log: URL host, status, error type (timeout / abort / DNS / CORS / TLS / offline flag), time taken, and whether the service worker answered. Settings › Debug shows the last 50 with a "Copy" button. Nothing personal in it (hosts and timings only).
2. Check for things that fail only on cellular:
   - fetch timeouts or AbortControllers under ~10 s (cold cellular often takes 3–8 s);
   - logic that reads navigator.connection / Save-Data / effectiveType and skips or downgrades fetches;
   - the "offline" flag being set from navigator.onLine or a failed ping, then blocking all requests;
   - the service worker returning an error instead of going to the network;
   - IPv6-only carrier networks (T-Mobile, Verizon use NAT64): any hard-coded IPv4 address or host without IPv6/AAAA;
   - iCloud Private Relay (on by default on cellular in Safari): any host that blocks Private Relay egress IPs, and our /api edge functions behind it.
3. Reproduce in Playwright with WebKit + Chromium under "Slow 3G" and "Fast 3G" throttling, plus a 4 s added latency on the first request. Fix until home loads in under 8 s on Fast 3G.
4. Fallbacks: one retry with backoff before showing an error; show the last cached forecast with "as of 11:40 AM" instead of dashes; the error line says which source failed in plain words.
5. **Gate:** Jwilly checks on the phone on LTE with WiFi off, Safari tab and installed app, Private Relay on and off. Report the Debug log lines before and after.

## 0 · From the 8b leftovers run (all landed, 1471d74) · decisions 11 Dec
- Planner ring 26 px inside a 44 px drag box: OK.
- Renamed spots that read as a bare street or condo keep their town: "Del Mar · 17th St", "C Street · Ventura".
- Rain %: ONE threshold everywhere, 20% (home strip and Weather page show the same hours).
- The "only on this phone" nudge counts saved PLANS only, not starred spots; wording "5 plans only on this phone".
- The planner's own "Add to calendar, with alarms" carries the plan link too (same as Saved › This plan).
- Missing screenshots from that run (Saved drawer, first-save line, Add to calendar): fix the shot script's menu lookup and include them in this run's contact sheet.
- Drone "7p" clipped label: still open; reproduce at 390×664 with the largest text size.

## 1 · Layout (decided 9 Dec): map first, controls under 15% of the screen
1. **Map fills the screen.** Remove the big readout box left of the marker and the "Map | Charts" pill on the map. Charts stays on the Wind page.
2. **Top:** ‹ back (44 px, same place as every page) + one glass chip row **Wind · Rain · Clouds**. One tap switches.
3. **Marker:** the small dot + thin ring + soft glow (3.3), not the white square / shield. Same marker on every layer and on the planner map.
4. **Answer bubble on the marker** (small glass card next to the dot), plain words for the spot at the selected time:
   - Wind: "6 kt from the N · gusts 7 · cross-shore" (calm: "Calm · 3 kt W").
   - Rain: "Dry here · rain stays south" / "Light rain · Thu 6a · 0.04 in/h".
   - Clouds: "Overcast · high + mid cloud · sun hidden" (never "100% cloud · low 4% · mid 100% · high 100%").
   - Tapping the bubble opens that layer's full page (Wind page / Weather page / Sky page).
5. **One bottom card** (same for all three layers):
   - Play button · big time ("Thu 6:00a") · tag under it: green "RADAR · LIVE" / "STATION · LIVE" / "SATELLITE · LIVE" for real data, blue "FORECAST" for model data.
   - Range switch **Live · 24 h · 3 days**. Live = past 2 h real + the next hour nowcast. 24 h and 3 days = forecast. 3 days is the max.
   - One slider with 4–5 labeled ticks for the chosen range (never clipped at the ends). Bar color: green on real data, blue on forecast.
   - Wind only: a kt color scale (0 · 5 · 10 · 15 · 20 · 25 · 30 · 35+). Rain only: light → heavy scale.
   - Drop the old day chips (Wed max 6 kt…) and the hour bar strip.
6. "Hold anywhere to move the marker" stays as a first-use tip only (×, gone after use).

## 2 · Wind layer, Windy-style (map3x.png)
- Tint the whole map by wind speed: purple-blue calm → teal → green → yellow → orange → red → violet 35+ kt. Smooth, no blocky tiles (same smoothing fix as the 8b backdrop).
- Moving white flow lines on top (existing particles).
- Coastline and labels stay readable over the color: thin white outline.
- The number in the bubble = the one "now" wind value from 4.13 / 8b 0.2 (test: bubble == Wind page big number == home tile).

## 3 · Rain layer
- **Live:** real radar (past 2 h) + the nowcast (next hour), the green → red scale.
- **24 h / 3 days: forecast rain** from the model grid, drawn in a blue tint so nobody mistakes it for radar. Reuse the same grid engine and /api cache the Wind and Clouds layers already use (Open-Meteo precipitation on the same points). If the call count gets too heavy for the free tier, cap at 24 h and say so in the report. Don't add a paid key.
- **Clouds drawn faint underneath the rain** so you can tell grey-but-dry from clear.
- The radar timeline must agree with the home rain banner and the hour strip (same nowcast).

## 4 · Clouds layer
- Unchanged picture (soft-edged field, 1.5), new bubble words, Live = satellite, 24 h / 3 days = forecast cloud.

## 5 · Tests and gate
- Every layer × every range at 390 and 412 wide: the controls take under 15% of the screen height, nothing clipped, nothing overlapping the bubble.
- Switching layers keeps the selected time.
- Play animates within the chosen range and stops at the end.
- Wind bubble == Wind page "now" == home tile (one-number test).
- Rain: Live shows the RADAR tag, forecast shows FORECAST; never both.
- Offline: the map shows the last cached frame with "as of 2:10 PM".
- Contact sheet: Wind / Rain / Clouds × Live / 24 h / 3 days, both widths.

## Report
Leftovers first. A phone checklist. The Open-Meteo call count per map open (before/after).

## 6 · Surf forecast: big-swell days and the week (10 Dec 7:32 PM, LBI vs Surfline)
| | Ours (Long Beach Island) | Surfline (Long Beach Township) |
|---|---|---|
| Today | 0–1 Poor | 0–1 Very poor |
| Mon | 5–7 **Very poor** | 4 ft+ (orange) |
| Tue | 6–8 **Very poor** | **8–12 ft**, orange AM then green |
| Wed | 3–4 Fair | 4–6 ft, green |
| Thu | not shown yet | 4–6 ft, orange → green |
- **The day word hides the good part of the day.** A storm swell is usually blown out in the morning and cleans up when the wind turns offshore. One "Very poor" pill for the whole day tells a surfer or photographer not to go on the best day of the week. Fix: each day on the 7-day chart shows **3 small segments (AM / midday / PM)** colored by that part's quality (like Surfline's three bars), and the day's word is the **best** part ("Tue 6–8 · Good by afternoon").
- **Size under-calls on long-period storm swell** (Tue: ours 6–8 vs 8–12). Check the period weighting for ≥12 s groundswell; log Mon–Wed against Surfline and against what actually showed (Jwilly may shoot it).
- **Under 1 ft = Very poor / Flat**, not Poor (today: ours Poor vs Very poor again).
- When models disagree about a big swell 4+ days out, keep the "low confidence" line, but don't bury it: "Big swell possible Tue · models disagree".
- Surf page Wind tile says "Calm · light N" and then "4 kt N" under it. Say it once: "Calm · 4 kt N".
- Swell tile: the big number (0.7 ft · 12 s ESE) is smaller than the second line (2.3 ft · 4 s NE). Label which one drives the forecast ("groundswell 0.7 ft · 12 s", "wind chop 2.3 ft · 4 s").

## 7 · Search: nicknames
- "LBI new jersey" found nothing; "Long Beach" found Long Beach Island third. Add a nickname list for curated spots and common coast names, matched on the phone before any network call: LBI → Long Beach Island; OBX → Outer Banks; VB → Virginia Beach; Hatteras; "the Point" etc. as curated spots grow.
- When a typed search with a state name finds nothing, retry once without the state ("LBI new jersey" → "LBI"), then show "Nothing found by that name" only if both fail.

## 8 · 11 Dec 7:29–7:46 AM phone check
- **Cellular evidence for P0:** on LTE at 7:46 the home for "near Norfolk" loaded (probably from cache), then switching to Virginia Beach Pier on LTE: "The hours didn't load", Surf skeleton forever, Wind and Drone "—", while Tide and the sunset math showed. Cached = works, any new fetch on cellular = fails.
- **Stale rain banner:** at 7:46 AM home showed "Rain no longer expected · It was due 8 PM" (last night's call). Any banner expires once its time has passed (here: gone by 8:30 PM last night).
- **Surf "Flat" with a "Poor" badge:** the word and the badge disagree. Flat → Very poor badge. Truth 11 Dec ~7:30: Surfline 1st St Jetty observed 1–2 ft knee–thigh (Very poor, 14 kt WNW offshore); Croatan/Sandbridge 0–1 shin–knee (Very poor). Ours "Flat at Virginia Beach, Poor". Size MISS low at the Oceanfront/1st St (yesterday's flat-day fix swung too far: knee-high lines are not Flat); badge one step kind. "Flat" only when the beach estimate is under 0.5 ft.
- **Sky contradicts itself again:** home Sky tile "Some color ●●●○○" at the same time the Color tonight map said "Flat to a little anywhere within 60 mi". One sky color call for the evening, shared by the tile, the Sky page and the Color map. (Truth check tonight 4:48 PM.)
- "Golden now · 21 m" reads like 21 meters → "Golden light · 21 min left".
- Wind tile "cross-offshore at Virginia Bea…" truncated: drop "at Virginia Beach" (the spot is in the header).
- Sky › Now cams still lists 2 traffic cams (I-264 / Berkley Bridge, SNJB / WB). Traffic cams never show on the Sky page, only beach/sky-facing cams; long names one line, truncated.
- Color tonight map still uses the old square marker → dot + ring.

## 9 · 11 Dec 8:23 AM
- **Cellular clue:** on LTE, scoutngo.com works in a Firefox tab but NOT in the installed Home Screen app. Home Screen web apps on iPhone run on Safari's engine and use Safari's cellular permission. First suspect: Settings › Cellular › Safari is off (Firefox has its own switch). Also check: the installed app's service worker / cache answering with errors, or an old install origin (vercel.app) calling /api cross-origin.
  - App fix either way: when requests fail with no response while the phone reports a connection, in the installed app, show one line: "Can't reach the internet from the app. Check Settings › Cellular › Safari is on." plus Retry.
- **Rain banner can be dismissed:** swipe it away or tap ×. It stays gone until the call changes (new rain time or rain → no rain flips again). "Rain no longer expected" fades by itself after 2 min and never lingers.
- **Traffic cams on the Sky page:** show them only when they actually see the sky toward the sun: a per-cam "sky visible" flag in the cam list (set by hand for the curated area, from each cam's still image + heading), facing within ±60° of the sunrise/sunset azimuth. Default for unflagged traffic cams: hidden.
