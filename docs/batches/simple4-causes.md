# SIMPLE-4 causes

One entry per bug: what, why, and the commit that brought it in. Evidence is printed, not assumed.

## The home's weather strip held 0 hours on the gate's first looks (SIMPLE-3 leftover)

- **What.** On 25 Nov, under a full gate, home fit's first three looks (390×844 tab: Surf, Surf 3 PM, Fish) found the strip with 0 hours. Every later look had 48, and home fit alone passed.
- **Why: two parts.**
  1. The tile draws the strip from the forecast's hours and nothing else (`src/components/TileHome.tsx`, WeatherTile: `stripFrom(w?.strip ?? [], now)`). Until the forecast answers, the strip is an empty box. The temperature had a light bar (`Skel`) for that wait; the strip had nothing.
  2. home fit read the home on a clock: the parts appear, then a fixed `waitForTimeout(4000)`. On a cold gate server, under six lanes and an already loaded machine, the first looks' forecast took longer than that.
- **Evidence** (instrumented home fit, alone, quiet machine, 30 Nov):
  - In 2 of 35 looks the home drew while the weather tile was still loading (`data-loading` set, temperature empty). At that moment the strip had 0 slots.
  - In every other look it had 48 at the first read.
  - So the empty strip is exactly the forecast's wait, and the fixed 4 s is what turned a slow first answer into a failure.
- **Brought in by:**
  - a548072 (24 Nov, the 48 h strip), which drew no placeholder;
  - home fit's fixed settle wait, from 3da17e3 (11 Nov).
- **Fix.**
  - The strip is never empty (`src/core/homeWeather.ts stripState`): light bars stand in for the hours while the forecast is on its way, and when the forecast answered with none, it says "The hours didn't load".
  - home fit waits for the strip's own state (up to 20 s), and names a strip still waiting.
  - Test: `tests/homeWeather.test.ts › the strip is never empty`.
