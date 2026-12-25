BATCH POLISH-3 · all the small UI/UX fixes before launch (25 Dec). Feature freeze: fixes and polish only, no new features. Model proposes, code computes.

FIRST: some items below may already be done by 8d-2h / 8d-2i. Check each against the live app before touching it. If it's done, write "already done" in the report and skip it.

0 · Buoy card reads the wrong wave (accuracy, do first)
- 25 Dec 11:15, Sandbridge: the Cape Henry card said "5.9 ft · 5 s NW · ≈ 2.0 ft at this beach · smaller than forecast". That 5.9 ft is wind chop blowing OUT to sea (offshore WNW wind). The real swell was 2.6 ft 12 s ESE. Surfline said 3–4 ft, our headline said 3–4 ft (hit), so the card's verdict was wrong.
- The buoy card, its "matches / smaller / bigger" verdict, and the 8d-2i buoy anchor all use only the swell partitions moving toward the beach (within ±90° of the beach's facing). Wind sea moving offshore is shown as a second line: "+ 5.6 ft wind chop, blowing out to sea".
- Test: the 25 Dec fixture → card ≈ 3–4 ft, verdict "matches the forecast", anchor leaves the headline at 3–4.
- Replay 24 Dec 12:26 (7.5 ft 12 s) and 14 Dec Kitty Hawk: unchanged or closer to truth.

1 · Home
- Surf-only Home is half empty: add a Buoy tile (reading, period, ≈ height at this beach, verdict, from the section 0 selector) and a Cams tile (nearest 2 facing the water, link-out, free first). No empty space below the cards.
- One way to open things: tapping a card opens its page. The big Map button is the only map entry on Home. Remove the "map ›" links from the Weather, Wind and Sky cards (each page keeps the map icon in its header).
- The "Now" station must not flip between loads: nearest station, sticky unless stale.
- "NWS" tag under days on the surf strip: remove it. If the NWS surf forecast was used, say so in the day sheet.
- Wind tile time labels (now · 1p · 3p) under the arrows: restore if missing.
- Sky tile "—" while loading: show a skeleton or the last value.
- Measure Home cold and warm load (was 3.4 s cold, 0.7 s warm). Report both. Fix only if there's an obvious single cause.

2 · Surf week strip (Home and Surf page)
- Today vs Best: Today gets a "Today" label/underline, no box. Best gets a soft fill in its quality colour plus a small "Best" chip. Never two bests.
- Per-day: a small wind arrow tinted offshore/onshore under each day.
- "Poor–fair" must not break over two lines or truncate. Shorten the label or let the dashes carry the colour.

3 · Surf pages
- The blue Surf page: hide it behind a flag (hide, don't delete). Move to the grey page only: the "range, not a promise" chart with buoy dots, and the full Buoys list with travel time. "More details ›" goes away or opens those sections.
- Swell tile leads with the swell that matters; wind chop is labelled chop (ties to section 0). Drop the line "swell · drives the forecast".
- Wind compass and Swell tile must not be cut off by the sticky footer.
- One disclaimer at the bottom, not two.
- Light tile wraps badly ("sunrise / 7:14a"): one line per event. Sun times from one selector everywhere.
- Wind card copy: "Cape Henry · no onshore turn" → "Cape Henry · stays offshore all day" (or "turns onshore ~2 PM" when it does).

4 · Alerts sheet, visual first
- Time bar from start to end with "now" marked.
- Big chips: wind, gusts, seas (parsed in code from the NWS text, shown only if parsed).
- A small map of the warned waters.
- "What it means for you": surf, drone, beach shots, one line each.
- Then "Full NWS text ›", cleaned: no asterisks, no ALL-CAPS WHAT/WHERE/WHEN, normal wrapping.

5 · Day sheet
- Move it to the new look.
- Replace "Side" on every daytime hour with what the light does for the shot, and merge identical hours ("9a–3p · hard top light").
- Full-moon days: moonrise/moonset rows with direction and % lit.

6 · Small copy
- Drone at exactly the limit: "23 kt at 400 ft · at the limit", not "Too windy" unless over it.
- Landing page example says "Fun · light offshore". Use our scale word ("Fair").
- Drone chart labels under 24 px: make them readable.

7 · Map edges
- Radar layer edges (the Canada/Europe/Japan coverage boxes erasing rain at their edges, 8d-2d 5.4): feather the edge instead of cutting. The forecast layer was fixed in 8d-2i.

PROOF: tsc -b, oxlint --deny-warnings, npm test, style + colour audits, speed and offline audits. Before/after screenshots 390×844 of every screen touched, plus 390×664 for Home.
RULES: gate watchdog 60 min, max 2 agents, one gate at a time, wait if load is over 6, hard stop 4 h. Group sections into at most 4 gates. Push after each gate. Revert a section that fails twice. Don't ask, log decisions.
REPORT (under 12 lines): per section landed / already done / parked, the Home load times, anything decided.
