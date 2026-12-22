/** Search engines are kept out until launch (TECHNICAL_DESIGN §1); `NUXT_PUBLIC_SITE_INDEXABLE=true` opens the site. */
export default defineEventHandler((event) => {
  setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  if (!useRuntimeConfig(event).public.siteIndexable) return 'User-agent: *\nDisallow: /\n'
  const base = useRuntimeConfig(event).public.siteUrl || getRequestURL(event).origin
  return `User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /cart\nDisallow: /checkout\nDisallow: /order/\n\nSitemap: ${base.replace(/\/$/, '')}/sitemap.xml\n`
})
