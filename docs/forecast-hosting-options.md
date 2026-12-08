# Open-Meteo: free, key, or our own (S2.1, 7 Dec) — options only, nothing bought

Decision for Jwilly. Nothing here is switched on.

## Where we are (since S2.1)

Every forecast the app asks goes through this app's functions (api/forecast.ts,
api/home.ts) and is kept at Vercel's CDN per 0.05° square and hour (home: 10
min). Open-Meteo sees Vercel's addresses, not phones. A carrier's shared
address no longer matters; what matters now is how many *distinct questions*
(square × hour × request) the app sends Open-Meteo in a day, and whether
Vercel's outgoing address is shared with other Vercel projects that also use
the free tier (it can be: Vercel functions leave from shared address pools).

Open-Meteo's terms, read from open-meteo.com/en/pricing on 7 Dec 2026:

| plan | limits | use |
|---|---|---|
| Free | 600 / min, 5,000 / h, 10,000 / day, 300,000 / month, per address | non-commercial only |
| API Standard | 1M calls / month, no per-minute limit | commercial allowed |
| API Professional | 5M / month; adds the ensemble, historical, climate and seasonal APIs | commercial allowed |
| Enterprise | over 50M / month | |
| Self-hosted | the open-source server (AGPLv3) | |

Prices are not on that page (it links to a checkout); not quoted here.

## The options

1. **Stay free, cached (now).** Cost nothing. Risk: Vercel's shared outgoing
   address hits the free limit because of other projects; then every phone
   gets the cache's 429 until the minute/hour/day resets (the kept answer and
   the NWS fallback stand in, with their age). Watch: the 429 rate in the
   field; `node scripts/live-cellular-50.mjs` after a deploy.
2. **API key (Standard or Professional).** `OPEN_METEO_API_KEY` in Vercel's
   environment; api/forecast.ts already switches to the customer hosts with
   the key (no code change). Limits become ours alone. Note: the app asks the
   **ensemble** API (rain spread), which the page lists under Professional,
   not Standard; Standard would need that request dropped or answered
   another way. Needed anyway if the app ever earns money (free tier is
   non-commercial).
3. **Self-host the Open-Meteo server.** No per-call limit, our own address.
   Costs a machine with enough disk for the models we read (GFS, HRRR, ECMWF,
   marine) and someone to keep it updated; AGPLv3 server. Worth it only at
   volumes far above the Professional plan.

Recommendation: stay on 1 while the cached calls stay well under the free
limits, and move to 2 (Professional, for the ensemble) the day the 429 rate
is above zero in normal use or the app becomes commercial.
