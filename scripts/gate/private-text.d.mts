export const SCRATCH_PATH: RegExp
export const DENYLIST: string
export function parseDenylist(text: string): string[]
export function findPrivate(diff: string, words?: readonly string[]): { file: string; line: number; kind: 'scratch path' | 'a word from the denylist' }[]
