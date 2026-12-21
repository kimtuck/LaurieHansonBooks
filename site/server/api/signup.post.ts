import { MAX_SIGNUP_BODY_BYTES, parseSignup } from '#shared/signup'

/**
 * Email signups (PRD WEB-05, NEW-02, MKT-01). The signup is saved first, then added to MailerLite; if MailerLite is
 * down or not configured yet, the saved signup is added later, so nothing is lost.
 *
 * The form's script sends JSON and gets `201 { ok }` or `400 { message }`. Without JavaScript the browser posts the
 * form itself and is sent on to /signed-up.
 */
export default defineEventHandler(async (event) => {
  const headers = event.headers
  if (!isFromOurSite({ origin: headers.get('origin'), secFetchSite: headers.get('sec-fetch-site'), host: getRequestHost(event, { xForwardedHost: true }) })) {
    throw createError({ statusCode: 403, statusMessage: 'Not from this site' })
  }
  if (Number(headers.get('content-length') ?? 0) > MAX_SIGNUP_BODY_BYTES) throw createError({ statusCode: 413, statusMessage: 'Too large' })
  const plainForm = (headers.get('content-type') ?? '').startsWith('application/x-www-form-urlencoded')
  const done = () => {
    if (plainForm) return sendRedirect(event, '/signed-up', 303)
    setResponseStatus(event, 201)
    return { ok: true }
  }

  const parsed = parseSignup(await readBody(event).catch(() => null))
  if (!parsed.ok) {
    if (plainForm) throw createError({ statusCode: 400, statusMessage: 'Please go back and check your email address.' })
    setResponseStatus(event, 400)
    return { ok: false, message: parsed.message }
  }
  const { email, interest, page, website, source, medium, campaign } = parsed.signup
  // A filled-in hidden field, or a known bot: thank it and keep nothing
  if (website || isBotRequest(headers.get('user-agent'))) return done()

  const config = useRuntimeConfig(event)
  const store = useStore()
  let saved
  try {
    saved = await store.saveSignup({
      email,
      interest,
      page,
      source: source ?? null,
      medium: medium ?? null,
      campaign: campaign ?? null,
      test: config.siteEnv !== 'live',
    })
  } catch (error) {
    console.error('[signup] not saved:', error instanceof Error ? error.message : error)
    throw createError({ statusCode: 503, statusMessage: "Sorry, we couldn't sign you up just now. Please try again in a few minutes." })
  }

  // Without a key (a developer's machine, or before MailerLite is set up) the signup simply waits
  if (!saved.synced && config.mailerliteApiKey) {
    const result = await addSubscriber({ apiKey: config.mailerliteApiKey, groups: config.mailerliteGroups }, email, interest)
    const attempts = result.ok || result.retry ? saved.attempts + 1 : MAX_SYNC_ATTEMPTS
    if (!result.ok) console.error('[signup] not added to MailerLite yet:', result.error)
    await store.recordSignupSync(saved.id, attempts, result.ok ? null : result.error).catch((error) => {
      console.error('[signup] sync not recorded:', error instanceof Error ? error.message : error)
    })
  }
  return done()
})
