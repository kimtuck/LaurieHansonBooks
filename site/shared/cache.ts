/** Netlify cache headers set by our own code (docs/TECHNICAL_DESIGN.md §3). Route rules set the rest. */

/** Tag on every page that shows catalog data. Saving a book, price or availability purges it (stage 4). */
export const CATALOG_TAG = 'books'
export const bookTag = (slug: string) => `book-${slug}`

/**
 * Only the named query parameter varies the cache, so tagged and ad-click links (utm_*, fbclid, gclid)
 * all share one cached page. The name is deliberately one we never use. Netlify's docs disagree on whether
 * query strings are in the cache key by default; this works either way. Checked after each preview deploy.
 */
export const CACHE_VARY = 'query=_lhb'

/** A page drawn from the snapshot is kept for a minute only, so the real catalog returns quickly. */
export const SNAPSHOT_CDN_CACHE = 'public, max-age=60'

export const NO_STORE = 'no-store'
