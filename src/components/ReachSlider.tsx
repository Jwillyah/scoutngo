import {
  formatReach,
  positionForMeters,
  REACH_STOPS,
  SLIDER_MAX,
  snappedMetersAt,
  stopPositions,
} from '../core/reachScale.ts'
import type { DistanceUnit } from '../lib/units.ts'
import { nearestWalkStep, WALK_STEP_WORDS, WALK_STEPS_METERS } from '../core/radius.ts'
import { Segmented } from './ui.tsx'

interface ReachSliderProps {
  meters: number
  onChange: (meters: number) => void
  /** The shooter's own unit, and only that one: no metres and feet side by side (27 Oct). */
  unit: DistanceUnit
}

/**
 * How far the shooter can actually get from the venue.
 *
 * WHAT THIS REPLACED. A small circle sitting on the east edge of the ring, which
 * you were expected to notice, recognise as a control, and drag. It had no
 * label, no number, and no way of telling you it was a control at all. Three
 * unexplained things on one map is two too many.
 *
 * The ring on the map now only DISPLAYS this value. There is one way to change
 * it, it says what it is, and it reads out the answer in both units.
 */
export function ReachSlider({ meters, onChange, unit }: ReachSliderProps) {
  /*
   * SIMPLE-8d-1b, 2: IN FEET AND MILES, ROUND STEPS. "1,312 ft" was a
   * converted 400 m; a walk is 500 ft, a quarter, a half or a mile.
   */
  if (unit !== 'm') {
    const on = nearestWalkStep(meters)
    return (
      <div className="reach">
        <div className="reach__head">
          <span className="reach__label" id="reach-steps">
            How far can you walk?
          </span>
        </div>
        <Segmented
          label="How far can you walk?"
          value={String(on)}
          options={WALK_STEP_WORDS.map((words, i) => ({ id: String(i), label: words }))}
          onChange={(id) => onChange(WALK_STEPS_METERS[Number(id)])}
        />
      </div>
    )
  }
  const { metric, imperial } = formatReach(meters)
  const said = unit === 'm' ? metric : imperial
  const position = Math.round(positionForMeters(meters) * SLIDER_MAX)

  return (
    <div className="reach">
      <div className="reach__head">
        <label className="reach__label" htmlFor="reach-slider">
          How far can you walk?
        </label>
        <output className="reach__out" htmlFor="reach-slider">
          <span className="reach__metric num">{said}</span>
        </output>
      </div>

      <div className="reach__track">
        {/*
          * Tick marks at the stops. Unlabelled on purpose: the readout above
          * already carries the number, and five labels at 390px would either
          * overlap or shrink to the point of being decoration.
          */}
        <div className="reach__ticks" aria-hidden="true">
          {stopPositions().map((at, i) => (
            <span
              key={REACH_STOPS[i]}
              className="reach__tick"
              style={{ left: `${at * 100}%` }}
            />
          ))}
        </div>
        <input
          id="reach-slider"
          className="reach__slider"
          type="range"
          min={0}
          max={SLIDER_MAX}
          step={1}
          value={position}
          aria-valuetext={said}
          onChange={(event) => onChange(snappedMetersAt(Number(event.target.value) / SLIDER_MAX))}
        />
      </div>
    </div>
  )
}
