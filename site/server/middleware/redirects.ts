import { redirectFor } from '#shared/redirects'

/** 301s from the old site's addresses and from variations of ours (SEO-03, SEO-04). The query string is kept. */
export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return
  const url = getRequestURL(event)
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_')) return
  const target = redirectFor(url.pathname)
  if (target) return sendRedirect(event, target + url.search, 301)
})
