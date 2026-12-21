/** Search engines are kept out until launch (TECHNICAL_DESIGN §1); `NUXT_PUBLIC_SITE_INDEXABLE=true` opens the site. */
export default defineEventHandler((event) => {
  setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  if (!useRuntimeConfig(event).public.siteIndexable) return 'User-agent: *\nDisallow: /\n'
  // The sitemap line is added with the sitemap (SEO-07, stage 5)
  return 'User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /checkout\nDisallow: /order/\n'
})
