/**
 * Old addresses and their new homes (PRD SEO-03, SEO-04). Matched without regard to case, and with or without a
 * trailing slash, so "known variations" such as /goodgirlkarma or /TreasuresGift/ land too.
 */
const OLD: Record<string, string> = {
  '/goodgirlkarma': '/books/good-girl-karma',
  '/good-girl-karma': '/books/good-girl-karma',
  '/treasuresgift': '/books/treasures-gift',
  '/treasures-gift': '/books/treasures-gift',
  '/treasure': '/books/treasures-gift',
  '/purchase': '/books',
  '/purchasenew': '/books',
  '/order': '/books',
  '/meettheauthor': '/about',
  '/home': '/',
  '/index.html': '/',
}

/** Our own pages, so a capitalised or slash-ended address of one goes to the proper form */
const PAGES = new Set(['/books', '/about', '/signed-copies', '/libraries-and-schools', '/shipping-returns', '/privacy', '/contact', '/cart', '/checkout'])

/** Where an address should permanently go, or null when it is fine as it is */
export function redirectFor(path: string): string | null {
  const trimmed = path.length > 1 ? path.replace(/\/+$/, '') : path
  const lower = trimmed.toLowerCase()
  const target = OLD[lower] ?? (PAGES.has(lower) || /^\/books\/[a-z0-9-]+$/.test(lower) ? lower : null)
  if (target && target !== path) return target
  return null
}
