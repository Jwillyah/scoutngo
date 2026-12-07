import { confidenceLine, skyStep, stepDots, type SkyStep, type StepEvidence, type StripCell } from '../core/skyStep.ts'

/*
 * THE SKY CALL'S STEP, DRAWN (Batch SIMPLE-6, H12; src/core/skyStep.ts):
 * five dots, "●●●○○", read out as "3 of 5"; "could go 2–4" under them when
 * the models split; and on Sky › Sunset the steps this phone showed over
 * the afternoon (src/lib/skyCallSteps.ts), never filled in.
 */
export function StepDots({ step }: { step: SkyStep }) {
  return (
    <span className="skystep__dots" data-sky-dots={step} role="img" aria-label={`${step} of 5`}>
      {stepDots(step)}
    </span>
  )
}

/** The dots and the confidence line for a call; nothing with no call. */
export function StepMeter({ read }: { read: StepEvidence | null | undefined }) {
  const step = skyStep(read)
  if (step === null) return null
  const could = confidenceLine(read)
  return (
    <p className="skystep" data-sky-step={step}>
      <StepDots step={step} />
      {could === null ? null : (
        <span className="skystep__could" data-could>
          {could}
        </span>
      )}
    </p>
  )
}

/** "3p ●●●○○ · 4p ●●●○○ · now ●●○○○"; nothing when nothing was kept. */
export function CallStrip({ cells }: { cells: readonly StripCell[] }) {
  if (cells.length === 0) return null
  return (
    <ol className="skystep__strip" data-call-strip aria-label="How the call moved, as this phone showed it">
      {cells.map((c) => (
        <li key={`${c.label}-${c.at}`} className="skystep__cell" data-step={c.step}>
          <span className="skystep__when">{c.label}</span> <StepDots step={c.step} />
        </li>
      ))}
    </ol>
  )
}
