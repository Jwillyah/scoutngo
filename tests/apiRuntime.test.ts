import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * Batch SIMPLE-7, S2.1. Vercel's edge bundler refuses an Edge Function that
 * imports a file of this repo by its .ts name ("referencing unsupported
 * modules"), and the whole deploy fails: api/home.ts did, from b5ccf3a to
 * 98ddb6c, and no build reached a phone for the afternoon. The local build
 * and the gate never bundle the functions, so this is the check. A Node
 * function (no `runtime: 'edge'`) may import, with api/tsconfig.json below.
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
  /*
   * A Node function's imports must come out as .js: Vercel compiles each file
   * to .js and, without this option, keeps './forecast.ts' in the import, so
   * api/home, api/calendar and api/pirep crashed with ERR_MODULE_NOT_FOUND
   * (FUNCTION_INVOCATION_FAILED on scoutngo.com, 7 Dec 17:48). The builder
   * reads the tsconfig nearest the function: api/tsconfig.json.
   */
  it('the functions that import this repo are compiled with their imports rewritten to .js', () => {
    const importing = files.filter((f) => RELATIVE.test(readFileSync(`api/${f}`, 'utf8')))
    expect(importing).toEqual(expect.arrayContaining(['home.ts', 'calendar.ts', 'pirep.ts']))
    const config = readFileSync('api/tsconfig.json', 'utf8')
    expect(config).toMatch(/"rewriteRelativeImportExtensions"\s*:\s*true/)
    expect(config).toMatch(/"allowImportingTsExtensions"\s*:\s*true/)
    expect(config).not.toMatch(/"noEmit"\s*:\s*true/)
  })
})
