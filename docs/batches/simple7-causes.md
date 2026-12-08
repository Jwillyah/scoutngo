# SIMPLE-7 · causes

## S2.1 · "Fails on cellular" (7 Dec, 12:51 PM on 5G near Norfolk; 1:54 PM on Wi-Fi)

Three causes, found in this order; the carrier address was the smallest of them.

1. **No build reached a phone after 11:54.** Every Vercel deploy from b5ccf3a
   (SIMPLE-6 H7 part 2, 12:26) to 98ddb6c failed. Vercel's log:
   `The Edge Function "api/forecast" is referencing unsupported modules:
   __vc__ns__/1/api/home.js: ../src/lib/tideSheetData.ts, ./forecast.ts`.
   api/home.ts was an Edge Function importing files of this repo by their .ts
   names, which the edge bundler refuses. scoutngo.com kept serving d7e502f
   (the build stamp in its index.html), and /api/home answered 404. The gate
   never bundles the functions, so nothing local could see it. Introduced by
   b5ccf3a. Fixed in bed0b29 (home on the Node runtime;
   tests/apiRuntime.test.ts refuses an Edge Function with a relative import).
   Consequence: everything committed on 7 Dec after 11:54 (D1's coloured surf
   tile among it, S2.6) was never on the phone during the field test.
2. **Every Node function that imports this repo crashed on Vercel.** After
   bed0b29 deployed, /api/home answered 500 FUNCTION_INVOCATION_FAILED, and so
   did /api/calendar and /api/pirep (older; the same shape): `Error
   [ERR_MODULE_NOT_FOUND]: Cannot find module '/var/task/src/lib/
   tideSheetData.ts' imported from /var/task/api/home.js`. Vercel compiles each
   file to .js and keeps the `.ts` in the import. Reproduced locally with
   `vercel build` (the same crash loading .vercel/output/functions/api/
   home.func/api/home.js in Node), fixed by api/tsconfig.json with
   `rewriteRelativeImportExtensions` (the builder reads the tsconfig nearest
   the function): after it, home, calendar, pirep, forecast, buoy and search
   all load from the build output, and home's handler answers 200 with its
   10-minute CDN header. When calendar and pirep started failing was not
   traced in this run.
3. **The phone asked Open-Meteo itself first.** Since Batch DRONE 0.5 the
   store asked Open-Meteo from the phone and went through the forecast cache
   only after a refusal or no answer. Behind a carrier's shared address (CGNAT)
   the free per-address limit is everybody's; the 1:54 "Weather service busy,
   retrying in 1 min" is that refusal. bed0b29: with the cache set, every
   forecast goes through it only.

Live proof, 50 phones on one address: `node scripts/live-cellular-50.mjs`.
Before the tsconfig fix (bed0b29 deployed): measurements/2026-12-07-cellular-50-before.md
(/api/home 500 for all 100; the wind through the cache: the first fifty all
went to Open-Meteo, 3 of them 504; the second fifty all answered from the
cache). The CDN does not collapse requests that arrive together before its
first answer is kept; the script judges the second fifty.
Options for a key or our own server: docs/forecast-hosting-options.md.
