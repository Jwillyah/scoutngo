/*
 * THE SUN AND MOON LINES STEP ASIDE FOR A WEATHER LAYER (Batch SIMPLE-2,
 * Section 5.4; Trey and Jwilly, 19 Nov: the dashed sun and moon lines ran
 * through the radar and the clouds).
 *
 * Every line the map draws from the spot toward the sun or the moon goes
 * while a weather layer is on: the dashed axis through the pin (the sun's by
 * day, the moon's at night), the sun, shadow, sunrise and sunset rays, the
 * moon's rise and set (dashed) and where it is now, and their time pills.
 * The switch the shooter set is kept: the lines come back, as they were, when
 * the layer goes off.
 *
 * The tide is a layer of the bar with no paint on the map, but its bar is up
 * and the map is read for the water, so the lines step aside for it too.
 */
export type MapWeatherLayer = 'off' | 'radar' | 'wind' | 'clouds' | 'tide'

export function sunMoonLinesShown(layer: MapWeatherLayer): boolean {
  return layer === 'off'
}

/*
 * EVERYTHING DRAWN FROM THE PIN STEPS ASIDE (Batch SIMPLE-4, Section 2.4).
 * The rule above took the sun's and the moon's rays and pills, but the
 * shadows (the buildings' and the person's line, drawn from the same sun)
 * and the planner's circles and cones were wired to their own switches and
 * stayed over the radar; and lightning, warnings and storm tracks are
 * weather layers too, but are not the bar's layer, so with only one of them
 * on every line stayed. One answer for all of it, from every weather layer.
 */
export function pinExtrasShown(layer: MapWeatherLayer, stormLayersOn: boolean): boolean {
  return sunMoonLinesShown(layer) && !stormLayersOn
}
