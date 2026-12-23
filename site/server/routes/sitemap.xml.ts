import { CATALOG_TAG } from '#shared/cache'
import { sitemapXml } from '#shared/sitemap'

/** The sitemap, from the catalog (SEO-05). Cached like the pages and refreshed with them. */
export default defineEventHandler(async (event) => {
  const { books } = await loadCatalog(useStore)
  const base = useRuntimeConfig(event).public.siteUrl || getRequestURL(event).origin
  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'Netlify-Cache-Tag', CATALOG_TAG)
  return sitemapXml(base, books.map((b) => b.slug))
})
