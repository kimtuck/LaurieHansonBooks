import { NO_STORE } from '#shared/cache'

/**
 * Site-wide request and response rules (TECHNICAL_DESIGN §1, §3):
 * - Cached pages are produced without the address's query. One copy serves every link, and Nuxt writes the address into
 *   the page, so the next visitor would otherwise get the first one's tags and click IDs in their address bar.
 * - Error responses are never cached by Netlify, even on routes cached for a day.
 * - Until launch, search engines are asked not to index the new site.
 */
export default defineNitroPlugin((nitroApp) => {
  // Wraps the whole server: h3 copies the address before its first hook, so a change made in a hook is lost
  const handle = nitroApp.h3App.handler
  nitroApp.h3App.handler = Object.assign((event: Parameters<typeof handle>[0]) => {
    const query = event.path.indexOf('?')
    if (query >= 0 && getRouteRules(event).isr) {
      event._path = event.node.req.url = event.path.slice(0, query)
    }
    return handle(event)
  }, handle)

  const markNoStore = (event: Parameters<typeof setResponseHeader>[0]) => {
    setResponseHeader(event, 'Netlify-CDN-Cache-Control', NO_STORE)
    setResponseHeader(event, 'Cache-Control', NO_STORE)
  }

  // Runs before Nitro's and Nuxt's error handlers write the response
  nitroApp.hooks.hook('error', (_error, { event }) => {
    if (event && !event.handled) markNoStore(event)
  })

  nitroApp.hooks.hook('render:response', (response, { event }) => {
    if ((response.statusCode ?? 200) >= 400) {
      response.headers = { ...response.headers, 'netlify-cdn-cache-control': NO_STORE, 'cache-control': NO_STORE }
      markNoStore(event)
    }
  })

  nitroApp.hooks.hook('request', (event) => {
    if (!useRuntimeConfig(event).public.siteIndexable) setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  })
})
