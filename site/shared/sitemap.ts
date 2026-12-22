/** Every public page, for sitemap.xml (SEO-05). Cart, checkout, order and admin pages are left out. */
export const SITEMAP_PAGES = ['/', '/books', '/about', '/signed-copies', '/libraries-and-schools', '/contact', '/shipping-returns', '/privacy']

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function sitemapXml(base: string, bookSlugs: string[]): string {
  const root = base.replace(/\/$/, '')
  const paths = [...SITEMAP_PAGES, ...bookSlugs.map((s) => `/books/${s}`)]
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map((p) => `  <url><loc>${escapeXml(root + (p === '/' ? '/' : p))}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')
}
