import { NO_STORE } from '#shared/cache'

/**
 * Site-wide response headers (TECHNICAL_DESIGN §1, §3):
 * - Error responses are never cached by Netlify, even on routes cached for a day.
 * - Until launch, search engines are asked not to index the new site.
 */
export default defineNitroPlugin((nitroApp) => {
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
