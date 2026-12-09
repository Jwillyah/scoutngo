# Where things live

The menu after the field test of 30 Oct: seven items grouped by job
(docs/ux-rules.md rule 24). The look did not change; only where things live.
The list is `src/lib/menu.ts`, and `src/components/icons.test.tsx` holds it.

"Taps from the map" counts from Plan's map with nothing open: the menu button
is one tap, an item or a place under it is the second.

## The tree, after

Batch I (2 Nov): the app opens on Today, every launch, in the home-screen
app and a Safari tab (a shared plan's link still opens the plan). The first
run asks "Where do you shoot?" (search, or the location once, rounded) and
offers known spots near there; Today's place name switches spots.

Batch H (2 Nov) replaced the side menu with a full-screen sheet: four live
cards and four rows (src/components/Menu.tsx). Each card opens its group on
its most useful page.

```
Menu
├── Today (card) ──── the briefing: Today · Tomorrow · This week
├── Sky (card) ────── the Sky page (Batch Pages, 9 Nov): the call, three
│   │                 checks, tonight's light, rare light this week
│   ├── Viewfinder · Calendar (buttons)
│   └── Color detail › (the Sky color page in full, on the map's sheet)
├── Water (card) ──── Surf (Land inland: Wind · Terrain light)
│   └── Surf · Tides · Wind · Buoys (tabs)
├── Drone (card) ──── Preflight, only with a drone in the kit
│   └── Fly (in Preflight) · Viewfinder (a row on the Preflight card)
├── Plan ─────────── the map; Setup from its venue pill; Call sheet is a
│                    row on its shoot card
├── Kit ──────────── what is in the bag; Exposure is its "Try your settings
│                    on a photo"
├── Saved ────────── spots, offline packs, past shoots
└── Settings ─────── Privacy and About live inside
```

Field has no menu place; it is reached by its address, `/field`.

## Every chip opens its page

| chip | opens | before 30 Oct |
|---|---|---|
| Golden | the Sky sheet's sun, moon and night (Batch Pages, 9 Nov: no tabs) | the golden card in the sheet |
| Wind | Water › Wind (the Wind page) | the wind card; the page was one tap more ("Five models") |
| Cloud | the Sky page (Batch Pages, 9 Nov; before: Sky › Sky color) | the cloud card in the sheet |
| Tide | Water › Tides | Tides page (unchanged) |

## The Sky sheet's tabs are gone (Batch Pages, 9 Nov)

Weather and Sky are pages of their own: the home's "Weather ›" (and its
temperature and hourly strip) opens the Weather page; the home's Sky card,
the menu's Sky card and the map's Cloud chip open the Sky page.
Special light is the Sky page's "Rare light this week"; the calendar opens
from the Sky page's Calendar button. The map's Sky sheet stays for two doors
only, with no tabs: the Sky page's "Color detail ›" (the colour clock, the
log), and the sun, the moon and the night from the Sky page's "Sun, moon,
night ›", the map's Golden chip and the home's Moon card.

## Taps from the map, before and after (30 Oct)

| feature | before | after |
|---|---|---|
| Sun (rise, set, line it up) | 3: menu, Sky, Sun tab | 1: Golden chip (Now, Sun page) |
| Moon | 3: menu, Sky, Moon tab | 2 + swipe: menu, Sky, swipe to Moon |
| Night / Milky Way | 2: menu, Sky (Night first) | 2 + swipe: menu, Sky, swipe twice |
| Sky color | 3: menu, Sky, Sky color tab | 1: Cloud chip |
| Colour clock (Preview) | 3: menu, Sky, Preview tab | 1: Cloud chip, under the verdict |
| After the shoot, hit rate | 3: menu, Sky, Sky color tab | 1: Cloud chip, at the foot of Sky color |
| Special light | 3: menu, Sky, Special tab; 1 from the status line when on now | 3: menu, Sky, Special; 1 from the status line when on now |
| Calendar, the month | 3: menu, Sky, Calendar tab | 3: menu, Sky, Calendar (opens on the month, Batch G) |
| Seasons | 3: menu, Sky, Seasons tab | removed (Batch G: the year's compass was mislabelled; the map draws the sun lines) |
| Tides | 1: Tide chip | 1: Tide chip |
| Surf | 2: menu, Surf | 2: menu, Surf (under Water) |
| Wind, five models | 2: Wind chip, Five models | 1: Wind chip |
| Exposure | 2: menu, Exposure | 2: menu, Exposure (under Kit) |
| Kit | 2: menu, Kit | 2: menu, Kit |
| Saved spots | 2: menu, Saved spots | 2: menu, Saved |
| Preflight | 2: menu, Preflight | 2: menu, Fly |
| Viewfinder | 2: menu, Viewfinder | 2: menu, Viewfinder (under Fly) |
| Call sheet | 2: menu, Call sheet | 2: menu, Call sheet (under Plan) |
| Shoot now | 3: menu, Sky, "Now, where I am" | 2: menu, Shoot now (under Plan) |
| Setup | 1: the venue pill | 1: the venue pill; 2: menu, Setup |
| Settings | 2: menu, Settings | 2: menu, Settings |
| About | 2: menu, About | 2: menu, About (under Settings) |
| Field | the address `/field` | the address `/field` |

Every feature is within two taps of the map, but the month calendar (three
taps and a button) and Moon and Night (two taps and a swipe).

## The Weather map (Batch SIMPLE-5, addendum B3, 5 Dec)

One screen, the Weather map, with Wind | Radar | Clouds on its bar. Its layer
and time are in the address (`?layer=radar&t=now`, src/core/weatherMapRoute.ts):
entering pushes an entry, switching layers replaces it, and Back (the arrow,
the phone's gesture or button) pops it and goes where you came from. An
address that names a layer opens the map on it. It opens regional (about
250 km across, the spot in the middle) on the dark vector map; street level
only when you pinch in.

| way in | opens |
|---|---|
| Home › Wind tile ("map ›") | Wind |
| Home › Weather tile's rain line ("map ›") | Radar, at now |
| Home › Sky tile's "clouds map ›" (the tile itself is the Sky page) | Clouds |
| Home › Map | the last layer used (kept on the phone), or the plain map |

## The system Back on Android (Batch SIMPLE-5, B2)

Pages and sheets that are state, not addresses, used to let Android's Back
leave the app. `src/lib/systemBack.ts` now presses the on-screen Back of the
screen on top (sheets and the Menu first, pages next, the map's "Back to the
home" last); from the home itself Back leaves. Gate: `android`
(scripts/audit-android.mjs), logic in tests/systemBack.test.ts. When a new page
or sheet is added, its Back or close button must be in `BACK_CONTROLS`, or the
system Back will skip it.

## Swipe back from the left edge, the installed iPhone app (SIMPLE-8, 4.7)

In the app launched from the iPhone's home screen, a swipe from the left edge
presses the ‹ of the page on top (`src/lib/edgeSwipeBack.ts`), so it lands
exactly where the ‹ would. Not in a Safari tab and not on Android, which have
their own. docs/gestures.md has the gesture; gate: `swipe back`.
