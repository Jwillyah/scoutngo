# Fifty phones behind one address, live

Run 2026-12-08T00:29:17.039Z · node scripts/live-cellular-50.mjs https://scoutngo.com after · 50 phones at once, then 50 more 3 s later, all from this one address · square 36.85, -76.30 (Norfolk) · hour 2026-12-08T00 · each phone: /api/home and the briefing's wind through /api/forecast (the app's own builders).

| burst | request | sent | 200 | 429 | HIT | STALE | MISS | median ms |
|---|---|---|---|---|---|---|---|---|
| first fifty | home | 50 | 50 | 0 | 0 | 0 | 50 | 1094 |
| first fifty | wind | 50 | 50 | 0 | 0 | 0 | 50 | 1484 |
| fifty more, 3 s later | home | 50 | 50 | 0 | 50 | 0 | 0 | 62 |
| fifty more, 3 s later | wind | 50 | 50 | 0 | 50 | 0 | 0 | 62 |

Reached Open-Meteo (MISS): 100 of 200.

PROBLEMS: 0
