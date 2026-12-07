/*
 * SEARCH, WORLDWIDE (SIMPLE-6, H11). 6 Dec, 4:57 PM: "El Zonte el salvador"
 * said "Nothing found by that name." Photon answered El Zonte, a village in
 * El Salvador, as its FIRST row; the picker threw it away because every row
 * outside the US was dropped (src/lib/spotSearchData.ts, since afd9e99), and
 * Nominatim was asked with countrycodes=us. "Nazaré" went out as "nazar":
 * every letter outside a-z was a word break (docs causes: h11).
 *
 * Two things live here, both computed on the phone:
 *
 *   fold        "Nazaré" and "Nazare" are one word for MATCHING. What goes
 *               out is what was typed, accents and all.
 *   countries   "<place> <country>" at the END of the words: the country is
 *               taken out of the name and kept as a BIAS, an ISO code the
 *               geocoders are told (Nominatim's countrycodes, Photon's rows
 *               kept to it). Hawaii is a US state, and Bali is Indonesia:
 *               both are here as the place a person types, with the country
 *               they are in.
 *
 * Nothing here is a position. A country typed is the typed word, sent as a
 * country's name; no coordinate leaves the phone.
 */

/** Letters as the search compares them: accents off, the few letters that are not an accent spelled out. */
const SPELLED: Readonly<Record<string, string>> = { ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' }
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[øæœßłđðþı]/gi, (m) => {
      const low = m.toLowerCase()
      const out = SPELLED[low] ?? low
      return m === low ? out : out.toUpperCase()
    })
}

export interface Country {
  /** The name sent to a geocoder with the place: "El Salvador", "Hawaii". */
  name: string
  /** ISO 3166-1 alpha-2, lower case, as Nominatim's countrycodes takes it. */
  iso: string
  /** Lower-case, folded words people type, at the end of a search. */
  aliases: readonly string[]
}

/*
 * The countries (and two places inside one) that the surf and photo spots
 * people search are in. A country not here still searches: its name stays in
 * the words sent, it simply is not a bias.
 */
export const COUNTRIES: readonly Country[] = [
  { name: 'El Salvador', iso: 'sv', aliases: ['el salvador'] },
  { name: 'Indonesia', iso: 'id', aliases: ['indonesia'] },
  { name: 'Bali', iso: 'id', aliases: ['bali'] },
  { name: 'Portugal', iso: 'pt', aliases: ['portugal'] },
  { name: 'France', iso: 'fr', aliases: ['france'] },
  /* A US state, not a country: the US is asked, with the word Hawaii. */
  { name: 'Hawaii', iso: 'us', aliases: ['hawaii', 'oahu', 'maui', 'kauai'] },
  { name: 'South Africa', iso: 'za', aliases: ['south africa'] },
  { name: 'Costa Rica', iso: 'cr', aliases: ['costa rica'] },
  { name: 'Mexico', iso: 'mx', aliases: ['mexico'] },
  { name: 'Australia', iso: 'au', aliases: ['australia'] },
  { name: 'New Zealand', iso: 'nz', aliases: ['new zealand', 'nz', 'aotearoa'] },
  { name: 'Morocco', iso: 'ma', aliases: ['morocco', 'maroc'] },
  { name: 'Norway', iso: 'no', aliases: ['norway', 'norge'] },
  { name: 'Peru', iso: 'pe', aliases: ['peru'] },
  { name: 'Spain', iso: 'es', aliases: ['spain', 'espana'] },
  { name: 'Brazil', iso: 'br', aliases: ['brazil', 'brasil'] },
  { name: 'Nicaragua', iso: 'ni', aliases: ['nicaragua'] },
  { name: 'Panama', iso: 'pa', aliases: ['panama'] },
  { name: 'Chile', iso: 'cl', aliases: ['chile'] },
  { name: 'Ireland', iso: 'ie', aliases: ['ireland'] },
  { name: 'United Kingdom', iso: 'gb', aliases: ['united kingdom', 'uk', 'england', 'scotland', 'wales', 'cornwall'] },
  { name: 'Iceland', iso: 'is', aliases: ['iceland'] },
  { name: 'Italy', iso: 'it', aliases: ['italy'] },
  { name: 'Japan', iso: 'jp', aliases: ['japan'] },
  { name: 'Philippines', iso: 'ph', aliases: ['philippines'] },
  { name: 'Sri Lanka', iso: 'lk', aliases: ['sri lanka'] },
  { name: 'Canada', iso: 'ca', aliases: ['canada'] },
  { name: 'Fiji', iso: 'fj', aliases: ['fiji'] },
  { name: 'United States', iso: 'us', aliases: ['usa', 'united states'] },
]

/** The country said at the END of the words, and how many words it took; null when none. Never the whole query: "peru" alone is a search for Peru. */
export function tailCountry(words: readonly string[]): { country: Country; n: number } | null {
  const folded = words.map((w) => fold(w))
  let best: { country: Country; n: number } | null = null
  for (const c of COUNTRIES) {
    for (const a of c.aliases) {
      const n = a.split(' ').length
      if (folded.length > n && folded.slice(-n).join(' ') === a && (best === null || n > best.n)) best = { country: c, n }
    }
  }
  return best
}
