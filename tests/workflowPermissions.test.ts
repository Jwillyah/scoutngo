import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * CLAUDE.md, Pushing (decided 9 Nov): the nightly model-skill workflow is the
 * one thing that pushes on its own, and only public/skill/. The repo's default
 * workflow token stays read-only, so write has to be asked for in the YAML;
 * this pins that no other workflow asks, and that this one stages nothing else.
 *
 * LEDGER-0 (docs/batches/batch-ledger0.md, decided by the user 23 Dec): the
 * second exception, the public record workflow, commits public/record/ and
 * nothing else, and a check step fails its run on any other change.
 */
const DIR = '.github/workflows'
const files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f))

describe('workflow write permissions', () => {
  it('only model-skill.yml and record.yml ask for contents: write', () => {
    const writers = files.filter((f) => /contents:\s*write/.test(readFileSync(`${DIR}/${f}`, 'utf8')))
    expect(writers.sort()).toEqual(['model-skill.yml', 'record.yml'])
  })

  it('record stages public/record and nothing else, checks the paths first, and asks for nothing but contents: write', () => {
    const y = readFileSync(`${DIR}/record.yml`, 'utf8')
    const adds = [...y.matchAll(/git add ([^\n]+)/g)].map((m) => m[1].trim())
    expect(adds).toEqual(['public/record'])
    expect(y.indexOf('sh scripts/record/check-paths.sh')).toBeGreaterThan(0)
    expect(y.indexOf('sh scripts/record/check-paths.sh')).toBeLessThan(y.indexOf('git commit'))
    expect(y).not.toMatch(/git commit -a|git add -A|git add \.|--force|-f\b.*push/)
    const perms = /\npermissions:\n((?:  .+\n)+)/.exec(y)?.[1].trim().split('\n').map((l) => l.trim())
    expect(perms).toEqual(['contents: write'])
    expect(y).not.toMatch(/secrets\./)
  })

  it('model-skill stages public/skill and nothing else, and never force-pushes', () => {
    const y = readFileSync(`${DIR}/model-skill.yml`, 'utf8')
    const adds = [...y.matchAll(/git add ([^\n]+)/g)].map((m) => m[1].trim())
    expect(adds).toEqual(['public/skill'])
    expect(y).not.toMatch(/git commit -a|git add -A|git add \.|--force|-f\b.*push/)
    expect(y).not.toMatch(/permissions:[\s\S]*?(actions|pull-requests|issues|packages|deployments):\s*write/)
  })
})
