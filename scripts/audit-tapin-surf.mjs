/*
 * THE SURF AND FISH TAP-IN PAGES (Batch SIMPLE-2, Section 4), checked inside
 * scripts/audit-tapin.mjs's look loop (one browser context per size, the
 * Tide page already open there). Not run alone.
 *
 * Surf, at each size: the page, its title and "<spot> · now", the four tabs
 * in order with Now on, "NOW · <word>" and a range in feet, the 24 hourly
 * bars and the thin tide curve under them, rows Best · Tide · Swell · Water
 * then More details, the foot, nothing covered, every button 44 px, the last
 * row reachable. At 390 x 844 also: each tab opens its content (Week's seven
 * days, Cams' rows, each one tap to its link, Buoys' body), the tapped cam is remembered on
 * the phone and by nothing else, "More details ›" opens the old page and Back
 * returns.
 *
 * Fish, when the home routes to it (a tile that is not there yet is said, not
 * failed): title, Today · Week, the tide curve (chart) , rows Moon · Pressure
 * · Water · Wind, and Week's seven days.
 *
 * It counts what it looked at, and the caller fails when it found no page.
 */
import { join } from 'node:path'
import { goHome } from './preflight.mjs'

const lookFor = (root) => `(() => {
  const root = document.querySelector(${JSON.stringify(root)})
  if (!root) return null
  const onTop = (el) => {
    if (!el) return false
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return false
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2))
    const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))
    const t = document.elementFromPoint(x, y)
    return t !== null && (el.contains(t) || t.contains(el))
  }
  const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom) } : null }
  const body = root.querySelector('.ppage__body')
  const foot = root.querySelector('.dpage__foot')
  const small = [...root.querySelectorAll('button, a')].filter((b) => { const r = b.getBoundingClientRect(); return r.height > 0 && r.height < 43.5 && !b.closest('svg') }).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 30) + ' ' + Math.round(b.getBoundingClientRect().height))
  const rows = [...root.querySelectorAll('.tipage__row')]
  const tabs = [...root.querySelectorAll('[role="tab"]')]
  return {
    title: root.querySelector('.ppage__title')?.textContent ?? null,
    sub: root.querySelector('.ppage__sub')?.textContent ?? null,
    tabs: tabs.map((t) => t.textContent),
    on: tabs.filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent),
    eyebrow: root.querySelector('.tipage__eyebrow')?.textContent ?? null,
    value: root.querySelector('.tipage__value')?.textContent ?? root.querySelector('.sglass__size[data-shared="surf"]')?.textContent ?? null,
    glass: root.classList.contains('sglass'),
    cards: [...root.querySelectorAll('[data-sg-card]')].map((c) => c.getAttribute('data-sg-card')),
    line: root.querySelector('.tipage__sub')?.textContent ?? null,
    bars: root.querySelectorAll('[data-surf-bars] .sbars__bar').length,
    strip: !!root.querySelector('.tcurve--strip .tcurve__line'),
    chartCurve: !!root.querySelector('.tcurve--chart .tcurve__line'),
    labels: rows.map((r) => r.querySelector('.tipage__label')?.textContent ?? r.querySelector('.tipage__morelabel')?.textContent),
    more: !!root.querySelector('.tipage__more'),
    how: foot?.querySelector('.dpage__link')?.textContent ?? null,
    safety: foot?.querySelector('.dpage__safety')?.textContent ?? null,
    top: { back: onTop(root.querySelector('.ppage__back')), title: onTop(root.querySelector('.ppage__title')), foot: onTop(foot?.querySelector('.dpage__link')) },
    boxes: { body: box(body), foot: box(foot) },
    small,
    vh: innerHeight,
    docScrolls: document.documentElement.scrollWidth > innerWidth + 1,
  }
})()`

export async function surfAndFish({ page, ev, wait, look, fail, OUT, count }) {
  const tap = (sel, ms = 4000) => page.locator(sel).first().tap({ timeout: ms }).then(() => true, () => false)
  /* Batch SIMPLE-2, Section 2: back to the home (the page's Back, then the map's "Back to the home" if the page was the map's), where the tiles are. */
  const toHome = async () => {
    await tap('.tipage .ppage__back', 1500)
    await wait(800)
    await goHome(ev, wait)
    await wait(2500)
  }
  const waitFor = async (root, ready, tries = 40) => {
    let l = null
    for (let i = 0; i < tries; i += 1) {
      await wait(500)
      l = await ev(lookFor(root))
      if (l !== null && ready(l)) break
    }
    return l
  }
  const base = (key, name, l) => {
    if (l.title !== name) fail(`${key} ${name}: the title reads ${JSON.stringify(l.title)}`)
    if (!/ · now$/.test(l.sub ?? '')) fail(`${key} ${name}: the line under the title reads ${JSON.stringify(l.sub)}, not "<spot> · now"`)
    if (l.how !== 'How we got this ›') fail(`${key} ${name}: the foot's left reads ${JSON.stringify(l.how)}`)
    if (l.safety !== 'Forecasts can be wrong · look first') fail(`${key} ${name}: the foot's right reads ${JSON.stringify(l.safety)}`)
    for (const [k, v] of Object.entries(l.top)) if (!v) fail(`${key} ${name}: the ${k} is covered`)
    for (const s of l.small) fail(`${key} ${name}: a button or link under 44 px: ${s}`)
    if (l.docScrolls) fail(`${key} ${name}: the page scrolls sideways`)
    const b = l.boxes
    if (b.foot !== null && b.foot.bottom > l.vh - look.bottom + 1) fail(`${key} ${name}: the foot ends at ${b.foot.bottom}, under the home bar (${l.vh - look.bottom})`)
    if (b.body !== null && b.foot !== null && b.body.bottom > b.foot.top + 1) fail(`${key} ${name}: the body (to ${b.body.bottom}) runs under the foot (from ${b.foot.top})`)
  }
  const reach = async (key, name, cls) => {
    const r = await ev(`(() => { const m = document.querySelector('.${cls} .tipage__more') ?? [...document.querySelectorAll('.${cls} .tipage__row')].at(-1); if (!m) return null; m.scrollIntoView({ block: 'nearest' }); const r = m.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { on: t !== null && m.contains(t), bottom: Math.round(r.bottom), foot: Math.round(document.querySelector('.${cls} .dpage__foot').getBoundingClientRect().top) } })()`)
    if (r === null || !r.on) fail(`${key} ${name}: the last row cannot be brought onto the glass`)
    else if (r.bottom > r.foot + 1) fail(`${key} ${name}: the last row ends at ${r.bottom}, under the foot (${r.foot})`)
  }
  const shot = (name) => page.screenshot({ path: join(OUT, `${name}-${look.key}.png`) })
  const key = look.key

  /* ------------------------------------------------------------ Surf */
  await toHome()
  await tap('.home [data-tile="surf"]')
  const s = await waitFor('.tipage--surf', (l) => l.value !== null && l.value !== '—' && l.bars > 0)
  if (s === null) fail(`${key}: the Surf page (.tipage--surf) is not on screen from the home's Surf tile, so it was not looked at`)
  else if (s.glass) {
    count()
    await glassSurf({ s, key, base, tap, ev, wait, fail, shot, page })
  } else {
    count()
    console.log(`  surf: ${JSON.stringify({ title: s.title, sub: s.sub, tabs: s.tabs, on: s.on, eyebrow: s.eyebrow, value: s.value, line: s.line, bars: s.bars, strip: s.strip, rows: s.labels })}`)
    await shot('surf-now')
    base(key, 'Surf', s)
    if (JSON.stringify(s.tabs) !== JSON.stringify(['Now', 'Week', 'Cams', 'Buoys'])) fail(`${key}: the Surf tabs read ${JSON.stringify(s.tabs)}`)
    if (JSON.stringify(s.on) !== JSON.stringify(['Now'])) fail(`${key}: the Surf page opened on ${JSON.stringify(s.on)}, not Now`)
    if (!/^NOW · [A-Z]/.test(s.eyebrow ?? '')) fail(`${key}: the Surf eyebrow reads ${JSON.stringify(s.eyebrow)}, not "NOW · <word>"`)
    if (!/\d.*ft$/.test(s.value ?? '')) fail(`${key}: the Surf value reads ${JSON.stringify(s.value)}, not a range in feet`)
    if ((s.line ?? '') === '') fail(`${key}: the Surf page has no line under the value`)
    if (s.bars !== 24) fail(`${key}: ${s.bars} hourly bars, not 24`)
    if (!s.strip) fail(`${key}: no thin tide curve under the bars`)
    /* SIMPLE-7b: the third row is the part that drives the call, named as what it is: "Swell", or "Wind sea" when a wind sea drives it. */
    const rowsOk = ['Swell', 'Wind sea'].some((third) => JSON.stringify(s.labels) === JSON.stringify(['Best', 'Tide', third, 'Water', 'More details']))
    if (!rowsOk) fail(`${key}: the Surf rows read ${JSON.stringify(s.labels)}`)
    await reach(key, 'Surf', 'tipage--surf')
    if (key !== '390x844') {
      /* SIMPLE-5 addendum 5, F4: the Cams rows at the other sizes too (no preview box, each row a 44 px link, nothing sideways), photographed. */
      await tap('.tipage--surf button[role="tab"]:has-text("Cams")')
      let n = null
      for (let i = 0; i < 20; i += 1) {
        await wait(400)
        n = await ev(`(() => { const rows = [...document.querySelectorAll('.tipage--surf [data-surf-cams] a[data-cam-row]')]; return { rows: rows.length, short: rows.map((a) => Math.round(a.getBoundingClientRect().height)).filter((h) => h < 44), box: document.querySelectorAll('.tipage--surf [data-cam-big], .tipage--surf .scams__item').length, sideways: document.documentElement.scrollWidth > innerWidth + 1 } })()`)
        if (n.rows > 0) break
      }
      if (n.rows === 0) fail(`${key} Cams tab: no cam rows`)
      if (n.box !== 0) fail(`${key} Cams tab: a preview box or pick button is on the page`)
      for (const h of n.short) fail(`${key} Cams tab: a cam row ${h} px tall, under 44`)
      if (n.sideways) fail(`${key} Cams tab: the page scrolls sideways`)
      await shot('surf-cams')
      await tap('.tipage--surf button[role="tab"]:has-text("Now")')
      await wait(500)
    }
    /* Week, in every look (Addendum 5, F3: the axis and the words must fit at 390 x 664 and in standalone too). */
    {
      await tap('.tipage--surf button[role="tab"]:has-text("Week")')
      await wait(800)
      const w = await ev(`({ days: document.querySelectorAll('.tipage--surf .dsurf__day').length, rows: [...document.querySelectorAll('.tipage--surf .tipage__rows .tipage__row')].map((r) => [...r.querySelectorAll('*')].filter((e) => e.children.length === 0).map((e) => e.textContent.trim()).filter(Boolean).join(' ').replace(/\\s+/g, ' ')), on: document.querySelector('.tipage--surf [role="tab"][aria-selected="true"]')?.textContent, eyebrow: document.querySelector('.tipage--surf .tipage__eyebrow')?.textContent })`)
      if (w.days !== 7 || w.on !== 'Week') fail(`Week tab: ${JSON.stringify(w)}, not seven days on the Week tab`)
      /* Batch SIMPLE-4, Section 5.4: a row a day under the bars, its size and quality and its wind (src/core/surfWeekRows.ts). */
      if (w.rows.length !== 7 || !w.rows.every((r) => /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) /.test(r) && (/ · /.test(r) || /did not say/.test(r)))) fail(`Week tab rows: ${JSON.stringify(w.rows)}, not seven days with size, quality and wind`)
      /*
       * Addendum 5, F3: the bars in their quality's colour (the Surf pill's),
       * a light 0 / 2 / 4 ft axis on the week's own scale (3 ft or more), each
       * day its size and quality word, one day marked Best (src/core/surfWeekRows.ts).
       */
      const wb = await ev(`(() => { const w = document.querySelector('.tipage--surf .dsurf__week'); if (!w) return null; const tone = (q) => q === 'Good' ? 'firing' : q === 'Fair' ? 'fun' : 'small'; const bars = [...w.querySelectorAll('.dsurf__bar')]; const box = w.querySelector('.dsurf__day .dsurf__barbox')?.getBoundingClientRect(); return { top: Number(w.dataset.weekTop), ticks: [...w.querySelectorAll('.dsurf__ytick')].map((t) => { const r = t.getBoundingClientRect(); return { text: t.textContent.trim(), shown: r.width > 0 && r.height > 0 } }), bars: bars.length, wrong: bars.filter((b) => !b.classList.contains('dsurf__bar--' + tone(b.dataset.quality))).map((b) => b.dataset.quality), over: bars.filter((b) => box && b.getBoundingClientRect().top < box.top - 1).length, words: [...w.querySelectorAll('.dsurf__day')].map((d) => [d.querySelector('.dsurf__drange')?.textContent.trim(), d.querySelector('.dsurf__dq')?.textContent.trim()].join(' ')), best: [...w.querySelectorAll('.dsurf__day[data-best="true"] .dsurf__best')].map((b) => b.textContent), cut: [...w.querySelectorAll('.dsurf__ytick, .dsurf__drange, .dsurf__dq, .dsurf__best, .dsurf__dname')].filter((e) => { const r = e.getBoundingClientRect(); const pr = w.getBoundingClientRect(); return r.right > pr.right + 1 || r.left < pr.left - 1 }).map((e) => e.textContent.trim()) } })()`)
      console.log(`  week bars: ${JSON.stringify(wb)}`)
      if (wb === null) fail('Week tab: no week bars')
      else {
        if (!(wb.top >= 3)) fail(`Week bars: the scale's top is ${wb.top} ft, not the week's max of 3 ft or more`)
        if (wb.ticks.length < 2 || wb.ticks.length > 3 || wb.ticks[0].text !== '0' || !/ ft$/.test(wb.ticks[wb.ticks.length - 1].text) || !wb.ticks.every((t) => t.shown)) fail(`Week bars: the axis reads ${JSON.stringify(wb.ticks)}, not 0 … N ft, two or three ticks on screen`)
        if (wb.bars > 0 && wb.wrong.length > 0) fail(`Week bars: bars not in their quality's colour: ${JSON.stringify(wb.wrong)}`)
        if (wb.over > 0) fail(`Week bars: ${wb.over} bars over the top of the scale`)
        if (!wb.words.every((x) => /^(— ?|\S+ (Poor|Poor-Fair|Fair|Good))$/.test(x))) fail(`Week bars: a day without its size and quality word: ${JSON.stringify(wb.words)}`)
        if (wb.bars > 0 && JSON.stringify(wb.best) !== JSON.stringify(['Best'])) fail(`Week bars: ${wb.best.length} days marked Best, not one`)
        for (const x of wb.cut) fail(`Week bars: "${x}" runs out of the chart`)
      }
      await shot('surf-week')
    }
    if (key === '390x844') {
      /* Cams */
      await tap('.tipage--surf button[role="tab"]:has-text("Cams")')
      /*
       * SIMPLE-5 addendum 5, F4: the list is the page. Each row is the link out (one tap), there is no preview box,
       * no frame and no image; the tap that opens a cam is the one that remembers it (★ at the top after).
       */
      let c = null
      for (let i = 0; i < 20; i += 1) {
        await wait(400)
        c = await ev(`({ rows: [...document.querySelectorAll('.tipage--surf [data-surf-cams] a[data-cam-row]')].map((a) => ({ id: a.getAttribute('data-cam-row'), href: a.href, target: a.target, h: Math.round(a.getBoundingClientRect().height), facing: !!a.querySelector('[data-cam-facing]'), sky: !!a.querySelector('[data-cam-horizon]') })), box: document.querySelectorAll('.tipage--surf [data-cam-big], .tipage--surf .scams__big, .tipage--surf .scams__item').length, eyebrow: document.querySelector('.tipage--surf .tipage__eyebrow')?.textContent, media: [...document.querySelectorAll('.tipage--surf iframe, .tipage--surf img, .tipage--surf video')].map((n) => n.src) })`)
        if (c.rows.length > 0) break
      }
      console.log(`  cams: ${JSON.stringify({ rows: c.rows.map((r) => r.id), box: c.box, eyebrow: c.eyebrow, facing: c.rows.filter((r) => r.facing).length, sky: c.rows.filter((r) => r.sky).length })}`)
      if (c.rows.length < 2) fail(`Cams tab: ${c.rows.length} cam rows near the spot; two are needed to check the tap`)
      else {
        if (c.box !== 0) fail(`Cams tab: ${c.box} preview box or pick button on the page; the list is the page (SURF_CAM_PREVIEW off)`)
        if (c.media.length !== 0) fail(`Cams tab: a frame, image or video is on the page: ${JSON.stringify(c.media)}`)
        if (!/NEAR YOU · \d+ CAMS?/.test(c.eyebrow ?? '')) fail(`Cams tab: the eyebrow reads ${JSON.stringify(c.eyebrow)}`)
        for (const r of c.rows) {
          if (!r.href.startsWith('https://') || r.target !== '_blank') fail(`Cams tab: row ${r.id} is not an https link in a new tab: ${r.href} ${r.target}`)
          if (r.h < 44) fail(`Cams tab: row ${r.id} is ${r.h} px tall, under 44`)
          if (r.sky && !r.facing) fail(`Cams tab: row ${r.id} draws a horizon with no facing said`)
        }
        /* One tap on the second row: the link it opens is that row's (the new tab is stopped here, the click still reaches the app), and that cam is kept and starred first. */
        await ev(`(() => { window.__camOpened = []; document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[data-cam-row]'); if (a) { e.preventDefault(); window.__camOpened.push({ id: a.getAttribute('data-cam-row'), href: a.href }) } }, true); return true })()`)
        const want = c.rows[1]
        await page.locator('.tipage--surf a[data-cam-row]').nth(1).tap()
        await wait(600)
        const after = await ev(`({ opened: window.__camOpened, kept: localStorage.getItem('scoutngo.surfCam.v1'), first: document.querySelector('.tipage--surf a[data-cam-row]')?.getAttribute('data-cam-row') ?? null, star: !!document.querySelector('.tipage--surf a[data-cam-row] .scams__star'), box: document.querySelectorAll('.tipage--surf [data-cam-big]').length })`)
        console.log(`  cams tap: ${JSON.stringify({ want: want.id, ...after })}`)
        if (after.opened.length !== 1 || after.opened[0].id !== want.id || after.opened[0].href !== want.href) fail(`Cams tab: one tap on ${want.id} did not open its link once: ${JSON.stringify(after.opened)}`)
        if (after.kept !== want.id) fail(`Cams tab: the tapped cam ${want.id} was not kept on the phone (kept ${after.kept})`)
        if (after.first !== want.id || !after.star) fail(`Cams tab: the tapped cam is not first with a ★: ${JSON.stringify(after)}`)
        if (after.box !== 0) fail('Cams tab: a preview box appeared after the tap')
      }
      await shot('surf-cams')
      /* Buoys */
      await tap('.tipage--surf button[role="tab"]:has-text("Buoys")')
      await wait(2500)
      const bu = await ev(`({ body: !!document.querySelector('.tipage--surf [data-surf-buoys] .dbuoy__head'), eyebrow: document.querySelector('.tipage--surf .tipage__eyebrow')?.textContent })`)
      if (!bu.body || !/^BUOYS/.test(bu.eyebrow ?? '')) fail(`Buoys tab: ${JSON.stringify(bu)}`)
      /*
       * SIMPLE-5 F2 (6 Dec: "No buoy reading" over "Asking the nearest buoys…"). This audit answers /api/buoy
       * with a 503 (audit-tapin.mjs), so the panel must say exactly one thing within 8 s: "Buoys didn't answer"
       * and a Retry, the heading the same words, never "Asking" or "No buoy reading" beside it.
       * The readings themselves: tests/buoyBoard.test.ts and src/components/buoysPageV2.test.tsx.
       */
      const buoyState = () => ev(`({ states: [...document.querySelectorAll('.tipage--surf [data-buoy-state]')].map((e) => e.getAttribute('data-buoy-state')), page: document.querySelector('.tipage--surf')?.innerText ?? '', retry: !!document.querySelector('.tipage--surf [data-buoy-retry]') })`)
      let bs = await buoyState()
      for (let i = 0; i < 16 && bs.states[0] === 'loading'; i += 1) {
        await wait(500)
        bs = await buoyState()
      }
      if (bs.states.length !== 1) fail(`Buoys tab: ${bs.states.length} buoy states on screen (${bs.states.join(', ')})`)
      else if (bs.states[0] !== 'timeout' || !bs.retry) fail(`Buoys tab: /api/buoy answers 503 here, yet the panel is "${bs.states[0]}"${bs.retry ? '' : ' with no Retry'}: ${bs.page.slice(0, 200)}`)
      const sayings = ['Asking the nearest buoy', 'No buoy reading'].filter((w) => bs.page.includes(w))
      if (sayings.length > 0) fail(`Buoys tab: "Buoys didn’t answer" and also "${sayings.join('", "')}"`)
      if ((bs.page.match(/Buoys didn’t answer/g) ?? []).length !== 2) fail(`Buoys tab: the heading and the body do not both say "Buoys didn’t answer": ${bs.page.slice(0, 200)}`)
      await shot('surf-buoys')
      /* Swiping is the tab change too: back to Now, then More details. */
      await tap('.tipage--surf button[role="tab"]:has-text("Now")')
      await wait(500)
      await tap('.tipage--surf .tipage__more')
      await wait(1500)
      const old = await ev(`({ detail: !!document.querySelector('.dpage--surf .dsurf__head'), tipage: !!document.querySelector('.tipage--surf') })`)
      if (!old.detail || old.tipage) fail(`More details did not open the existing Surf page: ${JSON.stringify(old)}`)
      await shot('surf-more')
      await tap('.dpage--surf .dpage__back')
      await wait(800)
      if (!(await ev(`!!document.querySelector('.tipage--surf')`))) fail('Back from the old Surf page did not return to the Surf page')
    }
  }

  /* ------------------------------------------------------------ Fish */
  await toHome()
  if (!(await tap('.home [data-tile="fish"]', 2500))) {
    console.log(`  fish: the home has no Fish tile yet (the Home section routes it): not looked at`)
    return
  }
  /*
   * Wait for the tide curve, not only a value: until the station's tide arrives the page honestly leads with the moon
   * (eyebrow MOON), and a busy gate read it in that moment once (390x844, 20 Nov) and called the curve missing. If the
   * curve never comes, waitFor hands back its last read and the check below still fails (docs/failure-modes.md, C).
   */
  const f = await waitFor('.tipage--fish', (l) => l.value !== null && l.value !== '—' && l.chartCurve === true, 30)
  if (f === null) {
    console.log(`  fish: the Fish tile did not open the Fish page (.tipage--fish) yet: not looked at`)
    return
  }
  count()
  console.log(`  fish: ${JSON.stringify({ title: f.title, sub: f.sub, tabs: f.tabs, eyebrow: f.eyebrow, value: f.value, line: f.line, curve: f.chartCurve, rows: f.labels })}`)
  await shot('fish-today')
  base(key, 'Fish', f)
  if (JSON.stringify(f.tabs) !== JSON.stringify(['Today', 'Week'])) fail(`${key}: the Fish tabs read ${JSON.stringify(f.tabs)}`)
  if (JSON.stringify(f.on) !== JSON.stringify(['Today'])) fail(`${key}: the Fish page opened on ${JSON.stringify(f.on)}`)
  if (!f.chartCurve) fail(`${key}: the Fish page has no tide curve`)
  if (!/^(NEXT TIDE TURN|MOON)$/.test(f.eyebrow ?? '')) fail(`${key}: the Fish eyebrow reads ${JSON.stringify(f.eyebrow)}`)
  if (JSON.stringify(f.labels.slice(0, 4)) !== JSON.stringify(['Moon', 'Pressure', 'Water', 'Wind'])) fail(`${key}: the Fish rows read ${JSON.stringify(f.labels)}`)
  if (key === '390x844') {
    await tap('.tipage--fish button[role="tab"]:has-text("Week")')
    await wait(800)
    const w = await ev(`({ days: document.querySelectorAll('.tipage--fish [data-fish-week] li').length })`)
    if (w.days !== 7) fail(`Fish Week tab: ${w.days} days, not seven`)
    await shot('fish-week')
  }
}

/*
 * THE SURF PAGE AS SKY GLASS (SIMPLE-7, S2.3; mockup surf_A.png;
 * src/components/SurfGlass.tsx; src/config/flags.ts SURF_TAPIN_PAGE off).
 * At each size: the page, title and "<spot> · now", tabs Surf · Week · Cams
 * · Buoys with Surf on, the size in feet, the cards in the mockup's order,
 * the 24 bars each in a quality colour step (1-5) or none, the tide chart,
 * the legend's five words, the week's seven days with one pick, the foot,
 * nothing covered, every button 44 px. At 390 x 844 also: Cams rows each one
 * link to the owner's site, no horizon drawing, the tapped cam kept and
 * starred first; Buoys opens the board; no "More details ›" (POLISH-3 3), the
 * Today range chart drawn on the page.
 */
async function glassSurf({ s, key, base, tap, ev, wait, fail, shot, page }) {
  console.log(`  surf (glass): ${JSON.stringify({ title: s.title, sub: s.sub, tabs: s.tabs, on: s.on, value: s.value, bars: s.bars, chart: s.chartCurve, cards: s.cards })}`)
  await shot('surf-glass')
  base(key, 'Surf', s)
  if (JSON.stringify(s.tabs) !== JSON.stringify(['Surf', 'Week', 'Cams', 'Buoys'])) fail(`${key}: the Surf tabs read ${JSON.stringify(s.tabs)}`)
  if (JSON.stringify(s.on) !== JSON.stringify(['Surf'])) fail(`${key}: the Surf page opened on ${JSON.stringify(s.on)}, not Surf`)
  if (!/\d.*ft$/.test(s.value ?? '')) fail(`${key}: the Surf size reads ${JSON.stringify(s.value)}, not a range in feet`)
  /* POLISH-3 3: the Today range chart, moved from the hidden detail page, after the summary. */
  if (JSON.stringify(s.cards) !== JSON.stringify(['summary', 'range', 'week', 'wind', 'swell', 'buoy', 'water', 'cams', 'report'])) fail(`${key}: the Surf cards read ${JSON.stringify(s.cards)}, not the mockup's order`)
  if (s.bars !== 24) fail(`${key}: ${s.bars} hourly bars, not 24`)
  const g = await ev(`(() => { const r = document.querySelector('.tipage--surf.sglass'); const bars = [...r.querySelectorAll('[data-surf-bars] .sglass__hbar')]; return { steps: bars.map((b) => b.getAttribute('data-sq')), fills: [...new Set(bars.filter((b) => b.hasAttribute('data-sq')).map((b) => b.getAttribute('data-sq') + '=' + getComputedStyle(b).fill))], legend: [...r.querySelectorAll('.sglass__key')].map((k) => k.textContent.trim() + '=' + getComputedStyle(k, '::before').backgroundColor), week: r.querySelectorAll('.sglass__wday').length, picks: r.querySelectorAll('[data-pick]').length, sum: r.querySelector('[data-summary]')?.textContent ?? '', wsteps: [...r.querySelectorAll('.sglass__wbar')].map((b) => b.getAttribute('data-sq')), wquality: [...r.querySelectorAll('.sglass__wbar')].map((b) => b.getAttribute('data-quality')), yticks: [...r.querySelectorAll('.sglass__week [data-ytick]')].map((t) => t.textContent), wtop: r.querySelector('.sglass__week')?.getAttribute('data-week-top') ?? null, wlabels: (() => { const ls = [...r.querySelectorAll('.sglass__week text[data-size], .sglass__week .sglass__wname')].map((t) => [t.textContent, t.getBoundingClientRect()]); const hit = []; for (let i = 0; i < ls.length; i += 1) for (let j = i + 1; j < ls.length; j += 1) { const a = ls[i][1]; const b = ls[j][1]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) hit.push(ls[i][0] + ' on ' + ls[j][0]) } return { n: ls.length, hit } })(), tide: !!r.querySelector('.tcurve--chart .tcurve__line') || /tide station|NOAA/.test(r.querySelector('[data-sg-card="summary"]')?.textContent ?? ''), horizon: r.querySelectorAll('[data-cam-horizon]').length, arrow: r.querySelector('[data-sg-card="wind"] svg')?.getAttribute('data-wind-to') ?? null } })()`)
  console.log(`  surf (glass) colours: ${JSON.stringify(g)}`)
  for (const st of [...g.steps, ...g.wsteps]) if (st !== null && !/^[1-5]$/.test(st)) fail(`${key}: a surf bar's quality step is ${st}, not 1-5`)
  /* The same step paints the same colour on every bar and on the legend's key (src/styles/surf-quality.css, the one source). */
  const legend = Object.fromEntries(g.legend.map((x, i) => [String(i + 1), x.split('=')[1]]))
  if (g.legend.length !== 5 || g.legend.map((x) => x.split('=')[0]).join('|') !== 'Very poor|Poor|Poor–fair|Fair|Good') fail(`${key}: the legend reads ${JSON.stringify(g.legend)}`)
  const rgb = (c) => (c.match(/\d+/g) ?? []).slice(0, 3).join(',')
  for (const f of g.fills) {
    const [st, fill] = f.split('=')
    if (rgb(fill) !== rgb(legend[st] ?? '')) fail(`${key}: step ${st} paints ${fill} on the bars and ${legend[st]} on the legend`)
  }
  /*
   * SIMPLE-8d-2c 1: the week strip replaces the 7-day range chart (src/config/flags.ts SURF_WEEK_RANGE_CHART, off).
   * With the chart gone, the strip in the week card: seven days, each size in a quality step 1-5, one best day at most,
   * and no day name or size on another.
   */
  if (g.wtop === null) {
    const st = await ev(`(() => { const c = document.querySelector('.tipage--surf.sglass [data-sg-card="week"]'); const days = [...c.querySelectorAll('[data-week-strip] .hweek__day')]; const ls = [...c.querySelectorAll('[data-week-strip] .hweek__name, [data-week-strip] .hweek__size')].map((t) => [t.textContent, t.getBoundingClientRect()]); const hit = []; for (let i = 0; i < ls.length; i += 1) for (let j = i + 1; j < ls.length; j += 1) { const a = ls[i][1]; const b = ls[j][1]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) hit.push(ls[i][0] + ' on ' + ls[j][0]) } return { days: days.length, steps: days.map((d) => d.querySelector('.hweek__size')?.getAttribute('data-sq') ?? null), best: days.filter((d) => d.hasAttribute('data-best')).length, labels: ls.length, hit, chart: !!c.querySelector('.sglass__week'), dayView: !!c.querySelector('[data-day-view]') } })()`)
    console.log(`  surf (glass) week strip: ${JSON.stringify(st)}`)
    if (st.chart) fail(`${key}: the old range chart is still in the week card`)
    if (!st.dayView) fail(`${key}: no day view in the week card`)
    if (st.days !== 7) fail(`${key}: ${st.days} days on the week strip, not 7`)
    for (const x of st.steps) if (x !== null && !/^[1-5]$/.test(x)) fail(`${key}: a strip day's quality step is ${x}, not 1-5`)
    if (st.best > 1) fail(`${key}: ${st.best} best days on the strip, not one at most`)
    if (st.labels < 14) fail(`${key}: ${st.labels} day names and sizes on the strip, not 14`)
    for (const h of st.hit) fail(`${key}: the strip's labels meet: ${h}`)
  } else {
    if (g.week !== 7) fail(`${key}: ${g.week} days in the week, not 7`)
    /* SIMPLE-7b, item 2: one pick when the days differ in quality, none when every day is the same quality. */
    const sameWeek = new Set(g.wquality).size <= 1
    /*
     * SIMPLE-8b, 1.4: and a pick only for a day a colour step or a foot better than the one it is read against
     * (src/core/surfWeekRows.ts bestWeekDay), so a week that differs may have none. The outline and the summary's
     * pick sentence are one rule: both or neither.
     */
    const named = /is the pick:|Maybe [A-Z][a-z]+:/.test(g.sum)
    if (g.wsteps.length > 0 && (sameWeek ? g.picks !== 0 : g.picks > 1)) fail(`${key}: ${g.picks} days outlined as the pick, not ${sameWeek ? 'none (every day one quality)' : 'one at most'}`)
    if (g.wsteps.length > 0 && (g.picks === 1) !== named) fail(`${key}: ${g.picks} days outlined as the pick, the summary ${named ? 'names one' : 'names none'}: ${g.sum}`)
    /* SIMPLE-7b, item 2: a real y axis, every foot to the week's top under 4 ft, and no size label or day name on another. */
    const top = Number(g.wtop)
    if (!Number.isFinite(top) || top < 3) fail(`${key}: the week's scale top is ${g.wtop}`)
    else if (top <= 4 && JSON.stringify(g.yticks) !== JSON.stringify(Array.from({ length: top + 1 }, (_, i) => (i === top ? `${i} ft` : `${i}`)))) fail(`${key}: the week's y axis reads ${JSON.stringify(g.yticks)}, not every foot to ${top} ft`)
    if (g.wlabels.n < 14) fail(`${key}: ${g.wlabels.n} day names and size labels under the week, not 14`)
    for (const h of g.wlabels.hit) fail(`${key}: the week's labels meet: ${h}`)
  }
  if (!g.tide) fail(`${key}: no tide chart (or its reason) under the bars`)
  if (g.horizon !== 0) fail(`${key}: ${g.horizon} cam horizon drawings on the page`)
  if (key !== '390x844') return
  /* Week and Cams scroll to their cards. */
  await tap('.tipage--surf button[role="tab"]:has-text("Week")')
  await wait(900)
  const wk = await ev(`(() => { const c = document.querySelector('[data-sg-card="week"]').getBoundingClientRect(); return { top: Math.round(c.top), vh: innerHeight, on: document.querySelector('.tipage--surf [role="tab"][aria-selected="true"]')?.textContent } })()`)
  if (wk.on !== 'Week' || wk.top < 0 || wk.top > wk.vh / 2) fail(`Week tab: the week card is not brought up: ${JSON.stringify(wk)}`)
  await shot('surf-glass-week')
  await tap('.tipage--surf button[role="tab"]:has-text("Cams")')
  let c = null
  for (let i = 0; i < 20; i += 1) {
    await wait(400)
    c = await ev(`({ rows: [...document.querySelectorAll('.tipage--surf [data-surf-cams] a[data-cam-row]')].map((a) => ({ id: a.getAttribute('data-cam-row'), href: a.href, target: a.target, h: Math.round(a.getBoundingClientRect().height), inner: a.querySelectorAll('a, button').length })), sky: document.querySelectorAll('.tipage--surf [data-cam-horizon]').length, media: [...document.querySelectorAll('.tipage--surf iframe, .tipage--surf img, .tipage--surf video')].map((n) => n.src) })`)
    if (c.rows.length > 0) break
  }
  console.log(`  cams: ${JSON.stringify({ rows: c.rows.map((r) => r.id), sky: c.sky })}`)
  if (c.sky !== 0) fail(`Cams: ${c.sky} horizon drawings on the cam rows`)
  if (c.media.length !== 0) fail(`Cams: a frame, image or video is on the page: ${JSON.stringify(c.media)}`)
  if (c.rows.length < 2) fail(`Cams: ${c.rows.length} cam rows near the spot; two are needed to check the tap`)
  else {
    for (const r of c.rows) {
      if (!r.href.startsWith('https://') || r.target !== '_blank') fail(`Cams: row ${r.id} is not an https link in a new tab: ${r.href} ${r.target}`)
      if (r.h < 44) fail(`Cams: row ${r.id} is ${r.h} px tall, under 44`)
      if (r.inner !== 0) fail(`Cams: row ${r.id} holds another link or button: not one tap`)
    }
    await ev(`(() => { window.__camOpened = []; document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[data-cam-row]'); if (a) { e.preventDefault(); window.__camOpened.push({ id: a.getAttribute('data-cam-row'), href: a.href }) } }, true); return true })()`)
    const want = c.rows[1]
    await page.locator('.tipage--surf a[data-cam-row]').nth(1).tap()
    await wait(600)
    const after = await ev(`({ opened: window.__camOpened, kept: localStorage.getItem('scoutngo.surfCam.v1'), first: document.querySelector('.tipage--surf a[data-cam-row]')?.getAttribute('data-cam-row') ?? null, star: !!document.querySelector('.tipage--surf a[data-cam-row] .scams__star') })`)
    console.log(`  cams tap: ${JSON.stringify({ want: want.id, ...after })}`)
    if (after.opened.length !== 1 || after.opened[0].id !== want.id || after.opened[0].href !== want.href) fail(`Cams: one tap on ${want.id} did not open its link once: ${JSON.stringify(after.opened)}`)
    if (after.kept !== want.id) fail(`Cams: the tapped cam ${want.id} was not kept on the phone (kept ${after.kept})`)
    if (after.first !== want.id || !after.star) fail(`Cams: the tapped cam is not first with a ★: ${JSON.stringify(after)}`)
  }
  await shot('surf-glass-cams')
  /* Buoys: the board, which says one thing (this audit answers /api/buoy with a 503). */
  await tap('.tipage--surf button[role="tab"]:has-text("Buoys")')
  let bs = null
  for (let i = 0; i < 20; i += 1) {
    await wait(500)
    bs = await ev(`({ body: !!document.querySelector('.tipage--surf [data-surf-buoys] .dbuoy__head'), states: [...document.querySelectorAll('.tipage--surf [data-buoy-state]')].map((e) => e.getAttribute('data-buoy-state')), retry: !!document.querySelector('.tipage--surf [data-buoy-retry]'), page: document.querySelector('.tipage--surf [data-surf-buoys]')?.innerText ?? '' })`)
    if (bs.states.length === 1 && bs.states[0] !== 'loading') break
  }
  if (!bs.body) fail(`Buoys: no board: ${JSON.stringify(bs)}`)
  else if (bs.states.length !== 1 || bs.states[0] !== 'timeout' || !bs.retry) fail(`Buoys: /api/buoy answers 503 here, yet the panel is ${JSON.stringify(bs.states)}${bs.retry ? '' : ' with no Retry'}`)
  if (['Asking the nearest buoy', 'No buoy reading'].some((w) => bs.page.includes(w))) fail(`Buoys: "Buoys didn’t answer" and also asking or no reading: ${bs.page.slice(0, 200)}`)
  await shot('surf-glass-buoys')
  await tap('.tipage--surf .ppage__back', 1500)
  await wait(600)
  if (!(await ev(`!!document.querySelector('.tipage--surf [data-sg-card="summary"]')`))) fail('Buoys: Back did not return to the Surf page')
  /* SIMPLE-8, 3.2 and 4.6: the whole Buoy tile, with its chevron, opens Surf › Buoys with the Buoys tab lit; Back returns. */
  const tile = await ev(`(() => { const t = document.querySelector('.tipage--surf [data-sg-card="buoy"]'); if (!t) return null; t.scrollIntoView({ block: 'center' }); const r = t.getBoundingClientRect(); return { role: t.getAttribute('role'), chev: !!t.querySelector('.sglass__chev'), icon: !!t.querySelector('[data-line-icon="buoy"]'), h: Math.round(r.height) } })()`)
  if (tile === null || tile.role !== 'button' || !tile.chev || !tile.icon) fail(`Buoy tile: not one tap with a chevron and its icon: ${JSON.stringify(tile)}`)
  else {
    await wait(300)
    await tap('.tipage--surf [data-sg-card="buoy"]')
    await wait(900)
    const opened = await ev(`({ buoys: !!document.querySelector('.tipage--surf [data-surf-buoys]'), on: document.querySelector('.tipage--surf [role="tab"][aria-selected="true"]')?.textContent ?? null })`)
    console.log(`  buoy tile tap: ${JSON.stringify(opened)}`)
    if (!opened.buoys || opened.on !== 'Buoys') fail(`Buoy tile: the tap did not open Surf › Buoys: ${JSON.stringify(opened)}`)
    await tap('.tipage--surf .ppage__back', 1500)
    await wait(600)
    if (!(await ev(`!!document.querySelector('.tipage--surf [data-sg-card="summary"]')`))) fail('Buoy tile: Back did not return to the Surf page')
  }
  /*
   * POLISH-3 3: the blue detail page is hidden (src/config/flags.ts SURF_DETAIL_PAGE off): no "More details ›" on
   * the Surf page, and its Today chart is on this page, drawn (the line, the band) with its axis words at 12 px or more.
   */
  const range = await ev(`(() => { const r = document.querySelector('.tipage--surf.sglass'); const c = r?.querySelector('[data-surf-range]'); return { more: !!r?.querySelector('.tipage__more, .sglass__more'), card: !!c, line: !!c?.querySelector('.dsurf__fline'), band: !!c?.querySelector('.dsurf__band'), small: [...(c?.querySelectorAll('.dsurf__axis') ?? [])].map((t) => parseFloat(getComputedStyle(t).fontSize) * Math.hypot(t.getScreenCTM()?.a ?? 1, t.getScreenCTM()?.b ?? 0)).filter((px) => px < 11.5).length, labels: c?.querySelectorAll('.dsurf__axis').length ?? 0 } })()`)
  console.log(`  surf (glass) range: ${JSON.stringify(range)}`)
  if (range.more) fail('Surf page: "More details ›" is drawn, but the detail page it opened is hidden')
  if (!range.card || !range.line || !range.band) fail(`Surf page: the Today range chart is not drawn: ${JSON.stringify(range)}`)
  else if (range.labels === 0) fail('Surf page: the Today range chart has no axis words to read')
  else if (range.small > 0) fail(`Surf page: ${range.small} of the Today chart's axis words draw under 12 px`)
}
