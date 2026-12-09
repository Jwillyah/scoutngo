# Run queue 3 · truth checks (from 6 Dec)

run-queue-2.md is not on this machine, so this file carries the checks logged
on 6 Dec (SIMPLE-5 addendum 5, F7). Truth checks are logged here, not coded.

## F7 · Truth checks (addendum 5, Sun 6 Dec 8:32–8:59 AM)

- **Wind looks high vs Surfline at the same hour.** OPEN.
  - Sandbridge: ours 12 kt ENE g13 vs Surfline 5 kt NE g12.
  - VB / Croatan: ours 10 kt vs Surfline 5 kt g14.
  - To do: compare against the Cape Henry station and buoy 44099 for 3
    mornings. If ours runs high, check whether a gust or the 80 m value is
    leaking into "sustained".
- **Surf quality is still one step kind.** OPEN.
  - Ours "Poor / Bumpy" vs Surfline "Very poor" at 0–1 ft onshore.
  - Proposed rule: under 1 ft with onshore wind ≥ 8 kt = "Very poor · flat".
- **Fog, Sandbridge, called "likely 10 AM–7 PM"** (dew point 56° = water 56°,
  onshore 12 kt). Jwilly to confirm whether fog came. Related: G8 (addendum 6)
  confirmed the 9:17 AM VB "Fog now" was a false positive; since 34d9555 "Fog
  now" needs a station within 15 mi seeing 2 mi or less in the last hour.
- **Sunrise Sun 6 Dec: called Possible.** The Surfline Sandbridge / Croatan
  cams at 6:43 AM showed pink layered streaks, about "Some / Good". Counts as
  a hit.

## SIMPLE-6 · truth log, Sun 6 Dec (batch-simple6.md) and the H12 re-grade

- 4:23 PM: a dark mid deck moved in from the W with a bright yellow WSW slot under it; the clouds map read low 5% · mid 91% · high 100%. Call "Possible".
- 4:24 PM: the dark deck had a sharp, flat base with a yellow gap WSW (H9 fixture: must fire).
- Outcome: 4:50–5:00 the gap mostly closed; a weak yellow glow and one small orange streak overhead (~4:55), then grey blue hour. Jwilly ≈ 2/5. The app said Possible all afternoon, then "Color unlikely" at 4:57.
- 4:55 PM orange streak while the app said "None now": a miss for H9/H10 tuning (see simple6-causes.md, H13).

### H12 · The logged evenings re-graded on the 5-step scale

For docs/batches/run-queue-3.md. Scale: 1 Flat · 2 A little · 3 Some color · 4 Good · 5 Fire.
"Forecast step" is the call the app said at the event, put through the H12 rule (src/core/skyStep.ts
skyStep: Possible 3; Likely 4, or 5 when every named model lights it and the gap toward the sun was seen
open; Unlikely 2 when any model or the mean sky sees some light, else 1). "Rated step" is from Jwilly's
words in the log, as a range where the words span two steps. Held in a test: tests/skyStep.test.ts
"the logged evenings on the 5-step scale" (the same nine rows, the same counts).

| Event | App said (source) | Evidence used for the step | Forecast step | Seen / rated (source) | Rated step | Off by |
|---|---|---|---|---|---|---|
| Mon 2 Nov sunset, Chix Beach | Maybe at T-30 (measurements/2026-11-02-truth-5-replay.md, "before" rows: the code of that day, replayed) | Possible | 3 Some color | "FIRED": deck lit orange from under, then pink overhead | 4–5 (the log has "fired", not a 5-step grade) | 1 |
| Wed 11 Nov sunset, Lynnhaven | Maybe (fixtures/truth/2026-11-11-lynnhaven-sunset.json) | Possible | 3 Some color | "kinda good, not a banger" | 3–4 | 0 |
| Thu 12 Nov sunset, VB pier | Unlikely (fixtures/truth/2026-11-12-vb-sunset.json) | T-3h: 0 of 5 light it toward the sun, 1 of 5 see the opposite pink (measurements/2026-11-12-sunset-stages.md) → 2 | 2 A little | "okay, Oceanfront prob more pink"; scattered cumulus lit gold, pink over the ocean | 3 | 1 |
| Fri 13 Nov sunrise, VB pier | Go at T-30, 4 of 5 (measurements/2026-11-13-sunrise-stages.md) | not every model → 4 | 4 Good | truth "Maybe": broken deck, gold and orange under it (fixtures/truth/2026-11-13-vb.json) | 3 | 1 |
| Sat 14 Nov sunset, VB | color possible at T-30 (measurements/2026-11-16-sunset-replay-before.md) | Possible | 3 Some color | "Good toward WSW, afterglow ENE" (fixtures/truth/2026-11-14-vb-sunset.json) | 4 | 1 |
| Sun 15 Nov sunset, VB | color likely at T-30, 3 of 5 (same replay file) | not every model → 4 | 4 Good | "Fire": whole-sky deck lit red-pink (fixtures/truth/2026-11-15-vb-sunset.json) | 5 | 1 |
| Fri 4 Dec sunset, Norfolk | Likely from about 4:45 PM (fixtures/truth/2026-12-04-norfolk-sunset.json) | Likely → 4 (no counts logged; the gap was never seen, so not 5) | 4 Good | none, straight to grey blue hour | 1 | 3 |
| Sun 6 Dec sunrise, Sandbridge | Possible (docs/batches/run-queue-3.md, F7) | Possible | 3 Some color | cams: pink layered streaks, "Some / Good" | 3–4 | 0 |
| Sun 6 Dec sunset, Norfolk | Possible all afternoon; "Unlikely" only at 4:57, ten minutes after the 4:47 sunset (fixtures/truth/2026-12-06-norfolk-sunset.json) | Possible | 3 Some color | weak yellow glow, one small orange streak; "about 2 of 5" | 2 | 1 |
| Mon 7 Dec sunset, Norfolk | "Some color ●●●○○ could go 2–4" (docs/batches/batch-simple7.md, S2.9) | the call's step 3, its range 2–4 | 3 Some color (range 2–4) | 4:44–4:48: mostly blue, a few spreading contrails lit cream/peach low WSW; "≈ 2 A little" | 2 | 1 (inside the range) |

**Hit rate (10 events, with 7 Dec): exact 2 of 10 (20%); within one step 9 of 10 (90%).** The one miss by more than a
step is 4 Dec (Good said, Flat seen), the evening A1 was written for: under today's code (no Go without
the gap seen open) that call is Some color, still 2 off.

Notes:
- Not graded, no call logged: 29 Oct sunrise at the VB pier (fired; the fire log's entry #1 has no
  forecast), 11 Oct (no app call kept).
- 6 Dec sunset at 4:57 under today's code (with H13): the satellite's Skip with 2 of 5 models lighting
  the mid deck is step 2, A little (tests/skyPage1206.test.ts), which is what Jwilly graded. It came after
  the sunset, so the row grades the call that stood at the event.
- 13 Nov, 14 Nov and 15 Nov calls are replays of that day's code against the runs out at each stage
  (the measurement files name the runs), not what a phone recorded; 2 Nov the same. Before H12 nothing
  on the phone kept the call over time; from H12 the phone keeps the step it showed
  (src/lib/skyCallSteps.ts), so later evenings can be graded from what was actually shown.
- Ranges, not picks, where the log's words span two steps ("fired", "kinda good", "Some / Good"): a hit
  is the forecast step inside the range, the miss is the steps to its nearer end (src/core/skyStep.ts
  stepMiss).

## SIMPLE-7 S2.2 · surf: ours vs Surfline vs buoy, 7 days (Mon 7 – Sun 13 Dec)

Logged here, not coded. Once a day at about 8–9 AM and 2–4 PM, Sandbridge
and VB Pier: our call (size, quality, the swell line), Surfline's (size,
quality, primary swell), and 44099's reading (WVHT, DPD, the spectral split)
with its time. Since S2.2 a buoy whose sea agrees with the others is followed
the whole way when it is more than 1 ft off the forecast (no 1 ft cap), and
6–8 s "wind waves" are short-period swell; this week says whether that
over-corrects (44099 sits at the bay's mouth).

SIMPLE-7b (8 Dec): it did. From 8 Dec the call breaks short-period energy
smaller (one smooth period curve, no floor at 5 s), follows a buoy past the
1 ft cap only as far as its sea at the beach is swell, and the line shows the
part that drives the call. Keep logging both spots each morning to 13 Dec;
"ours" from 8 Dec on is the new rule (the phone after the next deploy).

SIMPLE-8: within the hour of looking at the phone, run `node scripts/keep-surf-morning.mjs`
(by 2 h after, `hr=YYYY-MM-DDTHH` names the hour looked at). It keeps the forecast
the phones in each spot's 0.05° square got that hour from the app's cache, and the
buoys, under tests/data/surf-mornings/, and adds a row here per spot; meta.json says
whether each answer was the cache's copy (HIT / STALE) or asked fresh (MISS).
tests/surfMorning.ts loads a folder for a test.

| day | time | spot | ours | Surfline | 44099 | notes |
|---|---|---|---|---|---|---|
| Mon 7 Dec | ~8:30 AM | Sandbridge | 1–2 ft Poor, "swell 0.3 ft 11 s E" (before S2.2); 2–3 ft on the fixture after | 2–3 ft Poor–Fair, 3.9 ft 7 s SSE | 4.9 ft 8 s SE (8:26 AM: 0.1 m 10.5 s E swell, 1.5 m 7.7 s SE wind waves) | fixture tests/data/surf-2026-12-07-sandbridge/ |
| Mon 7 Dec | 4:50 PM | VB Pier | 1–2 ft | 1–2 ft knee–thigh, 2.7 ft 8 s SE | | agrees (S2.9) |
| Tue 8 Dec | | Sandbridge | | 3–4 ft at 10:42 AM, revised to 0–1 ft by 4:38 PM | | not a fixture: Surfline moved |
| Tue 8 Dec | 7:56 AM | VB (North End / 1st St Jetty) | 2–3 ft Poor · choppy, NE 11 kt onshore, "1.0 ft 13 s ENE" (before SIMPLE-7b); on the fixture after: 1–2 ft at both (North End 1.52 ft, 1st St Jetty 1.92), line "Wind sea 5.2 ft 6 s NE" | North End 1–2 ft Poor, knee–thigh, N 12 g19 cross-shore; 3.2 ft 5 s from 39°, 0.5 ft 12 s E, 0.9 ft 7 s SE | 5.6 ft 6 s NE (6:56 AM: 0.3 m 13.3 s ENE swell, 1.6 m 5.9 s NE wind waves); 44087 2.0 ft 3 s (bay, not used) | over-call; fixture tests/data/surf-2026-12-08-vb/, tests/surfVb8Dec.test.ts |
| Tue 8 Dec | 3:42 PM | 1st Street Jetty | 2–3 ft Fair (phone); on the 6:28 PM kept forecast: 2–3 ft, driven by a 6.7 s short-period swell, Fair before SIMPLE-8 1.2, Poor–fair after (7 s cap) | 2–3 ft Poor, 7 kt NNW cross-shore | 3.3 ft at 3:26 PM (≈ 2.6 ft at the beach) | one step kind; tests/surfWords8Dec.test.ts |
| Tue 8 Dec | 5:45 PM | Sandbridge | 2–3 ft Fair (phone), buoy "≈ 1.6 ft · matches the forecast"; kept forecast: driven by 5.9 s ENE wind waves, Poor–fair after SIMPLE-8 1.2, buoy "smaller than forecast" | | 3.0 ft at 5:26 PM (≈ 1.6 ft at the beach) | tests/surfWords8Dec.test.ts |
| Tue 8 Dec | 6:28 PM | North End | | | | kept tests/data/surf-mornings/2026-12-08-1828-vb-north-end/ (marine MISS (fresh), wind MISS (fresh), hr 2026-12-08T23Z); not a morning |
| Tue 8 Dec | 6:28 PM | 1st Street Jetty | | | | kept tests/data/surf-mornings/2026-12-08-1828-vb-1st-street-jetty/ (marine MISS (fresh), wind MISS (fresh), hr 2026-12-08T23Z); not a morning |
| Tue 8 Dec | 6:28 PM | Virginia Beach Pier | | | | kept tests/data/surf-mornings/2026-12-08-1828-vb-fishing-pier/ (marine MISS (fresh), wind MISS (fresh), hr 2026-12-08T23Z); not a morning |
| Tue 8 Dec | 6:28 PM | Sandbridge | | | | kept tests/data/surf-mornings/2026-12-08-1828-sandbridge/ (marine MISS (fresh), wind MISS (fresh), hr 2026-12-08T23Z); not a morning |
| Wed 9 Dec | | | | | | |
| Thu 10 Dec | | | | | | |
| Fri 11 Dec | | | | | | |
| Sat 12 Dec | | | | | | |
| Sun 13 Dec | | | | | | |

### SIMPLE-7 · 7 Dec sunset (batch-simple7.md S2.9, S2.11)

- **Forecast 3 (range 2–4) vs observed 2** near Norfolk at 4:44–4:48 PM (the row above). The afterglow at
  4:55–5:00 PM (S2.11), thin streaks and contrails lit pink and orange over a strong orange band WSW, was
  graded 3–4: the 3 said is a hit for that part of the evening.
- **HIT · Color tonight's pick.** At 4:53 PM the best-spot map said "Best: Rudee Inlet · 10 mi E · Good ·
  patch overhead · faces away from the sun · color 4:41–5:03", with VB Pier #2 and First Landing #3. The VB
  oceanfront cams (24th St, 15th St Pier) showed a pink and peach band over the ocean to the east from about
  4:20–4:41 PM through blue hour (the Belt of Venus), better than the WSW view inland. The E-facing
  oceanfront pick matched the cams. Held in tests/skyTruth1207.test.ts (S2.9.4–5: the 7 Dec shape fires the
  pink line and ranks an E-facing oceanfront spot Good; 4 Dec's deck overhead does not fire).
