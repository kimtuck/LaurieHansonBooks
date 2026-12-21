import type { Catalog, CatalogBook } from '#shared/catalog'
import type { Store } from './store'
import snapshot from '../data/catalog-snapshot.json'

/** How long a page waits for the database before using the snapshot. */
export const CATALOG_TIMEOUT_MS = 3000

export const snapshotBooks = () => structuredClone(snapshot.books as CatalogBook[])

/**
 * The catalog from the database, or the copy built into the release when the database is slow, paused or
 * unconfigured (docs/TECHNICAL_DESIGN.md §3). Never throws.
 */
export async function loadCatalog(
  getStore: () => Store,
  options: { timeoutMs?: number; onFallback?: (error: unknown) => void } = {},
): Promise<Catalog> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const store = getStore()
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        reject(new Error('catalog: timed out'))
      }, options.timeoutMs ?? CATALOG_TIMEOUT_MS)
    })
    const books = await Promise.race([store.loadCatalog(controller.signal), timeout])
    return { books, source: 'database' }
  } catch (error) {
    options.onFallback?.(error)
    return { books: snapshotBooks(), source: 'snapshot' }
  } finally {
    clearTimeout(timer)
  }
}
