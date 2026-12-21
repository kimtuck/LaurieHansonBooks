import type { Catalog } from '#shared/catalog'
import { CATALOG_TAG, SNAPSHOT_CDN_CACHE, bookTag } from '#shared/cache'

/**
 * The catalog for a page; use as `const { books } = await useCatalog()`.
 * While the page is produced on the server, this also sets the headers that let a purge refresh it. They go on the
 * HTML and on its _payload.json alike, since both are produced by this code (TECHNICAL_DESIGN §3).
 */
export async function useCatalog() {
  // Composables that need the Nuxt context are called before the first await
  const tag = import.meta.server ? useResponseHeader('Netlify-Cache-Tag') : null
  const cdn = import.meta.server ? useResponseHeader('Netlify-CDN-Cache-Control') : null

  const { data } = await useFetch<Catalog>('/api/catalog', { key: 'catalog' })

  const catalog = data.value
  if (tag && cdn && catalog) {
    tag.value = [CATALOG_TAG, ...catalog.books.map((b) => bookTag(b.slug))].join(',')
    // A page drawn from the snapshot is kept briefly, so the real catalog returns soon
    if (catalog.source === 'snapshot') cdn.value = SNAPSHOT_CDN_CACHE
  }

  return {
    books: computed(() => data.value?.books ?? []),
    orderingPaused: computed(() => data.value?.source === 'snapshot'),
  }
}
