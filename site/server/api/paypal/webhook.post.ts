/**
 * PayPal's notifications (CHK-12; TECHNICAL_DESIGN §5). Verified with PayPal before anything else, saved once, and
 * processed until it succeeds: an error reply makes PayPal send it again, for about 3 days.
 */
export default defineEventHandler(async (event) => {
  const raw = (await readRawBody(event, 'utf8')) ?? ''
  if (raw.length > 64 * 1024) throw createError({ statusCode: 413, statusMessage: 'Too large' })
  const paypal = usePayPal()
  let verified = false
  try {
    verified = await paypal.verifyWebhook(event.headers, raw)
  } catch (error) {
    console.error('[webhook] not verified:', error instanceof Error ? error.message : error)
    throw createError({ statusCode: 503, statusMessage: 'Try again' })
  }
  if (!verified) throw createError({ statusCode: 400, statusMessage: 'Not verified' })

  const body = JSON.parse(raw) as { id: string; event_type: string; resource: Record<string, any> }
  const store = useStore()
  const saved = await store.saveWebhookEvent({ id: body.id, type: body.event_type, resourceId: body.resource?.id ?? null, payload: body })
  if (saved.processed) return { ok: true, result: 'already processed' }
  const attempts = saved.attempts + 1
  try {
    const result = await processWebhook(store, paypal, body, emailConfig(event))
    // A kept notification stays unprocessed (with a note), so it can be replayed once the code acts on it
    await store.markWebhookEvent(body.id, attempts, result === KEPT ? 'kept: not acted on yet' : null)
    return { ok: true, result }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`[webhook] ${body.event_type} ${body.id} not processed:`, message)
    await store.markWebhookEvent(body.id, attempts, message).catch(() => {})
    throw createError({ statusCode: 500, statusMessage: 'Not processed' })
  }
})
