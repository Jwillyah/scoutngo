/*
 * AN AIRPORT IS SAID BY ITS PLACE (SIMPLE-8, 3.4 leftovers, 10 Dec: the Weather
 * Cloud tile said "mid, at KNTU", Sky fire "Sky right now · KNTU …", the doubt
 * line "KORF sees …", because a station's report, MetarSky, carries only its
 * id). One book of names, from the bundled ASOS list (src/data/asosStations.ts,
 * loaded on demand by src/lib/airportNames.ts before any station report is
 * handed on), said the one way src/core/markerReadout.ts stationName says it:
 * "Oceana airport", "Norfolk airport". The id stays only when no name is
 * known, and for How we got this.
 *
 * The same shape as src/lib/dramaNow.ts's station places: the list is too big
 * for the first load, so the book is filled once and read synchronously.
 */
import { stationName } from './markerReadout.ts'

let book: Map<string, string> | null = null

/** Fill the book from [id, name, …] rows (the ASOS list's shape). Idempotent. */
export function learnAirportNames(rows: readonly (readonly [string, string, ...unknown[]])[]): void {
  book ??= new Map()
  for (const [id, name] of rows) if (!book.has(id)) book.set(id, stationName('airport', id, name))
}

/** Tests only: forget every name. */
export function forgetAirportNames(): void {
  book = null
}

/** "KNTU" → "Oceana airport"; the id itself when the book has no name for it. */
export function airportName(id: string): string {
  return book?.get(id) ?? id
}

/** A station report's station, by name: "Oceana airport". */
export const skyStation = (sky: { station: string }): string => airportName(sky.station)

/**
 * A user-visible line that leads with a station id: a 4-letter ICAO id
 * ("KNTU sees …", "PHNL: clear") or a bare 5-digit NDBC buoy ("44099 · 2.3
 * ft"), followed by more words. A lone code ('POST', '44099' as a key) is not
 * a line. What tests/words.test.ts holds every string to.
 */
export const LEADS_WITH_STATION_ID = /^(?:[KP][A-Z][A-Z0-9]{2}|\d{5})(?:'s)?(?: · | |: )(?=\S)(?!(?:ft|m|kt|mi|km|s)\b)/
