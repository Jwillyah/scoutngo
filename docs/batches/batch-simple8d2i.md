BATCH 8d-2i · Gale day test, 24 Dec (found from 18 screenshots, 8:18 AM and 12:49 PM). Run AFTER the current run (8d-2h 5–6 + brand). Feature freeze: fixes only. Model proposes, code computes.

TRUTH TODAY (human eye on public cams + buoys, 12:52)
- Surfline: Croatan / VB Pier / North End 4–6 ft, "Poor to fair", S 11–12 kt gusts 23, cross-shore. Cams: choppy, foggy, whitewater everywhere, not clean.
- Our own buoy card: Cape Henry 10.5 ft 11 s → "≈ 5.0 ft at this beach".
- Our headline: 6–8 ft. At 12:52 the Surf page said "Good · Clean · SSW 8 kt cross-offshore · Today is the pick".
- So: size one step high, rating two steps high, wind half what the beach had.

1 · Which alert belongs to the beach
- At 12:49 Home showed a red Gale Warning. That warning (reissued 12:44) is for waters 20 to 60 NM offshore. The beach's own zone has a Small Craft Advisory. The Weather page showed only the Small Craft Advisory. Two screens, two alert lists.
- The beach alert = the nearshore zone the spot sits on (0–20 NM). Offshore zones (20–60 NM) show as one quiet line: "Offshore (20–60 NM): Gale Warning until 10 PM". Never the red header.
- Home, Weather page and the alerts sheet read the same alert list from one selector.
- "until 4:00 AM" must say the day when it isn't today: "until Sat 4 AM".
- The gust line under an alert: say what it is. "Gust 24 kt at Oceana, 11:56 AM" (latest), or "Peak today 44 kt at Oceana, 7:08 AM" (peak). Never "Peak gust" for the latest reading.
- Tests with today's fixture: Home shows Small Craft Advisory as the beach alert, the gale as the offshore line; Weather page and sheet match.

2 · The surf chip comes from the beach, not the alert
- 12:49: Home chip "Storm surf · blown out" while the Surf page said "Good · Clean". Same hour.
- The chip is the same selector as the Surf headline rating. "Storm surf" only as an extra word when the beach's own zone has a gale or storm warning in that hour AND the beach wind is 25 kt or more.
- Test: today 12:49 fixture → chip and headline give the same rating word.

3 · Wind at the beach
- Oceana (inland airport) said 8 kt SSW gusts 13 at 11:56. The beach had about 12 kt S gusting 23 (Surfline, cams). That's why the Surf page said "Clean".
- For surf quality and the surf wind line, use the nearest coastal or marine wind station first (NDBC CHLV2 Chesapeake Light, Duck FRF met, any CO-OPS met at Rudee/First Landing if they report wind), then the model at the beach cell. The inland airport is the fallback only, and is labelled "inland".
- If the inland station reads under 60% of the coastal station or the beach model, don't use it for surf at all.
- One gust selector. The Weather page line "Forecast model: 34 kt around 1 PM" sat next to Home's 8 kt. If a number is for open water, say "at sea"; the Home wind tile and the Weather page line must agree for the same place and hour.
- Cause tag for the record: "inland station".

4 · Anchor the next hours to the buoys
- The buoy transform said 5.0 ft at the beach; the headline said 6–8 ft; the buoy page said "forecast ≈ 3.5 ft". Three numbers.
- In code: blend the surf range for the next 6 h toward the buoy-derived beach height, weight 1.0 now decaying to 0 by 12 h out, only when the buoy is under 2 h old and its period matches the forecast swell within 3 s.
- The headline, the "matches / bigger than forecast" verdict and the record all read the anchored range (this builds on 8d-2h section 5).
- Replay tests: today 12:50 → headline 4–6 (not 6–8); 14 Dec Kitty Hawk → headline moves up toward 5–6; 22–23 Dec quiet days → unchanged within one step.
- Show the anchoring in "How we got this": "Next 6 h nudged to the Cape Henry buoy (5.0 ft at the beach)".

5 · One rain story
- 8:18: "Raining · stops by ~8:45 AM" while the hourly row said 38% → 69% for 9a to 1p (and it rained again by noon).
- When the nowcast ends rain but the hourly chance climbs again within 4 h, say both: "Rain easing ~8:45, more likely after 10a".

6 · Day strip markers
- 12:49 Home strip: Thu boxed, orange arcs over Fri AND Sat. 8:18: arc on Thu, box on Fri.
- One "today" mark, one "best" mark, never two bests, same meaning on Home and the Surf page. Add a test.

7 · Rain map hard box
- 12:50 Rain forecast layer (24h): a blurred square ending in a hard edge around Norfolk and VB. Looks broken.
- Fetch the forecast grid for the viewport plus a 25% margin, and fade only at the true data edge. Never a box inside the coast. (Promoted from POLISH 5.4 for the forecast layer.)

8 · Small
- Weather page hourly at 4:52 uses a full sun icon in an overcast, rainy row. Use the same horizon sunset icon as Home.

9 · Rain intensity now
- 12:49: Home "Raining" with "Now 47%", the Rain map said "Light rain · 0.04 in/h", 1p 47%. At 1:07 it was raining hard at the beach.
- When it's raining at the spot, the Now column says "Rain" (as it did at 8:18), never a chance %.
- Intensity comes from live radar (MRMS) at the spot first, model second: light / moderate / heavy by rate, same words on Home, Weather page and the map tooltip.
- If radar shows heavier rain than the model within 30 km moving toward the spot, say it: "Heavier rain arriving ~1:00".
- Test with a fixture: radar heavy at the spot + model 47% → Home says "Heavy rain now".
- Record: rain truth from ASOS hourly precip; log the 1 PM hour as a miss low if it shows heavy.

PROOF: tsc -b, oxlint --deny-warnings, npm test, style + colour audits, the speed and offline audits. Screenshots 390×844 with the 24 Dec fixture: Home, Weather page, alerts sheet, Surf page, buoy page, Rain map.
RULES: gate watchdog 60 min, max 2 agents, one gate at a time, wait if load is over 6, hard stop 4 h. Push after each section. Revert a section that fails twice and move on.
REPORT (under 10 lines): what landed, the anchored headline for today's fixture, which coastal wind station was picked for VB, anything parked.
