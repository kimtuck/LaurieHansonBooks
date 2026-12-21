import { MAX_EVENTS_BODY_BYTES } from '#shared/analytics/events'

/**
 * Analytics events from our own pages (docs/ANALYTICS.md, TECHNICAL_DESIGN §7).
 * Cheap refusals come first, because abuse of this address costs Netlify credits.
 * Replies `202 { accepted }`; the browser ignores the reply, and a failure here never affects the page.
 */
export default defineEventHandler(async (event) => {
  const headers = event.headers
  if (!isFromOurSite({ origin: headers.get('origin'), secFetchSite: headers.get('sec-fetch-site'), host: getRequestHost(event, { xForwardedHost: true }) })) {
    throw createError({ statusCode: 403, statusMessage: 'Not from this site' })
  }
  const declared = Number(headers.get('content-length') ?? 0)
  if (declared > MAX_EVENTS_BODY_BYTES) throw createError({ statusCode: 413, statusMessage: 'Too large' })

  setResponseStatus(event, 202)
  if (isBotRequest(headers.get('user-agent'))) return { accepted: 0 }

  const parsed = parseEventBatch(await readRawBody(event, 'utf8'))
  if (!parsed.ok) throw createError({ statusCode: parsed.status, statusMessage: parsed.reason.slice(0, 200) })

  const config = useRuntimeConfig(event)
  const rows = toEventRows(parsed.events, new Date(), config.siteEnv !== 'live')
  try {
    return { accepted: await useStore().insertEvents(rows) }
  } catch (error) {
    console.error('[events] not saved:', error instanceof Error ? error.message : error)
    throw createError({ statusCode: 503, statusMessage: 'Not saved' })
  }
})
