import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { ANTHROPIC_URL, writeCallSheet } from '../src/lib/callSheet.ts'

/*
 * BATCH SAFETY §1, bring your own key. The owner's key bills nobody else
 * because there is no owner's key anywhere: the three model endpoints went in
 * 957dff5 (25 Oct), and the only model call left is the call sheet, from the
 * phone straight to Anthropic on the shooter's own key. These hold it there.
 * The card without a key and the Settings copy: src/components/byokNoKey.test.tsx.
 *
 * The shared-key fallback for testers is parked (docs/batches/safety-decisions.md):
 * per-device and global daily caps need a counter that outlives a function
 * call, and this app has no database.
 */
const ROOT = join(import.meta.dirname, '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

function filesUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesUnder(join(dir, e.name)) : /\.(ts|tsx|mjs|js)$/.test(e.name) ? [join(dir, e.name)] : [],
  )
}

describe('no server holds or forwards a model key', () => {
  it('no serverless function in api/ talks to Anthropic or reads an Anthropic key', () => {
    const api = filesUnder('api')
    expect(api.length).toBeGreaterThan(5)
    for (const f of api) expect(read(f), f).not.toMatch(/anthropic|claude-|x-api-key/i)
  })

  it('.env.example offers no Anthropic key to set on the host', () => {
    expect(read('.env.example')).not.toMatch(/ANTHROPIC/i)
  })

  it('the app calls a model at one address, Anthropic’s own, absolute, never one of our routes', () => {
    expect(new URL(ANTHROPIC_URL).host).toBe('api.anthropic.com')
    const callers = filesUnder('src')
      .filter((f) => !/\.test\.tsx?$/.test(f))
      .filter((f) => /fetch\w*\(\s*ANTHROPIC_URL|https:\/\/api\.anthropic\.com\/v1/.test(read(f)))
    expect(callers).toEqual(['src/lib/callSheet.ts'])
  })

  it('the plan’s numbers are code: nothing in src/core reaches the key or the model call', () => {
    const core = filesUnder('src/core')
    expect(core.length).toBeGreaterThan(50)
    for (const f of core) expect(read(f), f).not.toMatch(/lib\/(apiKey|callSheet)(\.ts)?['"]/)
  })
})

describe('own key: the request goes to api.anthropic.com, not to us', () => {
  it('every request of a call sheet goes to api.anthropic.com, the key never in the URL', async () => {
    const urls: string[] = []
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      urls.push(String(url))
      return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Shot list: wide, then tight.' }] }), { status: 200 })
    }) as unknown as typeof fetch
    const ctx = {
      venue: { lat: 36.84, lon: -75.97 },
      timeZone: 'America/New_York',
      window: { start: new Date('2026-12-23T21:00:00Z'), end: new Date('2026-12-23T22:30:00Z') },
      positions: [],
      bag: { bodies: [], lenses: [], drones: [] },
      conditions: { lowCloudPercent: null, windKnots: null, lowTide: null },
      playbook: '',
      units: 'ft' as const,
    }
    const out = await writeCallSheet('Pier at moonrise.', 'sk-own', ctx, fetchImpl)
    expect(out.status).toBe('ok')
    expect(urls.length).toBeGreaterThan(0)
    for (const u of urls) {
      expect(new URL(u).host).toBe('api.anthropic.com')
      expect(u).not.toContain('sk-own')
    }
  })
})
