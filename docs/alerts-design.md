# Alerts that hold no user data · design (SIMPLE-8, Section 5)

**Design only. No code in SIMPLE-8.** Decided 9 Dec: build options 1, 2 and 3
after the testers (launch plan stage 4, "alerts 1–3 after"). Option 4 is off
the table; it is described below only so the reason stays written down.

## What exists today

- **Go alerts while the app is open** (docs/go-alert.md, src/lib/goAlert.ts).
  The open page checks once a minute and shows the phone's own notification.
  When the phone suspends the page, nothing runs. Kept on the phone:
  the setting and the keys already announced.
- **The sky-call calendar feed** (api/calendar.ts, src/core/calendarFeed.ts).
  Opt-in, off by default. A calendar app subscribes to a URL holding the venue
  rounded to 2 decimals (about a kilometre). That is the one place a rounded
  coordinate leaves the phone, and Settings says so. The function logs nothing
  and keeps nothing; Vercel's request log keeps the request line for an hour.

Options 1–3 below add alerts while the app is closed. None of them adds an
account, a server-side list of people, or a stored position.

## The four options

| | 1 · On-phone checks | 2 · Public spot feeds | 3 · Calendar reminder | 4 · Minimal Web Push (off the table) |
|---|---|---|---|---|
| What the person sees | A local notification: "Sunrise looks Good at Croatan · 6:50" | A notification from the app they subscribed with (ntfy, a Nostr client, an RSS reader) | A calendar event with an alarm: "Sunrise check · Croatan" | A push notification |
| Where the decision is made | On the phone, by the installed app's service worker | On our server, for **curated spots only** | Nowhere: a fixed time the person picked | Our server, per subscriber |
| What leaves the phone | The forecast requests the app already makes (same rounded points, same as opening the app) | Nothing: the phone does not take part | Nothing: the .ics file is made on the phone | A push token, a rounded area, a threshold |
| What we store | Nothing | Nothing about anyone: per curated spot, the last event published (public by design) | Nothing | Token + rounded area + threshold, until unsubscribe |
| Who knows who is subscribed | Nobody | The feed host's logs only (ntfy server / Nostr relays / whoever fetches the RSS), and they see a feed name, not a person; **we never know** | Only the person's calendar | We would |
| iPhone | No (see below) | Yes, through the ntfy app / a Nostr client / an RSS reader | Yes | Yes (iOS 16.4+, installed PWA) |
| Android | Chrome on Android, installed PWA only | Yes | Yes | Yes |
| Spots covered | Any saved spot (the phone knows them) | Curated spots only (we publish them, so we choose them) | Any spot (the event just says the name) | Any |
| How fresh | When the browser decides (see below) | When our job runs (e.g. every 30 min before sunrise/sunset) | Not at all: a fixed reminder, no forecast in it | Server's schedule |

### 1 · On-phone checks (Android, Periodic Background Sync)

An installed PWA on Chrome for Android can register a `periodicsync` task. The
service worker wakes up, re-reads the forecast for the saved spots (the same
requests the app makes when open, with the same rounded points), runs the
same Go rule as src/core/goAlert.ts, and shows a local notification if a call
crosses the threshold. Nothing new leaves the phone, and nothing is kept
anywhere except the "already said" keys that exist today.

Limits, said plainly in Settings:
- Chrome on Android only, and only for the installed app. Safari and Firefox
  do not implement Periodic Background Sync.
- **The browser decides how often**: the interval asked for is a minimum, and
  Chrome scales it by how much the site is used (site engagement). An app
  opened rarely may be checked about once a day or not at all. On battery
  saver or without a network it does not run. So it can miss a sunrise; it is
  a bonus, not a promise.
- Needs the notification permission (it already exists for Go alerts).

Work to build: a `periodicsync` handler in the service worker that imports the
same core rule (no copy of the logic); a check that the service worker's
forecast requests carry the same identity and rounding as the page's
(tests/requestIdentity.test.ts); a Settings line that says when the last
background check ran, from the phone's own record.

### 2 · Public spot feeds (ntfy, Nostr, RSS)

Our server already makes the sky call for a rounded point for the calendar
feed. A scheduled job does the same for the **curated spots** (a public list
in src/data/) and publishes "firing now" events to one public channel per spot
and event kind, for example `scoutngo-croatan-sunrise`:

- **ntfy**: a POST to a topic on ntfy.sh (or our own ntfy server; it is open
  source and self-hostable). People install the ntfy app and subscribe to the
  topic themselves. ntfy topics are public by name: anyone who knows the name
  can read it, which is the point here.
- **Nostr**: the same event signed by a ScoutNGo key and sent to a few public
  relays; people follow that key in any Nostr client.
- **RSS/Atom**: a static feed file per spot, rebuilt by the job; any reader can
  poll it.

What is stored: per spot, the last event published (so it is not sent twice).
Nothing about any reader. The subscriber list, if any exists, belongs to the
ntfy server or relay, not to us; if we self-host ntfy, its access log is the
one thing to turn off and document.

Limits: curated spots only (a person's own spot cannot be published without
publishing where they are); the job adds forecast requests on our side; the
words must follow the same rules as the app (never "clear of hazards").

### 3 · Calendar reminders (.ics made on the phone)

A button "Add a sunrise check" makes a one-off `.ics` file **on the phone**: a
calendar event at a time the person picks (e.g. 20 minutes before sunrise
tomorrow, computed on the phone), titled with the spot's name and a link back
into the app. It holds no forecast, so it needs no server and nothing is sent.
It works on iPhone (Safari hands the file to Calendar) and on Android.

This is different from the existing subscription feed: the feed updates with
the forecast but needs the rounded coordinate in its URL; the reminder never
updates and needs nothing. Offer both, and say which is which.

Limits: the reminder fires whatever the sky does ("check the app now"), so its
words must say that, not a call. Repeating reminders (every clear-looking
morning) are not possible without a server; a weekly repeat at a fixed time is.

### 4 · Minimal Web Push (off the table)

Would store an anonymous push token, a rounded area and a threshold per
subscriber, deleted on unsubscribe, documented publicly. It is the only option
that works on a closed iPhone with a real forecast in the alert, and it is the
only one that holds data about a person (a rounded area tied to a device
token). Decided 9 Dec: not built. It would need Jwilly's sign-off and a public
privacy note before anyone could reopen it.

## Order to build after the testers

1. **3 · Calendar reminder** first: no server, works on iPhone, smallest.
2. **2 · Public spot feeds**: ntfy first (one POST per event), RSS second
   (static files), Nostr third.
3. **1 · On-phone checks**: Android only, behind the same Go alert switch.

## Tests each will need

- 1: the service worker's requests carry nothing new (tests/requestIdentity.test.ts
  extended); the background rule is the same function as the foreground one.
- 2: the job publishes only curated spot ids; a run with no change publishes
  nothing; the words pass the hazard-wording audit.
- 3: the .ics is made with no fetch at all; times through formatClock in the
  spot's zone; the summary never states a forecast.
