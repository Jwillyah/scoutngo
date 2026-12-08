# Fifty phones behind one address, live

Run 2026-12-07T22:48:04.115Z · node scripts/live-cellular-50.mjs https://scoutngo.com · 50 phones at once, then 50 more 3 s later, all from this one address · square 36.85, -76.30 (Norfolk) · hour 2026-12-07T22 · each phone: /api/home and the briefing's wind through /api/forecast (the app's own builders).

| burst | request | sent | 200 | 429 | HIT | STALE | MISS | median ms |
|---|---|---|---|---|---|---|---|---|
| first fifty | home | 50 | 0 | 0 | 0 | 0 | 50 | 729 |
| first fifty | wind | 50 | 47 | 0 | 0 | 0 | 50 | 1558 |
| fifty more, 3 s later | home | 50 | 0 | 0 | 0 | 0 | 50 | 539 |
| fifty more, 3 s later | wind | 50 | 50 | 0 | 50 | 0 | 0 | 435 |

Reached Open-Meteo (MISS): 150 of 200.

PROBLEMS: 4

- first fifty home: 50 not 200 (500)
- first fifty wind: 3 not 200 (504)
- fifty more, 3 s later home: 50 not 200 (500)
- 150 of 200 requests reached Open-Meteo (MISS): the cache is not being shared
