import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { PullIndicator } from './PullIndicator.tsx'
import { HOME_PULL_IN_TAB, HOME_PULL_WORDS } from '../config/flags.ts'
import { PULL_CLEAR_PX, PULL_HOLD_PX, PULL_IDLE, pullOffset, type PullState } from '../core/pullGesture.ts'

/*
 * Batch SIMPLE-6, H5 (6 Dec 4:17 PM): a "Release to refresh" pill floated on
 * top of the Weather tile's hour strip while pulling. The pull is now a small
 * spinner in the gap above the sliding page; no words while the finger is
 * down; "Updated 4:18 PM" once after; installed app only.
 */
const at = (p: Partial<PullState>): PullState => ({ ...PULL_IDLE, ...p })
const px = (html: string, prop: string) => Number(new RegExp(`${prop}:\\s*(-?[\\d.]+)px`).exec(html)?.[1] ?? NaN)

describe('the indicator', () => {
  it('nothing at rest or while the page settles back', () => {
    expect(renderToStaticMarkup(<PullIndicator pull={PULL_IDLE} timeZone="America/New_York" />)).toBe('')
    expect(renderToStaticMarkup(<PullIndicator pull={at({ phase: 'settling' })} timeZone="America/New_York" />)).toBe('')
  })
  it('while pulling: a spinner, no words, its box the gap less the clear space (6 px padding + the offset)', () => {
    for (const down of [40, 90, 140, 300]) {
      const offset = pullOffset(down)
      const html = renderToStaticMarkup(<PullIndicator pull={at({ phase: offset >= 70 ? 'ready' : 'pulling', offset })} timeZone="America/New_York" />)
      expect(html).toMatch(/homep__spinner/)
      expect(html).not.toMatch(/refresh/i)
      const h = px(html, 'height')
      expect(h).toBeCloseTo(Math.max(0, 6 + offset - 2 * PULL_CLEAR_PX), 5)
      /* the box starts PULL_CLEAR_PX under the status bar and ends PULL_CLEAR_PX above the content (at 6 + offset) */
      expect(html).toMatch(new RegExp(`top:calc\\(var\\(--safe-top, 0px\\) \\+ ${PULL_CLEAR_PX}px\\)`))
      expect(PULL_CLEAR_PX + h).toBeLessThanOrEqual(6 + offset - PULL_CLEAR_PX + 1e-9)
    }
  })
  it('refreshing: the spinner at the hold, no words', () => {
    const html = renderToStaticMarkup(<PullIndicator pull={at({ phase: 'refreshing', offset: PULL_HOLD_PX, since: 1 })} timeZone="America/New_York" />)
    expect(html).toMatch(/data-pull-phase="refreshing"/)
    expect(html).toMatch(/homep__spinner/)
    expect(html).not.toMatch(/<p[\s>]/)
  })
  it('landed: one quiet "Updated 4:18 PM", no spinner', () => {
    const html = renderToStaticMarkup(<PullIndicator pull={at({ phase: 'updated', offset: PULL_HOLD_PX, updatedAt: Date.parse('2026-12-06T21:18:00Z') })} timeZone="America/New_York" />)
    expect(html).toMatch(/Updated 4:18\s?PM/)
    expect(html).not.toMatch(/homep__spinner/)
  })
})

describe('the home wires it, and the old pill is behind its flag', () => {
  let home = ''
  let css = ''
  beforeAll(async () => {
    const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e: string) => string }
    home = fs.readFileSync('src/components/TileHome.tsx', 'utf8')
    css = fs.readFileSync('src/styles/home-tiles.css', 'utf8')
  })
  it('the words flag and the tab flag are off', () => {
    expect(HOME_PULL_WORDS).toBe(false)
    expect(HOME_PULL_IN_TAB).toBe(false)
  })
  it('the old pill renders only with HOME_PULL_WORDS', () => {
    expect(home).toMatch(/\{!HOME_PULL_WORDS \|\| pull\.state === null \? null : \(\s*<p className="homep__pull"/)
  })
  it('the pull is the installed app’s only', () => {
    expect(home).toMatch(/useState\(\(\) => HOME_PULL_IN_TAB \|\| isInstalled\(\)\)/)
    expect(home).toMatch(/usePullRefresh\(requestRefresh, engine, installed\)/)
  })
  it('H1.1 kept: in the Just-weather home a drag down is its scroll going up until it is at its top', async () => {
    const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e: string) => string }
    const hook = fs.readFileSync('src/lib/usePullRefresh.ts', 'utf8')
    /* SIMPLE-8c, decision 8: the tile home's body at the largest text scrolls too, and counts the same. */
    expect(hook).toMatch(/closest\('\.homep__body--weather, \.homep__body--scroll'\)/)
    expect(hook).toMatch(/scroller\.scrollTop > 0/)
  })
  it('the page slides by --pull-y; the sky, the thin top line and the indicator stay', () => {
    const rule = css.match(/\.homep\[data-pull\] > :not\(([^)]*)\) \{\s*transform: translateY\(var\(--pull-y, 0px\)\);/)
    expect(rule).not.toBeNull()
    for (const k of ['.homep__pullind', '.homep__progress', '.lsky']) expect(rule?.[1]).toContain(k)
  })
  it('reduced motion: no glide back, no spin, no fade', () => {
    const reduce = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)', css.indexOf('.homep__pullind')))
    const block = reduce.slice(0, 700)
    expect(block).toMatch(/\.homep\[data-pull='settle'\][^{]*\{\s*transition: none;/)
    expect(block).toMatch(/\.homep__spinner \{\s*animation: none;/)
    expect(block).toMatch(/\.homep__updated \{\s*animation: none;/)
  })
})
