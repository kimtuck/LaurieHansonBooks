import type { CaptureResult } from './orders'
import { toCents, type PayPal, type PayPalCapture } from './paypal'
import type { Store } from './store'
import { deliverOutbox, type EmailConfig } from './email'

/**
 * Turning PayPal's answers into order records (TECHNICAL_DESIGN §5). The browser's route, PayPal's notifications and
 * the scheduled check all come through here, in any order and any number of times; `record_capture` makes each
 * change happen once.
 */

export interface SettleConfig extends EmailConfig {
  ownerEmail: string | null
}

/** Record a capture. When it is the one that marks the order paid, the order's emails go straight away. */
export async function settleCapture(store: Store, orderId: string, capture: PayPalCapture, config: SettleConfig): Promise<CaptureResult> {
  const result = await store.recordCapture({ orderId, ...capture, ownerEmail: config.ownerEmail })
  if (result.status === 'mismatch') {
    // Money arrived that doesn't match the order: never marked paid, and the maintainer must look (Sentry, stage 5)
    console.error(`[payments] capture ${capture.captureId} for order ${orderId} doesn't match its total: ${capture.amountCents} ${capture.currency}`)
  }
  if (result.status === 'not_found') console.error(`[payments] capture ${capture.captureId} names an unknown order ${orderId}`)
  if (['DECLINED', 'DENIED', 'FAILED'].includes(capture.status)) await store.markOrderFailed(orderId, `capture ${capture.status.toLowerCase()}`)
  // Paid: the buyer's confirmation and the owner's alert. Mismatch: the owner's note that the order needs checking
  if (result.changed || result.status === 'mismatch') await deliverOutbox(store, config, { forId: { orderId } })
  return result
}

/** Capture an approved PayPal order and record it */
export async function captureAndSettle(store: Store, paypal: PayPal, paypalOrderId: string, orderId: string, config: SettleConfig) {
  const outcome = await paypal.captureOrder(paypalOrderId)
  if (!outcome.ok) return { outcome, result: null }
  const capture = outcome.order.capture
  const result = capture ? await settleCapture(store, orderId, capture, config) : null
  return { outcome, result, capture }
}

type Resource = Record<string, any>

/** The order a notification is about: always from `custom_id`, which only our server sets */
const ourOrderId = (resource: Resource): string | null => {
  const id = resource.custom_id ?? resource.purchase_units?.[0]?.custom_id
  return typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? id : null
}

/**
 * Process one verified notification. Throws when it should be tried again, so the route replies with an error
 * and PayPal sends it once more.
 */
export async function processWebhook(store: Store, paypal: PayPal, event: { event_type: string; resource: Resource }, config: SettleConfig): Promise<string> {
  const resource = event.resource ?? {}
  const orderId = ourOrderId(resource)
  if (!orderId) return 'not ours'
  switch (event.event_type) {
    case 'CHECKOUT.ORDER.APPROVED': {
      // The buyer approved and may have closed the page before our capture: capture now
      const order = await store.getOrder(orderId)
      if (!order || order.paymentStatus === 'paid') return 'nothing to do'
      const { outcome, result } = await captureAndSettle(store, paypal, String(resource.id), orderId, config)
      if (!outcome.ok) {
        if (outcome.reason === 'other') throw new Error(`capture failed: ${outcome.message}`)
        // Declined or no longer approved: usually the buyer's own capture was just refused, and PayPal's window has
        // reopened for them to choose another way to pay. The order stays pending; the scheduled check gives up on
        // it after a day if nothing is paid
        console.info(`[webhook] capture of ${String(resource.id)} for order ${orderId} not made: ${outcome.message}`)
        return `capture ${outcome.reason}`
      }
      return result?.status ?? 'no capture'
    }
    case 'PAYMENT.CAPTURE.COMPLETED':
    case 'PAYMENT.CAPTURE.PENDING':
    case 'PAYMENT.CAPTURE.DENIED':
    case 'PAYMENT.CAPTURE.DECLINED': {
      const amountCents = centsOrNull(resource.amount?.value)
      // A capture notification without an amount can't be checked against the order; keep it for a person to look at
      if (amountCents === null) return KEPT
      const result = await settleCapture(
        store,
        orderId,
        {
          captureId: String(resource.id),
          status: String(resource.status ?? event.event_type.split('.').at(-1)),
          amountCents,
          currency: String(resource.amount?.currency_code ?? ''),
          feeCents: centsOrNull(resource.seller_receivable_breakdown?.paypal_fee?.value),
        },
        config,
      )
      return result.status
    }
    case 'CHECKOUT.ORDER.VOIDED':
      return (await store.markOrderFailed(orderId, 'voided at PayPal')) ? 'failed' : 'nothing to do'
    default:
      // Refunds, reversals and anything else are applied to orders in stage 4. Until then the notification stays
      // unprocessed in webhook_events, so stage 4 can replay it from its saved payload
      return KEPT
  }
}

/** What processWebhook returns for a notification it saved but didn't act on: left unprocessed, for later */
export const KEPT = 'kept for later'

function centsOrNull(value: unknown): number | null {
  if (value === undefined || value === null) return null
  try {
    return toCents(String(value))
  } catch {
    return null
  }
}

/**
 * The scheduled check (TECHNICAL_DESIGN §8): pending orders older than `minutes` are looked up at PayPal. A completed
 * capture is recorded; an approved order is captured; one never approved after a day is marked failed; a capture
 * PayPal is still holding after a week is set aside for the owner.
 */
export async function reconcilePending(
  store: Store,
  paypal: PayPal,
  config: SettleConfig,
  now = new Date(),
  options: { minutes?: number; limit?: number } = {},
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  const add = (k: string) => (counts[k] = (counts[k] ?? 0) + 1)
  // A few per run keeps each run well inside the function's time limit; every step is safe to repeat
  const orders = await store.listPendingOrders(new Date(now.getTime() - (options.minutes ?? 10) * 60_000), options.limit ?? 10)
  for (const order of orders) {
    try {
      const age = now.getTime() - new Date(order.createdAt).getTime()
      const old = age > 24 * 3600_000
      if (!order.paypalOrderId) {
        if (old && (await store.markOrderFailed(order.id, 'never sent to PayPal'))) add('failed')
        continue
      }
      const at = await paypal.getOrder(order.paypalOrderId)
      if (!at.capture && old) {
        // A day without a payment, whatever PayPal's status (approved but declined every time, say)
        if (await store.markOrderFailed(order.id, at.status === 'VOIDED' ? 'voided at PayPal' : 'not paid within a day')) add('failed')
      } else if (at.capture && at.capture.status !== 'COMPLETED' && age > 7 * 24 * 3600_000) {
        // Held by PayPal for a week: set aside for the owner, so it stops taking a place in every run
        if (await store.markOrderForReview(order.id, `capture ${at.capture.status.toLowerCase()} for a week`, config.ownerEmail)) add('needs_review')
      } else if (at.capture) add((await settleCapture(store, order.id, at.capture, config)).status)
      else if (at.status === 'APPROVED') add((await captureAndSettle(store, paypal, at.id, order.id, config)).result?.status ?? 'not captured')
      else if (at.status === 'VOIDED') {
        if (await store.markOrderFailed(order.id, 'voided at PayPal')) add('failed')
      } else add('waiting')
    } catch (error) {
      add('error')
      console.error(`[reconcile] order ${order.id}:`, error instanceof Error ? error.message : error)
    }
  }
  return counts
}
