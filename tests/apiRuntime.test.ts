import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * Batch SIMPLE-7, S2.1. Vercel's edge bundler refuses an Edge Function that
 * imports a file of this repo by its .ts name ("referencing unsupported
 * modules"), and the whole deploy fails: api/home.ts did, from b5ccf3a to
 * ff345d0, and no build reached a phone for the afternoon. The local build
 * and the gate never bundle the functions, so this is the check. A Node
 * function (no `runtime: 'edge'`) may import, as api/calendar.ts does.
 */
const EDGE = /export\s+const\s+config\s*=\s*\{\s*runtime:\s*['"]edge['"]/
const RELATIVE = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]\.\.?\//m

function edgeImportProblem(source: string): boolean {
  return EDGE.test(source) && RELATIVE.test(source)
}

describe('the Vercel functions deploy', () => {
  const files = readdirSync('api').filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
  const edge = files.filter((f) => EDGE.test(readFileSync(`api/${f}`, 'utf8')))

  it('an Edge Function imports nothing from this repo', () => {
    for (const f of edge) expect(RELATIVE.test(readFileSync(`api/${f}`, 'utf8')), f).toBe(false)
  })
  it('there are Edge Functions to check (api/forecast.ts is one)', () => {
    expect(edge).toContain('forecast.ts')
  })
  it('the rule catches the shape that failed the deploys', () => {
    const failed = "import { briefWindUrl } from '../src/lib/tideSheetData.ts'\nimport { onGrid } from './forecast.ts'\nexport const config = { runtime: 'edge' }\n"
    expect(edgeImportProblem(failed)).toBe(true)
    expect(edgeImportProblem(failed.replace("export const config = { runtime: 'edge' }\n", ''))).toBe(false)
    expect(edgeImportProblem("import { x } from 'suncalc'\nexport const config = { runtime: 'edge' }\n")).toBe(false)
  })
  it('the home function runs on Node, where its imports are taken', () => {
    expect(EDGE.test(readFileSync('api/home.ts', 'utf8'))).toBe(false)
  })
})
