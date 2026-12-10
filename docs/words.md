# Words

One thing, one name, everywhere (Batch QA, Section 2). `tests/words.test.ts`
fails on any banned variant in a string the app shows.

| Say | Never | Notes |
|---|---|---|
| Sky color | Sky fire, Sunset color, Fire | The page and the feature. "Color detail" is its full page. |
| Color likely · Color possible · Color unlikely | Fire likely, "Big color", Go/Maybe/Skip as a headline | The call's words (`colorWords`). The models' agreement is said as a count, "5 of 5", never with a word of its own. |
| offshore · onshore · cross-shore | Cross, crossshore | `sideWords`; a pill may capitalise the first letter. |
| Calm · Light and variable | a direction under 3 kt | `calmDirection`. |
| Poor · Poor-Fair · Fair · Good | Small, Fun, Firing as the pill | The surf pill is quality (`surfQuality`, src/core/surfCall.ts); the number beside it is the size. "Poor · choppy" and "Fair · textured" when the wind chops the water. |
| Calm · glassy | a side of the beach under 5 kt | `CALM_GLASSY_WORDS`: no onshore/offshore word when the wind is under 5 kt. |
| Flat · Small · Rideable · Fun · Firing | Solid, Big, Epic | The surf size tag (`surfTag`), kept for "worth going" (`surfOn`) and the filters, not the pill. Size words (knee, waist…) are a different thing and stay. |
| Today · Tomorrow · Week | Tmrw, Tom., 7-day | |
| Sunrise · Sunset | Sun up, Sun down | |
| golden hour · blue hour | Golden Hour (mid-sentence) | Lower case in a sentence. |
| AM · PM | Am, am, a.m. | Both ends of a range carry it (the clock audit). |
| didn't load · retrying | did not load, failed to load, error | What failed, then what happens next. |
| The forecast did not say | no data, N/A, null, undefined | A dash in a number's place. |
| kt · mph · km/h · m/s | kts, knots (in a value) | The user's unit, `windUnitLabel`. |
| ft · m | feet (in a value) | |
| Plan a shoot | Plan, Shoot setup (as a button) | The + on the map and the menu row. |
| Preflight | Pre-flight, Checklist | |
| Viewfinder | AR, Camera view | |
| 5 kt SSW · gusts 9 | g9, G9 | SIMPLE-8, 3.4. Gusts within 3 kt of the wind are not said ("5 kt SSW"); under 3 kt the wind is "Calm", no direction, no gusts (`windLine`). |
| kt | (unexplained) | Settings › Units says it once: "kt = knots". |
| scattered · broken · overcast at 2,500 ft | SCT025, BKN120, "12k" in a sentence | A station's cloud report in words; a chip may keep "≥12k". |
| Oceana airport · Cape Henry | KNTU, 44099 as the name | A station's name first; its id only in secondary text (the rows, How we got this). |
| minor · moderate · strong · severe · extreme storm | storm G1…G5 | NOAA's words for its geomagnetic storm scale (`kpWord`). |
| 40% cloud | avg 40% | |
