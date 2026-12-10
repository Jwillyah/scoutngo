import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FLY_MEMORY_TITLE, FLY_ON_IPHONE_KEY, flyStart } from '../core/threeDGuard.ts'
import { DEFAULT_UNITS } from '../lib/units.ts'
import type { BuildCheck } from '../lib/build.ts'

/*
 * SIMPLE-8 (9 Dec, Jwilly's decision): Settings › Labs › "Test flight on
 * iPhone", off by default. Since 1.6 (5580038) an iPhone was only given Test
 * flight through a hidden key the gate's browsers set; the switch reads and
 * writes that same key, and the guard follows it.
 */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const store = () => {
  let s: Record<string, string> = {}
  return { getItem: (k: string) => s[k] ?? null, setItem: (k: string, v: string) => void (s[k] = v), removeItem: (k: string) => void delete s[k], clear: () => void (s = {}) }
}

vi.mock('./Page.tsx', () => ({ Page: ({ children }: { children: unknown }) => children }))

const settings = async () => {
  const { SettingsPage } = await import('./SettingsPage.tsx')
  return renderToStaticMarkup(
    <SettingsPage
      units={DEFAULT_UNITS}
      onUnits={() => {}}
      showNumbers={false}
      onShowNumbers={() => {}}
      venue={{ lat: 34.21, lon: -77.8, name: 'Wrightsville Beach' }}
      place="coast"
      drone={null}
      showTerrain={false}
      onShowTerrain={() => {}}
      showLabels
      onShowLabels={() => {}}
      newBuild={{ status: 'unknown' } as BuildCheck}
      onHow={() => {}}
      onAbout={() => {}}
      onShowHome={() => {}}
      onKit={() => {}}
      onExport={() => {}}
      onClose={() => {}}
    />,
  )
}

/* The Labs group of the page, and the switch's aria-checked in it (null: no switch). */
const labsSwitch = (html: string): string | null => {
  const labs = html.slice(html.indexOf('>Labs<'), html.indexOf('>My data · on this phone only<'))
  return labs.match(/role="switch" aria-checked="(true|false)" aria-label="Test flight on iPhone"/)?.[1] ?? null
}

describe('Settings › Labs › Test flight on iPhone', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', store())
    vi.resetModules()
  })

  it('on an iPhone: in Labs, off by default; on once the key says on', async () => {
    vi.stubGlobal('navigator', { userAgent: IPHONE, maxTouchPoints: 5 })
    const off = await settings()
    expect(labsSwitch(off)).toBe('false')
    expect(off).toContain('may close the app on a phone with less memory')
    localStorage.setItem(FLY_ON_IPHONE_KEY, 'on')
    expect(labsSwitch(await settings())).toBe('true')
  })

  it('not shown off an iPhone, where it changes nothing', async () => {
    vi.stubGlobal('navigator', { userAgent: MAC, maxTouchPoints: 0 })
    const html = await settings()
    expect(html).toContain('>Labs<')
    expect(labsSwitch(html)).toBeNull()
  })

  it('the switch writes the key the guard reads, and Test flight follows it', async () => {
    vi.stubGlobal('navigator', { userAgent: IPHONE, maxTouchPoints: 5 })
    const { flyOptedIn, flyPlatformHere, writeFlyOptedIn } = await import('../lib/quality3d.ts')
    expect(flyPlatformHere()).toBe('iphone')
    /* Nothing chosen: not started, the memory card. */
    expect(flyOptedIn()).toBe(false)
    const before = flyStart(flyPlatformHere(), flyOptedIn())
    expect(before.go === false && before.title).toBe(FLY_MEMORY_TITLE)
    writeFlyOptedIn(true)
    expect(localStorage.getItem(FLY_ON_IPHONE_KEY)).toBe('on')
    expect(flyStart(flyPlatformHere(), flyOptedIn())).toEqual({ go: true, waitMs: 3000 })
    writeFlyOptedIn(false)
    expect(localStorage.getItem(FLY_ON_IPHONE_KEY)).toBe('off')
    expect(flyStart(flyPlatformHere(), flyOptedIn()).go).toBe(false)
  })
})
