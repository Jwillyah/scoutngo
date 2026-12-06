# Android: install now, Google Play later

Prep only (Batch SIMPLE-5, B2). Nothing here publishes anything. Lines marked
**check** are things to confirm in the console or the docs the day you do them;
the rest is stable and is how Android and Google Play have worked for years.

## 1 · Today: the PWA installs from Chrome

What makes Chrome offer "Install app" / "Add to Home screen" as an app:

- `public/manifest.json` with `name`, `start_url`, `display: standalone`, a
  192 px and a 512 px PNG icon, and a maskable 512 px icon. All three are there.
- `background_color` and `theme_color` are the app's dark navy
  (`--d-night-top` in `src/styles/tokens.css`, `#1c2a5e`). One source: the
  manifest, the page's `theme-color`, the first-paint line in `index.html` and
  the iPhone launch images all carry it, and `tests/androidManifest.test.ts`
  holds them to the token. The colour is the Android launch splash too: Chrome
  draws `background_color` behind the 512 px icon from the tap until the page
  draws. There is no animation.
- Served over HTTPS (Vercel).

`scripts/audit-android.mjs` (gate name: `android`) asks Chrome itself, over the
DevTools protocol, for `Page.getInstallabilityErrors` and expects none.

The app shows no install button of its own and does not listen for
`beforeinstallprompt`: Chrome's own menu and mini-infobar do the offering.
That is deliberate (feature freeze); a button is a feature to decide on later.

### The system Back button

Most pages open over the home without a history entry, so Android's Back would
leave the app from a page. `src/lib/systemBack.ts` makes the system Back press
the on-screen Back of the screen on top (a guard history entry is pushed after
a touch; a Back that reaches the first entry presses the visible Back button).
From the home, Back leaves, as Android apps do; from a home that has opened a
page before, it takes two presses (the first returns to the home's first entry,
the second leaves). Logic: `tests/systemBack.test.ts`; in a browser, the
`android` audit. **Not tested on a real phone** (see the checklist at the end).

## 2 · Google Play, as a Trusted Web Activity (TWA)

A TWA is a tiny Android app whose only screen is full-screen Chrome showing the
site. No code of the app is rewritten and the site stays the source of truth:
a deploy to Vercel is an update, no new Play release needed (except to change
the icon, name, or colours baked into the wrapper).

Two ways to make the wrapper, both producing an Android App Bundle (`.aab`):

1. **PWABuilder** (pwabuilder.com): enter the site's address, "Package for
   stores", Android. It builds on Bubblewrap and hands back the project, a
   signing key and the `assetlinks.json` snippet. Easiest first time.
2. **Bubblewrap** (`@bubblewrap/cli`, from Google's Chrome team):
   `bubblewrap init --manifest=https://<the site>/manifest.json`, then
   `bubblewrap build`. It asks for the package name, the app's name, and where
   to keep the signing key; it needs a JDK and the Android SDK (it offers to
   install both). `bubblewrap fingerprint` prints the key's SHA-256.

Decide before the first build, because they cannot change after release:

- **Package name** (reverse-domain, for example `app.example.scoutngo`; not
  chosen yet). It is permanent in Play.
- **The site address the TWA opens.** The digital-asset link below binds the
  app to one origin. Today that is the Vercel address; if a custom domain comes
  later, the link and the wrapper are redone for it.

### Digital Asset Links: `/.well-known/assetlinks.json`

For the TWA to open without a browser address bar, the site must prove it
trusts the app. The file lives at
`https://<the site>/.well-known/assetlinks.json`, is served as `application/json`
with no redirect, and reads:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "<the package name>",
      "sha256_cert_fingerprints": ["<SHA-256 of the signing certificate>"]
    }
  }
]
```

Which fingerprint: with **Play App Signing** (the default for new apps), Google
re-signs the app with its own key, so the fingerprint that goes in the file is
the one under Play Console > Release > Setup > App signing ("App signing key
certificate"), not your upload key's. Put both while testing a sideloaded
build signed with your own key. **check** the exact menu path; Play moves it.

**TODO (needs a signing key first): add `public/.well-known/assetlinks.json`.** It is not in the repo on purpose: a
file with a made-up fingerprint is worse than no file. When the key exists:
create the file, ship it, then check
`curl -sI https://<the site>/.well-known/assetlinks.json` returns 200 and
`content-type: application/json`. Vercel serves files in `public/` before its
rewrites (`vercel.json`), so no rewrite change is expected; confirm with that
curl. Add a test beside `tests/androidManifest.test.ts` then (the file parses,
holds the package name, and the fingerprint is 32 colon-separated bytes).

### The Play listing needs

- A **privacy policy URL**: the app already has `/privacy`.
- The **Data safety** form. What to say is in `docs/privacy-hosting.md`: no
  account, no analytics, nothing about the person leaves the phone; the venue
  coordinate goes only to the weather, tide and map services named there.
  **check** the form's current wording against what the app does the day you fill it in.
- Screenshots (phone), a 512 px icon, a 1024 x 500 feature graphic, a short and
  a full description. Contact sheets for a few screens are in the batch's
  sheets folder.
- The app bundle as `.aab`, and a **target API level** current enough for the
  year (Play raises it every August). **check** the number in the Play Console
  help the day you upload; Bubblewrap's current release targets a recent one.
- A one-time **developer registration fee** (US$25 at the time of writing,
  **check**) and identity verification for the account.

## 3 · The closed-test rule for a new personal account

Personal developer accounts created after 13 November 2023 must run a **closed
test with at least 12 testers who stay opted in for 14 days in a row** before
they can apply for production access. (It was 20 testers until the end of
2024; Google lowered it to 12. **check** that it has not changed again.)
Organisation accounts are exempt. In practice:

1. Create the app, upload the bundle to the **Closed testing** track.
2. Add a testers list (a Google Group or email list) and share the opt-in link.
3. Twelve people open the link and accept, and stay opted in; Play counts the
   14 days, and the tester count is shown in the Console.
4. Then "Apply for production" and answer the questions about the test.

Start the clock early: 14 days is the minimum, and the review of the
production application takes further days. Testers need only an Android phone
and a Google account.

## 4 · F-Droid, later

F-Droid builds apps from public source with its own signing key, and takes only
free software with no proprietary dependencies and no tracking. This repo has
no trackers, which fits. The open questions, all **check**:

- Whether F-Droid accepts a TWA wrapper at all (the wrapper depends on the
  browser the phone has, Chrome, which is not free software), or wants a
  WebView app instead.
- Whether the repo's licence is a free one F-Droid accepts (the repo is public;
  what licence it carries has not been decided in this batch).
- IzzyOnDroid (a third-party repo that serves signed APKs from GitHub
  releases) and Obtainium (installs straight from GitHub releases) are easier
  stops than F-Droid proper.

## 5 · Checklist for a real Android phone

The audit covers what a script can; these need a hand on a phone:

- [ ] Chrome menu offers "Install app"; the installed icon is the full-bleed
      mark with no white ring (the maskable icon).
- [ ] The launch shows the navy and the icon, then the home. No white flash.
- [ ] The status bar is the navy while the app is up.
- [ ] Back gesture and Back button from a page, a sheet, the Menu, the map: each
      closes the top screen, never leaves the app until the home.
- [ ] Pulling down on the home shows only the app's "Pull to refresh", not
      Chrome's spinner or a reload; on the map and in a page, nothing.
- [ ] From a Chrome tab (not installed) the same four.
