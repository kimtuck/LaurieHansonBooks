/**
 * Guards the back office (TECHNICAL_DESIGN §6). Hiding a button is never the protection: every /api/admin request is
 * checked here, and again by the route itself (requireStaff).
 * - /api/admin/**: requests that change something must come from this site; all but sign-in need a staff session.
 * - /admin/** pages: without a staff session, go to the sign-in page. The pages are drawn in the browser.
 */
export default defineEventHandler(async (event) => {
  const url = getRequestURL(event)
  const path = url.pathname
  const api = path.startsWith('/api/admin/')
  const page = path === '/admin' || path.startsWith('/admin/')
  if (!api && !page) return

  if (api && event.method !== 'GET' && event.method !== 'HEAD') {
    const headers = event.headers
    if (!isFromOurSite({ origin: headers.get('origin'), secFetchSite: headers.get('sec-fetch-site'), host: getRequestHost(event, { xForwardedHost: true }) })) {
      throw createError({ statusCode: 403, statusMessage: 'Not from this site' })
    }
  }
  if (path.startsWith('/api/admin/auth/') || path === '/admin/sign-in') return

  if (await currentStaff(event)) return
  if (api) throw createError({ statusCode: 401, statusMessage: 'Please sign in' })
  return sendRedirect(event, `/admin/sign-in?next=${encodeURIComponent(path + url.search)}`, 302)
})
