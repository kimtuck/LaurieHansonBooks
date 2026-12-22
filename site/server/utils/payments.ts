import type { CaptureResult } from './orders'
import type { PayPal, PayPalCapture } from './paypal'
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
  if (result.changed) await deliverOutbox(store, config, { forId: { orderId } })
  return result
}

/** Capture an approved PayPal order and record it */
export async function captureAndSettle(store: Store, paypal: PayPal, paypalOrderId: string, orderId: string, config: SettleConfig) {
  const outcome = await paypal.captureOrder(paypalOrderId, orderId)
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
        await store.markOrderFailed(orderId, `capture ${outcome.reason}`)
        return `capture ${outcome.reason}`
      }
      return result?.status ?? 'no capture'
    }
    case 'PAYMENT.CAPTURE.COMPLETED':
    case 'PAYMENT.CAPTURE.PENDING':
    case 'PAYMENT.CAPTURE.DENIED':
    case 'PAYMENT.CAPTURE.DECLINED': {
      const result = await settleCapture(
        store,
        orderId,
        {
          captureId: String(resource.id),
          status: String(resource.status ?? event.event_type.split('.').at(-1)),
          amountCents: toCentsSafe(resource.amount?.value),
          currency: String(resource.amount?.currency_code ?? ''),
          feeCents: resource.seller_receivable_breakdown?.paypal_fee?.value ? toCentsSafe(resource.seller_receivable_breakdown.paypal_fee.value) : null,
        },
        config,
      )
      return result.status
    }
    case 'CHECKOUT.ORDER.VOIDED':
      return (await store.markOrderFailed(orderId, 'voided at PayPal')) ? 'failed' : 'nothing to do'
    default:
      // Refunds and reversals are recorded on the order in stage 4; the notification is kept meanwhile
      return 'kept'
  }
}

function toCentsSafe(value: unknown): number {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value ?? ''))
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0')) : -1
}

/**
 * The scheduled check (TECHNICAL_DESIGN §8): pending orders older than `minutes` are looked up at PayPal. A completed
 * capture is recorded; an approved order is captured; one never approved after a day is marked failed.
 */
export async function reconcilePending(store: Store, paypal: PayPal, config: SettleConfig, now = new Date(), minutes = 10): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  const add = (k: string) => (counts[k] = (counts[k] ?? 0) + 1)
  const orders = await store.listPendingOrders(new Date(now.getTime() - minutes * 60_000), 50)
  for (const order of orders) {
    try {
      const old = now.getTime() - new Date(order.createdAt).getTime() > 24 * 3600_000
      if (!order.paypalOrderId) {
        if (old && (await store.markOrderFailed(order.id, 'never sent to PayPal'))) add('failed')
        continue
      }
      const at = await paypal.getOrder(order.paypalOrderId)
      if (at.capture) add((await settleCapture(store, order.id, at.capture, config)).status)
      else if (at.status === 'APPROVED') add((await captureAndSettle(store, paypal, at.id, order.id, config)).result?.status ?? 'not captured')
      else if (at.status === 'VOIDED' || old) {
        if (await store.markOrderFailed(order.id, at.status === 'VOIDED' ? 'voided at PayPal' : 'not paid within a day')) add('failed')
      } else add('waiting')
    } catch (error) {
      add('error')
      console.error(`[reconcile] order ${order.id}:`, error instanceof Error ? error.message : error)
    }
  }
  return counts
}
