import { MAX_CONTACT_BODY_BYTES, parseContact } from '#shared/contact'

/**
 * Messages from the contact and libraries pages (PG-04, LIB-03, EM-05). Saved first, then emailed to the owner, so an
 * email outage loses nothing; no personal email address is published. Spam protection: our own pages only, a hidden
 * field bots fill in, and known bots dropped.
 *
 * The form's script sends JSON and gets `201 { ok }` or `400 { fields }`. Without JavaScript the browser posts the
 * form and is sent on to /contact?sent=1.
 */
export default defineEventHandler(async (event) => {
  const headers = event.headers
  if (!isFromOurSite({ origin: headers.get('origin'), secFetchSite: headers.get('sec-fetch-site'), host: getRequestHost(event, { xForwardedHost: true }) })) {
    throw createError({ statusCode: 403, statusMessage: 'Not from this site' })
  }
  if (Number(headers.get('content-length') ?? 0) > MAX_CONTACT_BODY_BYTES) throw createError({ statusCode: 413, statusMessage: 'Too large' })
  const plainForm = (headers.get('content-type') ?? '').startsWith('application/x-www-form-urlencoded')
  const parsed = parseContact(await readBody(event).catch(() => null))
  const done = (page: string) => {
    if (plainForm) return sendRedirect(event, `${page}?sent=1`, 303)
    setResponseStatus(event, 201)
    return { ok: true }
  }
  if (!parsed.ok) {
    if (plainForm) throw createError({ statusCode: 400, statusMessage: 'Please go back and check the form: ' + Object.values(parsed.fields).join(' ') })
    setResponseStatus(event, 400)
    return { ok: false, fields: parsed.fields }
  }
  const { website, ...contact } = parsed.contact
  const page = contact.page.startsWith('/libraries') ? '/libraries-and-schools' : '/contact'
  if (website || isBotRequest(headers.get('user-agent'))) return done(page)

  const store = useStore()
  const settings = emailConfig(event)
  let saved
  try {
    saved = await store.saveInquiry({ ...contact, test: useRuntimeConfig(event).siteEnv !== 'live' }, settings.ownerEmail)
  } catch (error) {
    console.error('[contact] not saved:', error instanceof Error ? error.message : error)
    throw createError({ statusCode: 503, statusMessage: "Sorry, we couldn't send your message just now. Please try again in a few minutes." })
  }
  await deliverOutbox(store, settings, { forId: { inquiryId: saved.id } })
  return done(page)
})
