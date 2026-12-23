import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryStore } from '../../server/utils/store'
import { createFakePayPal, FAKE_DECLINE_NAME, FAKE_PENDING_NAME } from '../../server/utils/paypal'
import { KEPT, processWebhook, reconcilePending, settleCapture, type SettleConfig } from '../../server/utils/payments'
import type { PendingOrderInput } from '../../server/utils/orders'

/**
 * The ways a payment reaches our records (CHK-12; TECHNICAL_DESIGN §5): the browser's capture, PayPal's
 * notifications and the scheduled check, in any order, each counted once.
 */

const KARMA = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e01'
const CARA = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e03'
const config: SettleConfig = { ownerEmail: 'owner@example.com', siteUrl: 'https://example.test', orderTokenKey: 'k' }

let store: ReturnType<typeof createMemoryStore>
let paypal: ReturnType<typeof createFakePayPal>
beforeEach(() => {
  store = createMemoryStore()
  paypal = createFakePayPal()
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

let n = 0
async function pendingOrder(overrides: Partial<PendingOrderInput> = {}) {
  const id = `20000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
  const input: PendingOrderInput = {
    id,
    tokenHash: 'h'.repeat(63) + n,
    email: 'buyer@example.com',
    name: 'A Buyer',
    phone: null,
    ship: { name: 'A Child', line1: '1 Main St', line2: null, city: 'Ramsey', state: 'MN', postal: '55303' },
    marketingOptIn: false,
    visitId: null,
    source: null,
    medium: null,
    campaign: null,
    firstSource: null,
    firstMedium: null,
    firstCampaign: null,
    test: true,
    items: [{ editionId: KARMA, dedication: 'For Emma' }, { editionId: CARA, dedication: '' }],
    expectedTotalCents: null,
    ...overrides,
  }
  const r = await store.createPendingOrder(input)
  const { id: paypalOrderId } = await paypal.createOrder({
    orderId: id, invoiceId: 'x', booksCents: r.booksCents!, shippingCents: r.shippingCents!, taxCents: r.taxCents!, totalCents: r.totalCents!, items: [], ship: input.ship, email: input.email,
  })
  await store.setPayPalOrderId(id, paypalOrderId)
  return { id, paypalOrderId, total: r.totalCents! }
}

const approved = (paypalOrderId: string, orderId: string) => ({ event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: paypalOrderId, purchase_units: [{ custom_id: orderId }] } })
const completed = (captureId: string, orderId: string, cents: number) => ({
  event_type: 'PAYMENT.CAPTURE.COMPLETED',
  resource: { id: captureId, status: 'COMPLETED', custom_id: orderId, amount: { value: (cents / 100).toFixed(2), currency_code: 'USD' } },
})

describe('when the buyer closes the page straight after approving', () => {
  it("PayPal's notification captures the payment and records the order once", async () => {
    const o = await pendingOrder()
    expect(await processWebhook(store, paypal, approved(o.paypalOrderId, o.id), config)).toBe('paid')

    const capture = paypal.orders.get(o.paypalOrderId)!.capture!
    // Then the capture notification, twice
    expect(await processWebhook(store, paypal, completed(capture.captureId, o.id, o.total), config)).toBe('already_paid')
    expect(await processWebhook(store, paypal, completed(capture.captureId, o.id, o.total), config)).toBe('already_paid')

    const order = (await store.getOrderDetail({ id: o.id }))!
    expect(order.paymentStatus).toBe('paid')
    expect(order.shipments.map((s) => s.status)).toEqual(['to_sign', 'waiting_for_release'])
    expect(store.payments).toHaveLength(1)
    expect(store.outbox.map((m) => [m.template, m.status])).toEqual([
      ['order_confirmation', 'sent'],
      ['owner_order_alert', 'sent'],
    ])
  })
})

describe('settleCapture', () => {
  it('never marks paid when the amount differs from the order', async () => {
    const o = await pendingOrder()
    const r = await settleCapture(store, o.id, { captureId: 'C1', status: 'COMPLETED', amountCents: o.total - 1, currency: 'USD', feeCents: null }, config)
    expect(r.status).toBe('mismatch')
    expect((await store.getOrder(o.id))!.paymentStatus).toBe('needs_review')
    // No receipt and nothing to ship: only the owner hears, straight away
    expect(store.outbox.map((m) => [m.template, m.status])).toEqual([['owner_payment_review', 'sent']])
  })

  it('marks a declined capture failed', async () => {
    const o = await pendingOrder()
    await settleCapture(store, o.id, { captureId: 'C2', status: 'DECLINED', amountCents: o.total, currency: 'USD', feeCents: null }, config)
    expect((await store.getOrder(o.id))!.paymentStatus).toBe('failed')
  })
})

describe('processWebhook', () => {
  it('ignores anything without one of our order IDs', async () => {
    expect(await processWebhook(store, paypal, { event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { custom_id: 'someone else' } }, config)).toBe('not ours')
  })

  it('marks a voided order failed', async () => {
    const o = await pendingOrder()
    expect(await processWebhook(store, paypal, { event_type: 'CHECKOUT.ORDER.VOIDED', resource: { id: o.paypalOrderId, purchase_units: [{ custom_id: o.id }] } }, config)).toBe('failed')
  })

  it('keeps refunds, and a capture without an amount, for later instead of acting on them', async () => {
    const o = await pendingOrder()
    expect(await processWebhook(store, paypal, { event_type: 'PAYMENT.CAPTURE.REFUNDED', resource: { id: 'R1', custom_id: o.id } }, config)).toBe(KEPT)
    expect(await processWebhook(store, paypal, { event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: 'C9', status: 'COMPLETED', custom_id: o.id } }, config)).toBe(KEPT)
    expect(await processWebhook(store, paypal, { event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: 'C9', status: 'COMPLETED', custom_id: o.id, amount: { value: 'abc' } } }, config)).toBe(KEPT)
    expect(store.payments).toHaveLength(0)
    expect((await store.getOrder(o.id))!.paymentStatus).toBe('pending')
  })

  it('leaves a refused card pending, as the buyer may be choosing another way to pay; a day later it has failed', async () => {
    const o = await pendingOrder({ ship: { name: FAKE_DECLINE_NAME, line1: '1', line2: null, city: 'X', state: 'MN', postal: '55303' } })
    expect(await processWebhook(store, paypal, approved(o.paypalOrderId, o.id), config)).toBe('capture declined')
    expect((await store.getOrder(o.id))!.paymentStatus).toBe('pending')

    const tomorrow = new Date(Date.now() + 25 * 3600_000)
    expect(await reconcilePending(store, paypal, config, tomorrow)).toEqual({ failed: 1 })
    expect((await store.getOrder(o.id))!.paymentStatus).toBe('failed')
  })
})

describe('reconcilePending (the scheduled check)', () => {
  it('captures approved orders that no notification settled, and gives up on old ones never sent to PayPal', async () => {
    const o = await pendingOrder()
    const stuck = `30000000-0000-4000-8000-000000000001`
    await store.createPendingOrder({ ...(await (async () => ({}))()), id: stuck, tokenHash: 's'.repeat(64), email: 'b@example.com', name: 'B', phone: null, ship: { name: 'B', line1: '1', line2: null, city: 'X', state: 'MN', postal: '55303' }, marketingOptIn: false, visitId: null, source: null, medium: null, campaign: null, firstSource: null, firstMedium: null, firstCampaign: null, test: true, items: [{ editionId: KARMA, dedication: '' }], expectedTotalCents: null })

    const soon = new Date(Date.now() + 15 * 60_000)
    expect(await reconcilePending(store, paypal, config, soon)).toEqual({ paid: 1 })
    expect((await store.getOrder(o.id))!.paymentStatus).toBe('paid')

    const tomorrow = new Date(Date.now() + 25 * 3600_000)
    expect(await reconcilePending(store, paypal, config, tomorrow)).toEqual({ failed: 1 })
    expect((await store.getOrder(stuck))!.paymentStatus).toBe('failed')
  })

  it('sets aside a payment PayPal is still holding after a week, and tells the owner once', async () => {
    const o = await pendingOrder({ ship: { name: FAKE_PENDING_NAME, line1: '1', line2: null, city: 'X', state: 'MN', postal: '55303' } })
    await paypal.captureOrder(o.paypalOrderId)
    const soon = new Date(Date.now() + 15 * 60_000)
    expect(await reconcilePending(store, paypal, config, soon)).toEqual({ not_completed: 1 })
    expect((await store.getOrder(o.id))!.paymentStatus).toBe('pending')

    const nextWeek = new Date(Date.now() + 8 * 24 * 3600_000)
    expect(await reconcilePending(store, paypal, config, nextWeek)).toEqual({ needs_review: 1 })
    expect(await reconcilePending(store, paypal, config, nextWeek)).toEqual({})
    expect((await store.getOrder(o.id))!.paymentStatus).toBe('needs_review')
    expect(store.outbox.map((m) => m.template)).toEqual(['owner_payment_review'])
  })
})
