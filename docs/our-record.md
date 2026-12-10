# Our record · design (SIMPLE-8, 4.2)

**Design first (decided 9 Dec).** Section A, the phone's scoreboard, is
built (9 Dec evening; see "As built" under it). Section B is not. It
describes two things: a scoreboard kept on each phone, and one public page,
"Our record", that covers every forecast feature with a measurable truth.
Launch plan: the public page goes live at launch (stage 4).

## Rules it keeps

- No user data. The phone's scoreboard never leaves the phone. The public page
  is built on our side from curated spots and public observations only.
- Code computes every number (src/core). No model is asked to grade itself.
- Honest misses are shown. A section with too few samples says so ("12 of 30
  days scored") instead of a rate.
- Each rate is shown two ways: **exact** (the same step or within the stated
  tolerance) and **within one step**, with the **sample size** and the **last
  30 days**.

## A · The phone's scoreboard (local)

Every hour the app is open, the phone stores, in localStorage, for the spot
on screen:

| what | forecast kept | truth |
|---|---|---|
| temperature now | ours (made 1 h, 6 h and 24 h earlier), and each model in the blend | the station observation under 60 min old (the same selector as "now", 4.1) |
| wind now | same | same station |
| sky word now | same | the station's sky (45-min rule) |

The forecasts are already on the phone: the app keeps saved forecasts, so the
1/6/24 h-old values are the ones it fetched then. If none was fetched at that
lead, that row is skipped, not filled.

Size: one row per spot per hour, a rolling 14 days, a few hundred rows.

**Settings › How accurate are we?** shows, for this spot: the mean miss per
variable (°, kt, sky step), our blend and each model, over the last 7 days,
with the sample size. Fewer than 24 scored hours: "Not enough yet · 9 hours
scored".

**The blend weights itself from this, on the phone.** A model that has been
closer this week counts more, never uploaded. This sits on top of the shared
nightly model skill (docs/model-skill.md, `public/skill/v1/`), which already
weights the blend from stations for the region: the phone's own record is a
local adjustment, capped so one bad week cannot zero a model, and it falls back
to the shared weights when it has fewer than 48 scored hours. The weighting
function is the same shape as the shared one (`1 / max(FLOOR, s)²`), so it is
testable with the same fixtures.

### As built (SIMPLE-8, 4.2)

- `src/core/scoreboard.ts` (the arithmetic), `src/lib/scoreboardStore.ts`
  (kept under `scoutngo.record.v1`), `src/lib/accuracyWords.ts` (the page's
  words), Settings › My spot › How accurate are we? (`SettingsPage.tsx`).
  `tests/scoreboard.test.ts` holds it.
- **The 1/6/24 h-old forecasts are kept as calls, not read back.** The phone
  keeps one copy of each forecast, the newest (`src/lib/weatherStore.ts`,
  `src/lib/savedForecast.ts`), so a forecast made 6 h ago is not on the phone
  to read later. Instead, each hour the home is open, the forecast on screen
  says what the hours 1, 6 and 24 h on will be, and that is kept against
  those hours; the first call for an hour and lead stays. An hour the app was
  not open 6 h before has no 6 h call: skipped, never filled.
- Sources: **ours** (what the screens say: the briefing's forecast, the wind
  by `windAt`), the **blend**, and each of the six models as the blend uses
  them (kept when the Weather page has the blend).
- Truth: the airport temperature under 60 min (`tempNow`), the wind report
  under an hour (`obsFresh`), the sky from a report under 45 min. Sky is a
  step, 0 none to 4 OVC, scored only when the station reports a layer (CLR
  says nothing above 12,000 ft, the shared skill's rule).
- Size: 14 days, 3 spots, at most 300,000 characters, the oldest hours first.
- The local weights: `localFactors`, temperature and wind only, from 48 hours
  scored against the models; each model's `1 / max(FLOOR, s)²` (s its root
  mean square miss this week) over the models' mean, held within ½ to 2, on
  top of the shared (or the phone's own) weights in `modelSkill.ts weights`.
  Gust, cloud and rain weights are as before.

## B · "Our record" (public page)

Built daily by a job on our side (the same place the nightly model skill runs),
per **curated spot**, from the forecast we cached that day against public
observations. Published as a static JSON file per region next to the skill
files, and rendered by one page in the app (also reachable without a spot).

One section per feature:

| section | forecast | truth | exact / within one step |
|---|---|---|---|
| Temperature, wind, sky now | the cached forecast at 1/6/24 h lead | ASOS stations (KNTU, KORF…) | 2 °F / 5 kt / same sky step; one step = double the tolerance |
| Rain | "rain in N min" and the hourly rain % | radar (the frames the app shows) and station precipitation | rain came within ±30 min of the call / within ±60 min |
| Surf size | the Surf header's range at the beach | the buoy's beach estimate (the same function the Buoys page uses) plus Jwilly's logged checks | inside the range / within 1 ft |
| Tide | predicted high/low times and heights | NOAA CO-OPS observed water level | 15 min, 0.5 ft (as docs/accuracy.md) / double |
| Sunrise/sunset colour | the call's step (●○○○○ to ●●●●●) | the logged ratings (docs/batches/run-queue-3.md truth log; later a rating button) | same step / one step |
| Fog | "fog possible" windows | station visibility ≤ 2 mi in the window | fog came in the window / within 1 h of it |
| Drone wind at 400 ft | the by-height wind | nearest sounding or aircraft data where available | 5 kt / 10 kt; section says "no data" for spots without any |
| UV (planned, SIMPLE-8b 1.8) | the UV tile's day peak: Open-Meteo's cloud-adjusted uv_index (the estimate the tile falls back to), kept beside the NWS number the tile showed | the EPA/NWS daily UV forecast for the spot's ZIP (getEnvirofactsUVDAILY, its UV_INDEX). No measured UV station near Virginia Beach, so the NWS forecast is the reference, not a measurement | same index / within 1 |

Each section shows: hit rate exact, hit rate within one step, sample size,
the last 30 days as a strip of day marks, and a short list of the latest
misses with the numbers ("8 Dec · Fair called · Surfline Poor · buoy 1.6 ft").

What already exists to build on: `scripts/measure-accuracy.mjs` and
`src/core/accuracy.ts` (air, wind, gust, wave, tide, sunset log; docs/accuracy.md),
the nightly skill workflow (the only workflow with write access, for
`public/skill/` only: a record file would need that permission extended to a
second folder, which is Jwilly's decision), and the truth log in
docs/batches/run-queue-3.md.

## Open questions for Jwilly

1. Where the job runs: extend the model-skill workflow (needs its write scope
   widened to a `public/record/` folder) or a separate workflow.
2. Whether Jwilly's own logged checks count in the public surf and colour
   sections, labelled "logged by the developer", or stay out until testers log too.
3. The page's name in the app ("Our record") and where it lives (About? the menu?).

## Build order

1. Sections that need no new data: tide, temperature/wind/sky now (measure-accuracy
   already scores them).
2. Surf size vs buoy, fog vs visibility.
3. Rain vs radar (needs a radar-frame scorer), colour vs log (needs a rating
   button), drone wind (needs a sounding source).
4. The phone's scoreboard and the local blend weights.
