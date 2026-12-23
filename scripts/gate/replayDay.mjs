/*
 * A KEPT ANSWER, REPLAYED ON THE FIXTURES' DAY (SIMPLE-8d-2f 5a). Every
 * hourly time in an Open-Meteo answer kept with timezone=GMT ("2026-11-11T21:00")
 * moved by the whole days from `fromDay` to `toDay`, so the replay keeps its
 * UTC hours and every page clock in the gate can be the fixtures' day
 * (tests/gateClock.test.ts). Nothing else in the answer changes.
 */
export function shiftReplayDay(text, fromDay, toDay) {
  const shift = Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)
  if (!Number.isFinite(shift) || shift % 86_400_000 !== 0) throw new Error(`shiftReplayDay: ${fromDay} to ${toDay} is not a whole number of days`)
  return text.replace(/"(\d{4}-\d\d-\d\dT\d\d:\d\d)"/g, (_, t) => `"${new Date(Date.parse(`${t}:00Z`) + shift).toISOString().slice(0, 16)}"`)
}
