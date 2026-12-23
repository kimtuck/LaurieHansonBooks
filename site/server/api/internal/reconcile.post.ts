import { timingSafeEqual } from 'node:crypto'
import { MAX_SYNC_ATTEMPTS } from '../../utils/mailerlite'

/**
 * The every-15-minutes job (TECHNICAL_DESIGN §8), called by netlify/functions/check-payments.mts with the internal
 * secret: settles pending payments with PayPal, retries emails, and adds waiting signups to MailerLite.
 */
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const given = Buffer.from(event.headers.get('x-internal-secret') ?? '')
  const wanted = Buffer.from(config.internalSecret || '')
  if (!wanted.length || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  const store = useStore()
  const settle = emailConfig(event)
  const paypal = usePayPal()
  const payments = await reconcilePending(store, paypal, settle)
  const notifications = await replayWebhooks(store, paypal, settle)
  // Small batches keep a run within the function's time limit; the next run, 15 minutes later, picks up the rest
  const emails = await deliverOutbox(store, settle, { limit: 20 })

  let signups = 0
  if (config.mailerliteApiKey) {
    for (const s of await store.unsyncedSignups(MAX_SYNC_ATTEMPTS, 10)) {
      const result = await addSubscriber({ apiKey: config.mailerliteApiKey, groups: config.mailerliteGroups }, s.email, s.interest)
      await store.recordSignupSync(s.id, result.ok || result.retry ? s.attempts + 1 : MAX_SYNC_ATTEMPTS, result.ok ? null : result.error)
      if (result.ok) signups++
    }
  }
  return { payments, notifications, emails, signups }
})
