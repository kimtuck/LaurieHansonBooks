import { purgeCache } from '@netlify/functions'
import { CATALOG_TAG, bookTag } from '#shared/cache'

/**
 * Ask Netlify to drop its cached copies of the pages that show these books, after a price or availability change
 * (BO-31; TECHNICAL_DESIGN §3). The save has already happened: a failed purge is logged, never undone, and pages are
 * at most a day old anyway. Checkout always reprices, so an old page can't charge an old price.
 * Off Netlify (a developer's machine, the browser tests) there is no cache, so nothing to do.
 */
export async function purgeCatalog(slugs: string[]): Promise<'purged' | 'skipped' | 'failed'> {
  if (!process.env.NETLIFY && !process.env.SITE_ID) return 'skipped'
  try {
    await purgeCache({ tags: [CATALOG_TAG, ...slugs.map(bookTag)] })
    return 'purged'
  } catch (error) {
    console.error('[purge] cached pages not refreshed:', error instanceof Error ? error.message : error)
    return 'failed'
  }
}
