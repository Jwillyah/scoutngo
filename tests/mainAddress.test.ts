import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * THE MAIN ADDRESS (6 Dec): scoutngo.com. www.scoutngo.com and
 * scoutngo.vercel.app redirect to it in Vercel's domain settings, not here.
 * The page names it as canonical; the manifest stays relative, so the
 * home-screen app is scoutngo.com's when installed from there (an absolute
 * start_url would be ignored on any other origin: the gate's :5180, a preview).
 */
const html = readFileSync('index.html', 'utf8')
const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf8')) as { id: string; start_url: string; scope: string }

describe('the main address', () => {
  it('the page names https://scoutngo.com/ as canonical, once', () => {
    const links = [...html.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"/g)].map((m) => m[1])
    expect(links).toEqual(['https://scoutngo.com/'])
  })

  it('the manifest resolves against the address it is installed from', () => {
    for (const k of ['id', 'start_url', 'scope'] as const) expect(manifest[k], k).toBe('/')
    expect(new URL(manifest.start_url, 'https://scoutngo.com/manifest.json').href).toBe('https://scoutngo.com/')
  })
})
