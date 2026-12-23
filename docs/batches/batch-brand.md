BATCH BRAND · Eye logo + brand colors everywhere (decided 13 Dec 2026, prompt updated 22 Dec). Feature freeze still on: this is look only, no new features. Runs IN PARALLEL with 8d-2g (local) and LEDGER-0 (cloud), 23 Dec.

PARALLEL RULES (23 Dec)
- Work on branch brand, not main. Open a PR when done; don't merge it yourself.
- 8d-2g is changing the weather page, sky and back-off code on main at the same time. Don't touch those files except tokens.css, skyGlass.ts gradient stops and brand/header components. Before each push: git fetch, rebase brand on origin/main, re-run the section's tests.
- If a rebase conflicts outside the brand files, stop and report it; don't resolve it by taking your side.
- Your own gate only. Hard stop at 4 h.

BEFORE YOU START
- git pull.
- If ~/Downloads/ScoutNGo_Brand_Kit_V1.zip is there, unzip it to design/brand/kit-v1/ (keep originals, don't edit them) and read its BRAND.md. If it's not there, carry on: everything you need is in this prompt (the eye SVG is at the bottom).
- If ~/Downloads/scoutngo-eye-icon-test.png is there, copy it to design/brand/ as the approved test board.

DECISIONS (don't re-open)
- Logo: the white eye (two tapered curves + solid round center) on the ORANGE tile. Blue tile is the alternate only.
- Orange tile, contrast-fixed: gradient top-left → bottom-right #FFB13B → #E8620F (middle) → #B8410A, soft white top gloss (30% → 0). White eye vs the middle stop = 3.4:1. Never fade the tile to red: red means hazard.
- Blue alternate tile: #2A9BE0 → #0E5FA8 → #09264D.
- Navy: the kit's Deep Ocean #09264D replaces the app's indigo navy #1C2A5E.
- Wordmark: "ScoutNGo", exact capitals. White "ScoutN" + orange "Go" (#FF7900) on dark. Manrope ExtraBold for the wordmark ONLY. Archivo stays the app font everywhere else.
- Tagline: "Everything outside. Free. Open source. No ads. No tracking."

1 · Tokens
- Add to src/styles/tokens.css: --brand-orange #FF7900, --brand-gold #FFBF38, --brand-navy #09264D, --brand-sky #168BD2, --brand-white #FFFFFF, --brand-midnight #08111F.
- Swap #1C2A5E for --brand-navy in: index.html theme-color, public/manifest.json theme_color + background_color, and --d-night-top (src/core/skyGlass.ts night/blue/golden all start from it, which is fine). Re-tune the night gradient's mid and low stops toward deep ocean (for example #071D3B, #05122A) so night reads ocean blue, not indigo. Check the blue-hour and golden gradients still blend from the new top; report before/after screenshots.
- Leave the day, overcast, rain and fog skies alone. Leave --surface-1/2/3 and --surface-raised alone (they're neutral near-blacks, not navy).
- Gold main button stays (#ffe58a → #f5b021 → #e2621b). Teal stays small chrome only.
- Brand orange never goes into charts or data colours (drone, sunrise etc keep theirs). Red stays hazard only.
- Run scripts/audit-colors.mjs. Every text passes AA on the new navy. Report anything that moved.

2 · One logo master
- Save the eye at the bottom of this prompt as ONE file, src/assets/brand/eye.svg. It's a draft redraw: keep it in one file so a refined vector can replace it later in one swap.
- Generate the tile versions from that master + the tokens with scripts/make-icons.mjs (and scripts/measure-icon-contrast.mjs for the ratios), not hand-made PNGs: orange tile, blue tile, mark-only white, mark-only navy.
- Tile layout: rounded square (rx = 22.5% of the side), eye scaled to 82% and centred, gloss = white rect over the top 45%, 30% → 0.
- Small sizes: test the eye at 16 and 32 px. If it turns to mush, make a small version (thicker curves, center dot kept only if it still reads). Tell me which you used.

3 · Replace the placeholder pin everywhere
- favicon.svg (+ a 32 px PNG/ICO fallback), apple-touch-icon 180, manifest icons 192 + 512, maskable 512 (eye inside the 80% safe zone, full-bleed orange), all iOS splash screens (scripts/make-splash.mjs: eye tile centred on #09264D), Android splash via manifest background_color.
- In the app: Landing/home brand block, About, How it works, Credits, Settings header, and any other place the old pin or the "ScoutNGo" text logo shows (grep the old icon files and the word ScoutNGo in src/components). One <BrandMark> component and one <Wordmark> component.
- Self-host Manrope ExtraBold for the wordmark only (subset to S c o u t N G, woff2, preload). No font CDN.
- Delete the old pin icon files and the old tile gradient (#ffe58a / #e27636 / #8d1f5a in public/favicon.svg and the icon script) and any scratch files. Nothing may still reference them.

4 · Copy
- Use the tagline on the home brand block, and on the first screen after the splash if there's room. No em dashes anywhere. Never "safe", "clear" or "legal".

PROOF
- tsc -b, oxlint --deny-warnings, npm test, the style + colour audits.
- Screenshots: iPhone WebKit 390×844 tab + home-screen (standalone) + 390×664 short tab, Android Chromium 412×915 tab + PWA. Include: home, one page with cards, the menu, the splash, a night sky, and the installed home-screen icon on a dark and a light wallpaper.
- One commit per section, full gate, push after each. Revert a section that fails its own tests twice.

REPORT
- Per section: what changed, files touched, the contrast table (old vs new navy), the small-size icon decision, anything you didn't do.
- Note in the launch list: "Real logo" = draft vector in place; final refined vector + trademark check still open.

THE EYE (draft master, white on transparent, 512 × 512)
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g fill="#FFFFFF"><path d="M 79,247 C 145,167 208,137 272,137 C 342,137 399,177 434,230 Q 441,242 431,245 Q 425,248 418,240 C 370,191 323,176 272,177 C 208,177 157,219 112,269 Q 101,282 90,271 L 77,259 Q 71,253 79,247 Z"/><path d="M 433,265 Q 445,275 435,286 C 370,359 311,384 249,384 C 181,384 126,347 91,303 Q 84,294 92,290 Q 99,286 107,294 C 153,335 201,345 249,345 C 312,345 364,306 402,263 Q 415,251 433,265 Z"/><circle cx="256" cy="256" r="55"/></g></svg>

THE ORANGE TILE (reference, 512 × 512; the eye group is the SVG above)
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="t" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#FFB13B"/><stop offset="0.5" stop-color="#E8620F"/><stop offset="1" stop-color="#B8410A"/></linearGradient><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.30"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="512" height="512" rx="115" fill="url(#t)"/><rect x="40" y="16" width="432" height="220" rx="110" fill="url(#g)"/><g transform="translate(256 256) scale(0.82) translate(-256 -260)"><!-- eye paths here --></g></svg>
