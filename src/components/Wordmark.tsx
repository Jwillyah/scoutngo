import '../styles/brand.css'

/*
 * THE WORDMARK (batch BRAND): "ScoutNGo", exact capitals, white "ScoutN" and
 * orange "Go" on the dark ground. Manrope ExtraBold, self-hosted and cut to the
 * seven letters (public/fonts/manrope-wordmark.woff2, scripts/make-wordmark-font.mjs);
 * the wordmark is the only thing in that face. Archivo stays the app's font.
 */
export function Wordmark({ className, as: Tag = 'span' }: { className?: string; as?: 'span' | 'h1' | 'p' }) {
  return (
    <Tag className={['wordmark', className].filter(Boolean).join(' ')}>
      ScoutN<span className="wordmark__go">Go</span>
    </Tag>
  )
}
