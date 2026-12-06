# Batch SIMPLE-6 · queued Sun 6 Dec · FIX/FINISH ONLY · run after SIMPLE-5 is done

**Same rules as SIMPLE-5:**
- orchestrator header; one commit per piece; full gate (45-min limit) then push; two strikes reverts that piece;
- quiet load; hard stop at 8 h;
- contact sheets at 390×844, 390×664, 412×915;
- hide, don't delete; model proposes, code computes; nothing about the user leaves the phone.

**Section 0:** first, finish anything SIMPLE-5 listed as not done, in its original order.

## H1 · "Just weather" means just weather (finishes the existing persona picker)
**Evidence, Sun 6 Dec:** a friend used the app in front of Jwilly. He only wanted weather, didn't need drone/surf, and liked how The Weather Channel and Apple Maps show ONE thing you scroll down (but hated TWC's ads).

1. **Persona = Just weather.** Home IS the Weather page, as one vertical scroll in this order:
   1. big temp + condition + feels/H/L + one plain line ("Dry next 6 h" / "Rain starts ~6:40 PM");
   2. active alerts (G5 strip);
   3. the hour strip (swipeable, 48 h);
   4. the readable chart (F5: temp + rain %);
   5. tiles: wind · rain · UV · humidity · pressure · cloud;
   6. 7 days;
   7. the radar mini map → Weather map.
   - No Sky/Drone/Wind/Tide/Surf tiles on this home.
   - The ☰ menu still reaches every other page.
2. **The other personas** (Surf, Shoot, Drone) keep the 5-tile home with their subject first.
3. **Settings › What I do › "Show on home".** A simple on/off per subject (Weather, Sky, Drone, Wind, Tide, Surf), so anyone can trim their home. Each persona sets sensible defaults. Stored on the phone.
4. **Never any ads, upsells or "unlock" prompts.** Add a test that fails if any element matches /upgrade|unlock|premium|ad/i in the UI copy.
5. **Tests:**
   - a fresh profile → Just weather → home shows only the weather scroll;
   - switching persona updates home instantly;
   - "Show on home" toggles persist.
6. The 3–4 person test adds one question: "Pick what you do — does home show what you need, and nothing you don't?"

## H2 · First-run "Where do you go?" (polish, Sun 6 Dec 4:11 PM)
**Evidence:** the new G4 page landed and looks clean, but:
- there's no way back to the landing page;
- the copy leads with "beach" when many users won't be beach people.

1. **Back:** a ‹ back button (top left, same style as other pages) returns to the scoutngo.com landing page. The system back/gesture does the same. It never exits to a blank page.
2. **Title:** "Where do you go outside?" It pairs with the next screen ("What do you do outside?") and the tagline ("Know before you go outside").
3. **Search placeholder:** "Town, address, beach or park" (general first; beach is one option, not the lead).
4. **Empty-state line:** "No spots yet. Search above, or use your location once to see what's near you."
5. Keep the privacy line at the bottom.
6. **Test:** landing → Open ScoutNGo → back → landing.

## H3 · "Use my location once" goes straight home
**Evidence, 4:13 PM:** tapping it showed a list of 7 nearby spots (VB, North End, Pier, Croatan, 1st St Jetty, Sandbridge, Right here). That's one more decision before any answer.
1. Tapping "Use my location once" opens home immediately at "Right here" (near Norfolk). No list step.
2. On home, the beach-based tiles (Surf, Wind word) already use the nearest beach and name it ("at VB · 9 mi"). No change needed there.
3. The nearby spots list moves to the home spot picker (the "near Norfolk ⌄" dropdown): "Nearby" section first (same rows + distance + one live line), then Your spots, then search.
4. Searching still shows results to pick from (typed queries need a choice).
5. **Test:** first run → Use my location once → home with all tiles loaded in ≤ 10 s; the dropdown shows Nearby.

## H4 · "What do you do outside?": pick all that apply (4:15–4:17 PM)
**Problem:** a single choice is misleading. Most people do more than one thing (drone + weather, shoot + surf). And "Not now" doesn't say what happens.
1. **Multi-select.** The rows are toggles with a check; tap as many as apply. The first one tapped leads home; the rest follow in the order picked.
2. **Weather is always on.** Every home includes the Weather tile. "Just weather" is simply: pick nothing else.
3. **Home shows only what was picked** (H1's "Show on home" is the same setting). Drone + Weather → Weather + Drone + Wind tiles. Shoot → Weather + Sky (+ Wind/Tide if picked).
4. **One button at the bottom:** "Done" (enabled once ≥ 1 is picked), plus a quiet "Show me everything" link (all tiles). No "Not now".
5. A one-line toast on home: "Home: Weather · Drone · change in Settings".
6. Shown once per phone. Settings › What I do = the same toggles, reorderable.
7. Fish is hidden (flag). Rows: Surf, Shoot, Drone, Just weather.
8. **Test:** every combination of 1–3 picks → the right tiles in the right order; the picker never shows again; Settings edits update home instantly.

## H5 · Pull-to-refresh looks broken (4:17 PM)
**Evidence:** while pulling, a "Release to refresh" pill floated ON TOP of the Weather tile's hour strip (covering the icons). A separate grey bar showed at the very top.
**Fix (standard pattern, like Mail/Apple Weather):**
1. The whole page slides down as you pull. The indicator sits in the gap ABOVE the content, never over a tile.
2. The indicator is one small spinner/arrow that rotates with the pull distance; it snaps at the threshold (~70 px), with a light haptic on Android.
3. On release: the spinner spins, the page settles back, the thin top line (E5) runs, and the spinner goes away when the data lands.
4. No text pill. At most one quiet line under the spinner, "Updated 4:18 PM", which fades after 1 s.
5. In Safari/Chrome tabs, don't fight the browser's own pull. Use the custom pull only in the installed (standalone) app; in a tab, rely on refresh-on-open plus the 10-min refresh.
6. **Test:** in standalone mode, pull → indicator above content, nothing overlaps a tile; release → refresh fires once.

## H6 · Small, from the same screen
- Drone tile now shows no limit line (good: the personal kit is gone). When there's no drone in Kit: "Add your drone for a limit ›" in small text, not an empty space.
- Wind tile near Norfolk still has no offshore/onshore word. Confirm E1 (nearest beach within 15 mi → "onshore at VB") landed.
- Surf tile bars are flat grey with no quality color or height scale. Confirm D1/F3 landed.

## H7 · As fast as Apple Weather (4:19 PM, on Wi-Fi)
**Target:** open → real numbers on screen in < 1 s (warm), < 2.5 s (cold, first visit). Measure on Jwilly's iPhone 13 Pro Max + a mid Android, Wi-Fi and LTE.

1. **Measure first.** Add a Debug › Speed line: time to first paint, to first number, to all tiles; how many requests, total KB. Write today's numbers in simple6-causes.md before changing anything.
2. **Cached first, always.** Paint the last saved numbers instantly from local storage (IndexedDB) on open, then update in place. Never a skeleton when saved data exists.
3. **One request for home.** Home needs ONE call to our own /api/home (Vercel Edge), which fans out to Open-Meteo/NOAA/NWS server-side in parallel and returns one small JSON.
   - Edge-cache it by rounded grid cell (~0.7 mi, the same rounding we already use) for 5–10 min. Cached forecasts are public weather, not user data.
   - The function logs nothing (no IPs, no coordinates), with `Cache-Control` only. Document it in docs/privacy.md.
   - The phone falls back to direct calls if /api/home fails.
4. **Defer everything not on screen.** The map, radar frames, cams, buoys, ensembles, the AFD text, air quality and the 37 station observations load only when their page opens (or when idle, after home is done).
5. **A smaller app.** Code-split every page; home's JS < 150 KB gzipped. Lazy-load map libraries and fonts; preconnect to our API. Report bundle sizes.
6. **The service worker precaches the app shell** so the second open never waits on the network for code.
7. **Budget in the gate:** fail if a cold home on simulated 4G (Lighthouse/WebPageTest profile) takes > 2.5 s to first number, or a warm one > 1 s.

## H8 · Radar: no fake rain (4:20 PM)
**Evidence:**
- Radar opened on the 3:30 PM frame (−40 min), not the latest. That frame covered all of Hampton Roads in blotchy blue/green "rain" while it was dry (home said "Dry next 6 h").
- The latest radar (4:10) and the nowcast (4:30) were clean.
- The blotches are the "satellite est." layer.

**Fixes:**
1. Radar always opens on the latest real radar frame.
2. The satellite precipitation estimate never draws over land/water already inside NEXRAD coverage. Use it only beyond radar range (far offshore), drawn lighter and dotted-edged, matching the legend.
3. Frames where the satellite estimate dominates are filtered out of the loop, or the estimate is off by default ("…" menu → "Satellite rain estimate" toggle).
4. **Test:** a dry-day fixture → no colored pixels over VB within 100 mi on any frame.

**Wind and Clouds maps:** the 4:20 screens look right (regional zoom, plain labels, now). No change.

## Truth log · Sun 6 Dec (for run-queue, not code)
- **Earlier afternoon (photos 4244–4246, ~4:00 PM):** high cirrus/cirrocumulus plus contrails; faint iridescent / halo-fragment color patches visible in 2 shots. The morning "Iridescence now" claim was plausible that day; keep the rule, but it must show its evidence (E4.3).
- **4:23 PM (photos 4257–4258):** a dark mid deck moved in overhead from the W; a bright yellow clear slot on the WSW horizon under it. The clouds map said low 5% · mid 91% · high 100%, and the photos match (mid deck dominant). Call "Possible". Outcome after 4:47 sunset: Jwilly to report. A gap toward the sun was confirmed at 4:23, so per A1 an upgrade to Likely within 30 min would have been allowed. Check what the app did.

## H9 · "Dramatic sky" in plain words (an extension of the existing rare-light row, E4.3)
**Evidence, 4:24 PM near Norfolk:** a dark, low-hanging deck with a sharp, flat edge, and a bright yellow gap under it toward the sun, moving fast. Jwilly: "crazy… you don't see these often." The app had no way to say so.
1. The rare-light row (Sky › Now, and the home Sky tile's small chip) gets one more plain label: **"Dramatic sky now · dark deck, bright gap WSW"**, plus a one-line "why" when tapped.
2. **Fires only on computed evidence, all at once:**
   - an observed broken/overcast ceiling ≤ 8,000 ft nearby (METAR), with clear sky toward the sun (satellite gap within ±30° of the sun's azimuth);
   - cloud motion ≥ 20 kt aloft;
   - sun < 15° high.
   - No model guesses. Facts only, never "rare" without evidence.
3. Words stay simple: "Dramatic sky", "Shelf-like edge" (only with a gust front / outflow signal), "Bright gap toward the sun". No jargon on the face; the cloud names go behind "why".
4. **Fixture:** Sun 6 Dec 4:15–4:45 PM, near Norfolk (photos 4257–4260). Must fire. The 4 Dec flat grey evening must not.
5. **Also log in the truth log:** 4:24 PM dark deck with a sharp base and a yellow WSW slot; outcome after sunset TBD.

## H10 · "Now vs wait": tell people whether it's peaking or still building
**Jwilly, 4:26 PM:** "who knows if that's the best of the night or just getting better."
When the sky is good now (H9, or call ≥ Possible inside the golden window), the Sky tile chip and Sky › Now add ONE trend phrase, computed from the sun's altitude plus the call's peak window:
- before the peak window: **"Good now · still building · peak ~4:55–5:05"**;
- inside it: **"Peak now · next 10 min"**;
- after it: **"Fading · blue hour until 5:17"**;
- deck closing the gap (satellite trend): **"Good now · gap closing, go now"**.
Times computed in code (sunset + the deepest-color offset from the existing color window). No hype words without evidence. Test against the 6 Dec 4:15–5:20 PM fixture.

## Truth log · Sun 6 Dec sunset (outcome)
- 4:24: yellow WSW gap under a dark deck. 4:50–5:00: the gap mostly closed. The result was a weak yellow glow plus one small orange streak overhead (~4:55), then grey blue hour. Jwilly-grade ≈ 2/5 ("a little").
- The app: Possible all afternoon → "Color unlikely" at 4:57. The outcome sits between the two. Not a clean miss, but see H13 for contradictions.

## H11 · Search works worldwide (B1 follow-up)
**Evidence, 4:57 PM:** "El Zonte el salvador" → "Nothing found by that name." (a famous surf town).
- Non-US queries go to Photon/Nominatim globally. Parse "<place> <country>" and bias to that country. Handle accents (El Zonte / Zonte).
- **Test:** 15 world surf/photo spots (El Zonte, Uluwatu, Ericeira, Hossegor, Pipeline, Jeffreys Bay, Tamarindo, Puerto Escondido, Byron Bay, Raglan, Taghazout, Nazaré, Lofoten, Bondi, Chicama). Pass = 14/15.

## H12 · Sky call: one 5-step scale, the same as the rating (replaces Unlikely/Possible/Likely)
**Problem:** "Possible" for hours tells you nothing. Jwilly asked about goldn's 0–100.
**Decision:** no 0–100 (false precision from a model). Use 5 steps. They're the SAME 5 steps as the "How was it?" rating, so every evening grades itself.
- **The steps:** **1 Flat · 2 A little · 3 Some color · 4 Good · 5 Fire**. Shown as a word plus 5 dots (●●●○○).
- **Plus a confidence line** in plain words when the models disagree: "could go 2–4".
- **The home Sky tile:** word + dots + trend (H10). Sky › Sunset: the same, plus a tiny strip showing how the call moved over the afternoon (3p, 4p, now).
- **Mapping for old fixtures:** Unlikely→1–2, Possible→3, Likely→4, Fire→5. Re-grade all logged evenings into run-queue as forecast step vs rated step; report hit rate (exact, ±1).
- The H9/H10 labels stay.

## H13 · Sky page contradicts itself (4:57 PM)
1. **The headline and the why disagree:** "Color unlikely" with "The mid deck and the high cloud are lit from under through a gap toward the sun." One computed state feeds both. If the why says lit, the call can't be the bottom step.
2. **"pink ENE behind you"** again on the sunset view. Only show an opposite-sky line when its own computed evidence holds, labeled as a separate thing. Never in the headline's subline.
3. **Sky › Now:** "Overcast" while the Clouds row says "Scattered 7,500 ft · KNTU 62 min". A METAR older than 45 min can't drive "Now" (A1 rule). Use satellite for "Now" and label the station row with its age.
4. **Rare light:** "None now" while an orange streak/iridescence was visible overhead at 4:55. Log it as a miss for H9/H10 tuning.
