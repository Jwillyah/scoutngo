# POLISH-3b 5+6 and 7: the gate of 28 Dec, refused

Both patches (polish3b-56.patch, polish3b-7.patch) applied clean on d3eb31d;
tsc, oxlint and the whole unit suite (865 files) passed. The commit's gate
(both as one commit) refused on 3 of 62 audits. They stay parked.

- a11y: the Weather tile's sunset hour label ("5:05p", `.hwtile__h--sun .hwtile__at`,
  `var(--sun)`) at 4.1:1 (4.0:1 in storm) over the tile's lighter sky ground, in
  every sky; 4.5:1 needed. Proposed: the dark backing the Home picture ticks
  already use (`.hpic__tick`: `rgb(20 24 60 / 0.82)`, 0 2px padding, 3px radius).
- speed: cold first number 4003 ms (median of 3: 4003, 3994, 4019) against the
  3960 ms ratchet, the same in both solo runs. The boot chunk grows 7.3 KB
  gzipped (333,056 to 340,404 bytes against d3eb31d's build), about 40 ms at the
  audit's 1474.56 kbit/s. In the boot chunk, by source map: TileHome.tsx 40,960,
  HomePics.tsx 9,338, tideScrub.ts 3,436, weatherCurve.ts 3,199 bytes (minified).
  The ratchet is never raised: the patch needs a cut of at least that much from
  boot (the drag and swipe readouts on first touch, or something the first
  number does not need).
- android: "surf: could not tap its tile" (locator.tap timed out on
  `.home [data-tile="surf"] .htile__open`), then no page over the home. The
  patch does not touch the Surf tile; not yet run alone, so load is not ruled out.
