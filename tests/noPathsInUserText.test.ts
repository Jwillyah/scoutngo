import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/*
 * Batch SIMPLE-7, S2.7 (7 Dec, the Weather page's "How we got this" said
 * "(src/core/nowcast.ts)"): no file path in any words the app shows. Plain
 * words only.
 *
 * Two looks. Every string and every JSX text in src (tests and comments
 * aside) read by the TypeScript parser, so a path in a template, a JSX text
 * or a string literal is found wherever it sits; and the pages reachable by
 * a render, as the phone would draw them (src/components/noPathsRendered.test.tsx).
 */
export const PATH_LIKE = /(?<![/\w.-])(?:src|tests|scripts|api|public|docs)\/[\w./-]*|\b[\w-]+\.(?:tsx?|mjs)\b/

/*
 * Strings that are never on a screen, each checked on 7 Dec: a thrown
 * programmer's error, a credits note no page draws, the source labels of a
 * calibration table and of the airspace fixtures, the WebGL probe's own
 * debug page (?probe), and GLSL shader source.
 */
const NOT_SHOWN: readonly { file: string; has: string }[] = [
  { file: 'src/core/lighting.ts', has: 'see src/core/shotType.ts' },
  { file: 'src/core/credits.ts', has: 'tests/camsLinkOnly.test.ts' },
  { file: 'src/core/jettyFactor.ts', has: 'src/core/surf.ts, Batch LIVE 9A' },
  { file: 'src/core/airspaceFixtures.ts', has: 'src/core/airspaceLookup.test.ts already holds' },
  { file: 'src/three/probeMaterials.ts', has: 'world/' },
  { file: 'src/three/world/sky.ts', has: 'float coverToward(' },
  { file: 'src/three/world/water.ts', has: 'vec2 grad(' },
]

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name: string) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return sources(p)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [p] : []
  })
}

/** Every piece of text a file could put on a screen: string literals, template parts and JSX text, never a module specifier. */
export function textsOf(file: string, source: string): string[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const out: string[] = []
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) return
    if (ts.isImportTypeNode(n)) return
    /* A worker's module: new URL('./x.worker.ts', import.meta.url). */
    if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'URL') return
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) out.push(n.text)
    else if (ts.isJsxText(n)) out.push(n.text)
    n.forEachChild(visit)
  }
  visit(sf)
  return out
}

describe('no file paths in the words the app shows (S2.7)', () => {
  it('the pattern finds the 7 Dec leak and a bare file name, and leaves plain words and web addresses alone', () => {
    expect(PATH_LIKE.test("The wind: the same forecast (src/core/nowcast.ts).")).toBe(true)
    expect(PATH_LIKE.test('see nowcast.ts')).toBe(true)
    expect(PATH_LIKE.test('Lighting classification')).toBe(false)
    expect(PATH_LIKE.test('The wind: the same forecast, worked out on this phone.')).toBe(false)
    /* The app's own functions by their web address are not files. */
    expect(PATH_LIKE.test('this app (/api/tfr)')).toBe(false)
    expect(PATH_LIKE.test('github.com/Jwillyah/scoutngo')).toBe(false)
  })

  it('no string or JSX text anywhere in src holds a path, but the listed never-shown ones', () => {
    const files = sources('src')
    /* The look must have looked (docs/failure-modes.md, B). */
    expect(files.length).toBeGreaterThan(300)
    expect(files).toContain(join('src', 'components', 'WeatherPage.tsx'))
    let seen = 0
    const found: string[] = []
    for (const f of files) {
      const texts = textsOf(f, readFileSync(f, 'utf8'))
      seen += texts.length
      for (const t of texts) {
        if (!PATH_LIKE.test(t)) continue
        if (NOT_SHOWN.some((x) => f === x.file && t.includes(x.has))) continue
        found.push(`${f}: ${JSON.stringify(t.slice(0, 120))}`)
      }
    }
    expect(seen).toBeGreaterThan(5000)
    expect(found).toEqual([])
  })

  it('the parser sees a JSX text and a template, and not an import', () => {
    const t = textsOf('x.tsx', "import a from './a.ts'\nconst f = () => <p>The wind (src/core/nowcast.ts).</p>\nconst g = `x ${1} tests/y.ts`\nconst w = new Worker(new URL('./x.worker.ts', import.meta.url))")
    expect(t.some((x) => x.includes('src/core/nowcast.ts'))).toBe(true)
    expect(t.some((x) => x.includes('tests/y.ts'))).toBe(true)
    expect(t.some((x) => x.includes('./a.ts'))).toBe(false)
    expect(t.some((x) => x.includes('x.worker.ts'))).toBe(false)
  })
})
