export type GateAudit = { name: string; timing?: boolean; alone?: boolean }
export function isTiming(audit: GateAudit): boolean
export function lanes<T extends GateAudit>(audits: T[]): { pool: T[]; timed: T[] }
export function timingRuns(env?: Record<string, string | undefined>): number
export function isNightly(env?: Record<string, string | undefined>): boolean
export const RERUN_CAP: number
export function timingVerdict(codes: number[], runs?: number): 'pass' | 'fail' | 'more'
export function tapPaintMore(codes: number[], runs?: number): boolean
export function tapPaintClean(codes: number[], runs?: number): boolean
export function medianVerdict(codes: number[], runs?: number): 'pass' | 'fail' | 'more'
export function median(xs: number[]): number | null
export type TapPaintRun = {
  budgets: { pressed: number; shell: number }
  knownOver: Record<string, number>
  problems: number
  timedProblems: number
  measured: number
  rows: { type: string; tile: string; pressed: number | null; shell: number | null }[]
}
export function judgeTapPaint(runs: (TapPaintRun | null)[]): { ok: boolean; lines: string[]; keys?: number }
