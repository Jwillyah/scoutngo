/** Types for docs-check.mjs (the docs fast path), for tests/docsCheck.test.ts. */
export function isDocsPath(p: string): boolean
export function isDocsOnly(paths: string[]): boolean
export function findSecrets(text: string): string[]
export function checkMarkdown(file: string, text: string, exists: (p: string) => boolean): string[]
