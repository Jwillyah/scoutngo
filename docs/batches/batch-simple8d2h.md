BATCH 8d-2h · Home says two different things (found 23 Dec 12:23). Run AFTER 8d-2g lands (same files). Feature freeze: fixes only.

Evidence: two Home screenshots taken in the same minute (12:23, Virginia Beach), plus the Surf page and buoy page at 12:24.

| Thing | State A | State B |
|---|---|---|
| Temp | 65°, "High cloud", no station line | 68°, "Oceana 11:56 AM", "Mostly cloudy" |
| Wind gusts | gusts 37 kt | gusts 22 kt |
| Surf chip | Storm surf · blown out | Poor · choppy |
| Sky | "—  storm · no color call" | 3 dots, "Some color", sunset 4:52p WSW |

Surf page same time says Today "Very poor". Cape Henry card says "≈ 2.3 ft at this beach · matches the forecast"; buoy page says "Bigger than forecast · forecast ≈ 1.4 ft at this beach". Headline says 2–3 ft.

1 · One Home, not two
- Find what produces State A vs State B (first paint from cache vs live? the back-off path? a different selector?). Report which.
- Every number and chip on Home comes from the same shared selector before and after refresh. A cached first paint shows the same values the selector would give for that data, plus its age if it's older than 15 min.
- Test: render Home from cached data, then from live data with the same payload → identical text.

2 · A marine alert is not a storm sky
- The Gale Warning starts 7p. Sunset is 4:52p. It must not turn the sky to "storm · no color call" or the surf chip to "Storm surf" before it starts.
- Alerts only affect the hours they cover. Marine alerts (gale, small craft) never gate the sky call on their own; the sky storm gate is thunder, heavy rain or the cloud data only.
- Surf "storm surf" wording only in hours inside a gale or storm warning.
- Test with today's fixture: sky call at 4:52p is not gated; surf chip at 1p is not "Storm surf".

3 · Gusts
- The Home "gusts" figure is the current hour, same selector as the hourly row. If we want the peak, it says so: "gusts to 37 kt tonight".

4 · Surf rating, one answer
- Home chip and Surf page Today must give the same rating for the same hour (Home said Poor, Surf page said Very poor). One selector.

5 · Buoy vs forecast, one answer (promoted from POLISH)
- "Forecast at this beach now" on the Cape Henry card, the buoy page and the Surf headline all read the same value: the current hour of the surf range selector. "Matches" vs "Bigger than forecast" decided once, in code, with one threshold, shown the same on both screens.
- Test: same data → same verdict on both screens.

6 · Copy
- Surf page Today, past part of the day: "passed", not "— not forecast".

PROOF: tsc -b, oxlint --deny-warnings, npm test, the style audit. Screenshots of Home cold start and after pull-to-refresh, Surf page, buoy page, all 390×844.
RULES: gate watchdog 60 min, max 2 agents, one gate at a time, hard stop 3 h, wait if load is over 6. Push after each section.
REPORT (under 10 lines): what caused State A, what landed, anything parked.
