/*
 * EVERY HOST THE APP TALKS TO, WHAT IT LEARNS, AND WHEN. Shown on the How
 * page (What leaves the device) and held by tests/hosts.test.ts against the
 * hosts the network audits allow. Nothing about you is stored server-side:
 * this app's own functions log nothing and keep nothing.
 */
/**
 * When it is asked: ALWAYS (the map is up), ON PIN (a venue is set, without a
 * tap), IF YOU TAP (only after you open or press the thing named). The
 * privacy page (PrivacyPage.tsx) shows these words.
 */
export type HostTrigger = 'always' | 'on-pin' | 'if-you-tap'
export const TRIGGER_WORD: Record<HostTrigger, string> = { always: 'ALWAYS', 'on-pin': 'ON PIN', 'if-you-tap': 'IF YOU TAP' }

export interface Host {
  host: string
  who: string
  learns: string
  when: string
  trigger: HostTrigger
}

export const HOSTS: readonly Host[] = [
  { host: 'server.arcgisonline.com', who: 'Esri', learns: 'which map tiles: a map cell, not a point', when: 'whenever the map shows', trigger: 'always' },
  /* The free aerial imagery the 3D view picks from (src/data/imagerySources.ts): each only where it covers the venue. */
  { host: 'vginmaps.vdem.virginia.gov', who: 'Virginia (VGIN) imagery', learns: 'which map tiles: a map cell', when: 'the 3D view at a Virginia venue', trigger: 'if-you-tap' },
  { host: 'services.nconemap.gov', who: 'NC OneMap imagery', learns: 'which map tiles: a map cell', when: 'the 3D view at a North Carolina venue', trigger: 'if-you-tap' },
  { host: 'mdgeodata.md.gov', who: 'Maryland (MD iMAP) imagery', learns: 'which map tiles: a map cell', when: 'the 3D view at a Maryland venue', trigger: 'if-you-tap' },
  { host: 'enterprise.firstmap.delaware.gov', who: 'Delaware (FirstMap) imagery', learns: 'which map tiles: a map cell', when: 'the 3D view at a Delaware venue', trigger: 'if-you-tap' },
  { host: 'tiles.arcgis.com', who: 'South Carolina imagery, hosted by Esri', learns: 'which map tiles: a map cell', when: 'the 3D view at a South Carolina venue', trigger: 'if-you-tap' },
  { host: 'imagery.nationalmap.gov', who: 'USDA NAIP imagery, from USGS', learns: 'which map tiles: a map cell', when: 'the 3D view in the lower 48 outside those states', trigger: 'if-you-tap' },
  { host: 's3.amazonaws.com', who: 'AWS Terrarium elevation', learns: 'which elevation tiles: a map cell', when: 'with terrain or 3D on', trigger: 'on-pin' },
  { host: 'tiles.openfreemap.org', who: 'OpenFreeMap', learns: 'which map tiles: a map cell', when: 'the map\u2019s labels, buildings, the sea, the 3D view', trigger: 'on-pin' },
  { host: 'api.open-meteo.com', who: 'Open-Meteo (directly only when this app\u2019s forecast cache does not answer)', learns: 'the venue to 2 decimals (about a kilometre) and dates; for Sky color, eight points toward the sun, and for Special light nine points round the venue, to 2 decimals', when: 'wind, cloud, Sky color, Special light, the Tide sheet, the 3D sea', trigger: 'on-pin' },
  { host: 'air-quality-api.open-meteo.com', who: 'Open-Meteo air quality', learns: 'the venue to 2 decimals (about a kilometre) and a date', when: 'Sky › Preview, for how hazy the air is; Sky color, in the three hours before a sunrise or sunset', trigger: 'on-pin' },
  { host: 'ensemble-api.open-meteo.com', who: 'Open-Meteo ensemble (GFS, 31 runs)', learns: 'eight points toward the sun, to 2 decimals, and a date: the same points Sky color asks; for Sky › Weather, the venue to 2 decimals', when: 'Sky color, in the three hours before a sunrise or sunset; Sky › Weather, the rain odds', trigger: 'on-pin' },
  { host: 'previous-runs-api.open-meteo.com', who: 'Open-Meteo previous runs', learns: 'the two nearest weather stations\u2019 own positions (not the venue) and how many days back', when: 'Sky › Weather, at most once a day: what each model forecast the day before, to score it against the stations', trigger: 'if-you-tap' },
  { host: 'marine-api.open-meteo.com', who: 'Open-Meteo Marine', learns: 'the venue to 2 decimals (about a kilometre)', when: 'the Tide sheet, the surf, the 3D sea and the water temperature where no station is within 15 km, beaches only; the Surf page and the home\u2019s Week, and the home once a day, also ask three more wave models (ECMWF WAM, GFS-Wave, Météo-France MFWAM) for the bigger-swell watch', trigger: 'on-pin' },
  { host: 'api.tidesandcurrents.noaa.gov', who: 'NOAA tides', learns: 'a station number and dates', when: 'tides, the water height in 3D, the wind at the nearest coastal stations, and the water temperature at a station within 15 km', trigger: 'on-pin' },
  /* Batch Flow, Section 5: the Drone page's GPS tile. The same file for everyone: nothing about you or the spot is sent. */
  { host: 'services.swpc.noaa.gov', who: 'NOAA Space Weather Prediction Center', learns: 'nothing about you or the spot: the planetary K index, the same for everyone', when: 'the Drone page\u2019s GPS row', trigger: 'if-you-tap' },
  /* Batch DRONE, Section 2.3: the Drone page's Airspace map. Whole national datasets, asked with no place; kept on the phone. */
  { host: 'services6.arcgis.com', who: 'The FAA’s map data (its ArcGIS organisation)', learns: 'nothing about you or the spot: every heliport, national security drone restriction, FAA-Recognized Identification Area and warning, alert and military operations area in the country, the same for everyone (which is near is worked out on the phone)', when: 'the Drone page’s Airspace tab, at most once a week; the copy kept on the phone otherwise', trigger: 'if-you-tap' },
  { host: 'this app (/api/tfr)', who: 'this app', learns: 'nothing: it asks the FAA’s TFR map service for every temporary flight restriction in the country', when: 'the Drone page’s Airspace tab, at most every 30 minutes; which TFR is near is worked out on the phone', trigger: 'if-you-tap' },
  /* SIMPLE-8, 4.14: Photon and Nominatim are asked by this app's function, not by the phone: they learn the words, never your IP address. */
  { host: 'nominatim.openstreetmap.org', who: 'OpenStreetMap Nominatim, asked by this app (/api/geocode), not your phone', learns: 'what you search, or a pin to name to 2 decimals; it sees this app\u2019s server, not you', when: 'search, on Enter or when Photon has not the name, and naming a pin', trigger: 'on-pin' },
  /* Batch FIX, Section 2.8: the two mirrors that answer are asked first, overpass-api.de (406 to this app since 16 Nov) last. */
  { host: 'overpass.kumi.systems', who: 'Overpass (a public mirror, asked first)', learns: 'a box around the venue, widened to the 0.01° grid (about 1 km); what is outside your box is dropped on the phone', when: 'trees and hazards', trigger: 'on-pin' },
  { host: 'overpass.private.coffee', who: 'Overpass (a public mirror, asked second)', learns: 'a box around the venue, widened to the 0.01° grid (about 1 km)', when: 'trees and hazards, when the first mirror does not answer', trigger: 'on-pin' },
  { host: 'overpass-api.de', who: 'Overpass (the main server, asked last)', learns: 'a box around the venue, widened to the 0.01° grid (about 1 km)', when: 'trees and hazards, when neither mirror answers', trigger: 'on-pin' },
  { host: 's3-us-west-2.amazonaws.com', who: 'USGS 3DEP lidar', learns: 'which scan tiles: a map cell', when: 'only after you tap Download 3D scan', trigger: 'if-you-tap' },
  { host: 'overturemaps-extras-us-west-2.s3.amazonaws.com', who: 'Overture Maps', learns: 'which tiles: a map cell', when: 'only after you tap Fill in heights', trigger: 'if-you-tap' },
  { host: 'api.weather.gov', who: 'US National Weather Service', learns: 'ids only, from your phone: station ids, the marine zone, the forecast office and its forecast grid square (about 2.5 km, from the answer this app\u2019s server got for your 2 km square); a place itself is asked by this app (/api/noaa)', when: 'the home at a beach: the marine zone off it and that zone\u2019s alerts (Small Craft Advisory and the like); Sky › Weather, the alerts in force at the venue, and every severe thunderstorm and tornado warning in force in the country, asked with no place (which are upstream is worked out on the phone); the Water card and Surf page, the beach\u2019s 2 km square (and the squares 1.5 and 3 km round it, for its land zone) for the rip current risk and the marine forecast; the Cloud chip and Sky color, when the time on the bar is within two hours of now; Sky color in the two hours before a sunrise or sunset; in the three hours before, the stations along the sun\u2019s line and the office\u2019s forecast discussion', trigger: 'on-pin' },
  { host: 'this app (/api/forecast)', who: 'this app\u2019s forecast cache, asking Open-Meteo', learns: 'the Open-Meteo request: the spot (or the points toward the sun) on a 0.05° grid, about 5 km, and the hour; it caches nothing finer, keeps answers only in the CDN\u2019s cache for the hour and logs nothing', when: 'every forecast: weather, wind, sea, Sky color, Special light; Open-Meteo then sees this app, not your phone', trigger: 'on-pin' },
  /* Batch SIMPLE-6, H7.3: the home in one request, before the app's code (index.html, api/home.ts). */
  { host: 'this app (/api/home)', who: 'this app, asking Open-Meteo for the home', learns: 'the kept spot on a 0.05° grid, about 5 km, and the hour; nothing finer; it keeps answers only in the CDN\u2019s cache for 10 minutes and logs nothing', when: 'each open with a spot kept: the home\u2019s forecast and sea in one request', trigger: 'on-pin' },
  { host: 'this app (/api/metar)', who: 'this app', learns: 'a station id, never the venue', when: 'Sky color, when weather.gov has no METAR text; it reads aviationweather.gov', trigger: 'if-you-tap' },
  { host: 'this app (/api/pirep)', who: 'this app', learns: 'a station id, never the venue', when: 'Sky color and Today, in the three hours before a sunrise or sunset: pilots\u2019 reports of cloud bases and tops; it reads aviationweather.gov', trigger: 'on-pin' },
  { host: 'mesonet.agron.iastate.edu', who: 'Iowa Environmental Mesonet (Iowa State)', learns: 'a sounding site\u2019s id and a launch time; radar tiles along the sun\u2019s line, a map cell; two station ids and dates; every SPC watch and discussion in force, whole', when: 'Sky color and Today, in the three hours before a sunrise or sunset; Sky › Weather once a day, the stations\u2019 hourly reports to score the models; and while it is open, radar tiles round the venue (map cells) every 5 minutes, and the radar map\u2019s frames when you turn it on', trigger: 'on-pin' },
  { host: 'api.librewxr.net', who: 'LibreWXR, open radar and satellite rain (CC BY 4.0)', learns: 'which map tiles: a map cell, and the list of frames', when: 'the Rain layer, while it is on', trigger: 'if-you-tap' },
  { host: 'www.spc.noaa.gov', who: 'NOAA Storm Prediction Center', learns: 'nothing about you: the national day 1 and day 2 outlooks, whole (which one holds the venue is worked out on the phone)', when: 'Sky › Weather', trigger: 'if-you-tap' },
  /* SIMPLE-8d-1e, Section 5: every weather.gov and nowCOAST request that carries a place (api/noaa.ts). */
  { host: 'this app (/api/noaa)', who: 'this app', learns: 'the centre of the 2 km square (0.02°) the venue is in, never the pin, or the lightning map\u2019s box on that grid, or (SIMPLE-8d-2c, 5.3) a world map tile at zoom 0 to 3 for the clouds and no place at all; it asks the National Weather Service and nowCOAST and logs nothing', when: 'the forecast office, marine and land zones and alerts at the venue (the home at a beach, Sky › Weather, the Surf page, Sky color); the lightning map', trigger: 'on-pin' },
  { host: 'this app (/api/nhc)', who: 'this app', learns: 'nothing: it asks the National Hurricane Center for the active storms, and a storm\u2019s wind odds by the NHC\u2019s own link', when: 'the Surf page; which storm is near is worked out on the phone', trigger: 'if-you-tap' },
  { host: 'this app (/tides/eot20)', who: 'this app', learns: 'a 5 degree box (the tile), never the venue', when: 'the model tide, where no NOAA tide station is within 50 km; once per spot, then kept on the phone', trigger: 'on-pin' },
  { host: 'this app (/api/buoy)', who: 'this app', learns: 'a buoy number, never the venue', when: 'the surf row, and the water temperature at a buoy within 15 km; it reads NOAA NDBC', trigger: 'on-pin' },
  /* Batch FIX, Section 4: the water's temperature. The satellite only on the sea with no station near; the gauges by site number. */
  { host: 'waterservices.usgs.gov', who: 'US Geological Survey', learns: 'river gauge numbers, never the venue (which gauges are near is worked out on the phone)', when: 'the water temperature, when no sea station or satellite answers and a gauge is within 5 km', trigger: 'on-pin' },
  /* Asked only when you open or press the thing named (29 Oct: these five were missing from this list). */
  { host: 'gibs.earthdata.nasa.gov', who: 'NASA GIBS satellite imagery', learns: 'which satellite tiles: a map cell', when: 'the satellite cloud layer; and Sky color and Today in the three hours before a sunrise or sunset, along the sun\u2019s line', trigger: 'on-pin' },
  { host: 'photon.komoot.io', who: 'Photon (komoot), a place search, asked by this app (/api/geocode), not your phone', learns: 'what you search, and a typed town\u2019s centre; it sees this app\u2019s server, not you', when: 'search, as you type', trigger: 'if-you-tap' },
  { host: 'this app (/api/geocode)', who: 'this app, asking Photon and Nominatim for the place search', learns: 'the words you search (and a typed town\u2019s centre), or a pin to name to 2 decimals; never your position. It logs nothing; it keeps a Nominatim search\u2019s answer by its words alone, in its memory, up to 30 days, and nothing about who asked', when: 'search, naming a pin, and the ZIP code of a US spot for the Weather page\u2019s UV', trigger: 'on-pin' },
  /* SIMPLE-8b, 1.8: the National Weather Service's UV forecast, by ZIP code (api/uv.ts). */
  { host: 'this app (/api/uv)', who: 'this app, asking the EPA for the National Weather Service\u2019s UV forecast', learns: 'the spot\u2019s ZIP code, never its position; it keeps the answer by the ZIP alone, in its memory, for an hour, and logs nothing', when: 'the Weather page at a US spot: the UV tile', trigger: 'on-pin' },
  { host: 'this app (/api/census)', who: 'this app, asking the US Census geocoder', learns: 'a street address you typed, only when the map data has no such house; never your position', when: 'search, for an address', trigger: 'if-you-tap' },
  { host: 'this app (/api/search)', who: 'this app, asking Mapbox', learns: 'what you search, never who you are', when: 'search, as the last try', trigger: 'if-you-tap' },
  { host: 'api.github.com', who: 'GitHub', learns: 'the app’s public repository name, nothing about you', when: 'Settings, to say whether a newer build exists', trigger: 'if-you-tap' },
  { host: 'api.anthropic.com', who: 'Anthropic, with your own key', learns: 'what you ask it to write, sent with your key', when: 'only when you press Write on the call sheet', trigger: 'if-you-tap' },
]
