/*
 * THE MAP BUTTON IS NEVER A BACK (SIMPLE-6, Section 0).
 *
 * The round map button carried the Back's class, `dpage__back ppage__map`.
 * The phone's system Back (src/lib/systemBack.ts) presses the LAST on-screen
 * control matching BACK_CONTROLS, and on every page with a map button that was
 * the map button: Back opened the map instead of closing the page (F5 on the
 * Android audit, 6 Dec), and audits that click the last `.dpage__back` did the
 * same (E3 and G2+G3 on the overflow audit). The map button has its own class.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DetailShell } from './DetailShell.tsx'
import { PageShell } from './PageShell.tsx'
import { BACK_CONTROLS } from '../lib/systemBack.ts'

/* The shells portal onto document.body; here they render in place (no DOM in these tests). */
vi.mock('react-dom', async (orig) => ({ ...(await orig<typeof import('react-dom')>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })

/** Every element's classes and aria-label, in document order, read off the static markup (no DOM in these tests). */
function elements(html: string): { classes: string[]; label: string | null }[] {
  return [...html.matchAll(/<[a-z]+\b([^>]*)>/g)].map((m) => ({
    classes: (/\bclass="([^"]*)"/.exec(m[1])?.[1] ?? '').split(/\s+/).filter(Boolean),
    label: /\baria-label="([^"]*)"/.exec(m[1])?.[1] ?? null,
  }))
}

const noop = () => {}
const BACK_CLASSES = BACK_CONTROLS.map((s) => {
  expect(s).toMatch(/^\.[a-z0-9_-]+$/i)
  return s.slice(1)
})
const isBack = (e: { classes: string[] }) => e.classes.some((c) => BACK_CLASSES.includes(c))

describe('the map button is never a Back', () => {
  it('a page (PageShell) with a map button: the system Back finds only the Back', () => {
    const els = elements(renderToStaticMarkup(<PageShell kind="wpage" title="Weather" sub="here" ground="day" onBack={noop} onMap={noop} how={null}><p>x</p></PageShell>))
    const map = els.filter((e) => e.label === 'Open the map')
    expect(map).toHaveLength(1)
    expect(isBack(map[0])).toBe(false)
    const found = els.filter(isBack)
    expect(found.length).toBeGreaterThan(0)
    expect(found.every((e) => e.label === 'Back')).toBe(true)
  })

  it('a detail page (DetailShell, Tide/Surf): the last .dpage__back is the Back, as the audits click it', () => {
    const els = elements(renderToStaticMarkup(<DetailShell id="tide" ground="day" onBack={noop} onSwitch={noop} onMap={noop} how={null}><p>x</p></DetailShell>))
    const all = els.filter((e) => e.classes.includes('dpage__back'))
    expect(all.length).toBeGreaterThan(0)
    expect(all.at(-1)?.label).toBe('Back')
    expect(els.filter((e) => e.label === 'Open the map').every((e) => !isBack(e))).toBe(true)
  })
})
