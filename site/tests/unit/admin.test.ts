import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryStore } from '../../server/utils/store'
import { createFakePayPal } from '../../server/utils/paypal'
import { KEPT, MAX_WEBHOOK_ATTEMPTS, processWebhook, replayWebhooks, type SettleConfig } from '../../server/utils/payments'
import type { PendingOrderInput } from '../../server/utils/orders'

/**
 * The back office on the memory store (the stand-in the end-to-end tests use), and refunds made in PayPal. The same
 * behaviour is checked against the real database in tests/db/back-office.test.ts.
 */

const TREASURE = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02'
const CARA = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e03'
const config: SettleConfig = { ownerEmail: 'owner@example.com', siteUrl: 'https://example.test', orderTokenKey: 'k' }
const laurie = { id: 'f0000000-0000-4000-8000-000000000001', name: 'Laurie' }

let store: ReturnType<typeof createMemoryStore>
let paypal: ReturnType<typeof createFakePayPal>
beforeEach(() => {
  store = createMemoryStore()
  paypal = createFakePayPal()
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

let n = 0
/** A paid order, captured through PayPal's notification */
async function paidOrder(items: PendingOrderInput['items'] = [{ editionId: TREASURE, dedication: 'For Emma' }, { editionId: CARA, dedication: '' }], name = 'A Buyer') {
  const id = `30000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
  const ship = { name: 'A Child', line1: '1 Main St', line2: null, city: 'Ramsey', state: 'MN', postal: '55303' }
  const r = await store.createPendingOrder({
    id, tokenHash: 'h'.repeat(63) + n, email: `buyer${n}@example.com`, name, phone: null, ship, marketingOptIn: false, visitId: null,
    source: null, medium: null, campaign: null, firstSource: null, firstMedium: null, firstCampaign: null, test: false, items, expectedTotalCents: null,
  })
  const { id: paypalOrderId } = await paypal.createOrder({
    orderId: id, invoiceId: 'x', booksCents: r.booksCents!, shippingCents: r.shippingCents!, taxCents: r.taxCents!, totalCents: r.totalCents!, items: [], ship, email: 'b@example.com',
  })
  await store.setPayPalOrderId(id, paypalOrderId)
  await processWebhook(store, paypal, { event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: paypalOrderId, purchase_units: [{ custom_id: id }] } }, config)
  const order = (await store.admin.getOrder(id))!
  return { id, order, captureId: order.payments[0]!.captureId, total: r.totalCents! }
}

const refundEvent = (captureId: string, refundId: string, cents: number, status = 'COMPLETED') => ({
  id: `WH-${refundId}`,
  event_type: 'PAYMENT.CAPTURE.REFUNDED',
  resource: {
    id: refundId,
    status,
    amount: { value: (cents / 100).toFixed(2), currency_code: 'USD' },
    links: [{ rel: 'up', href: `https://api.sandbox.paypal.com/v2/payments/captures/${captureId}` }],
  },
})

describe('the order list', () => {
  it('puts each order under the tabs its parcels are in, oldest first for work', async () => {
    const a = await paidOrder()
    const b = await paidOrder([{ editionId: TREASURE, dedication: '' }])
    const toSign = await store.admin.listOrders({ tab: 'to_sign' })
    expect(toSign.orders.map((o) => o.id)).toEqual([a.id, b.id])
    expect((await store.admin.listOrders({ tab: 'waiting' })).orders.map((o) => o.id)).toEqual([a.id])
    expect(toSign.orders[0]).toMatchObject({ copies: 2, dedications: 1, paymentStatus: 'paid' })
    expect(toSign.orders[0]!.shipments.map((s) => s.status)).toEqual(['to_sign', 'waiting_for_release'])
  })

  it('finds orders by number, name and email, and by dedication', async () => {
    const a = await paidOrder(undefined, 'Sam Searchable')
    await paidOrder([{ editionId: TREASURE, dedication: '' }])
    const ids = async (q: Parameters<typeof store.admin.listOrders>[0]) => (await store.admin.listOrders(q)).orders.map((o) => o.id)
    expect(await ids({ tab: 'all', q: 'searchable' })).toEqual([a.id])
    expect(await ids({ tab: 'all', q: a.order.label })).toEqual([a.id])
    expect(await ids({ tab: 'all', q: a.order.email })).toEqual([a.id])
    expect(await ids({ tab: 'all', dedication: true })).toEqual([a.id])
  })
})

describe('signing and shipping', () => {
  it('moves a parcel from "to sign" to shipped, emails the buyer and logs who did it', async () => {
    const o = await paidOrder()
    const parcel = o.order.shipments.find((s) => s.status === 'to_sign')!
    expect((await store.admin.signingSheet()).map((c) => c.dedication)).toEqual(['For Emma'])

    expect(await store.admin.setShipmentStatus([parcel.id], 'ready', laurie)).toBe(1)
    expect(await store.admin.signingSheet()).toEqual([])
    const r = await store.admin.markShipped([{ id: parcel.id, tracking: ' 9400 1 ' }], 'USPS', laurie)
    expect(r).toEqual({ shipped: [parcel.id], orders: [o.id] })

    const after = (await store.admin.getOrder(o.id))!
    expect(after.shipments.find((s) => s.id === parcel.id)).toMatchObject({ status: 'shipped', carrier: 'USPS', tracking: '9400 1' })
    expect(store.outbox.filter((m) => m.template === 'order_shipped')).toHaveLength(1)
    expect(after.log.map((e) => [e.actor, e.action])).toEqual([['Laurie', 'shipment_status'], ['Laurie', 'shipped']])
  })

  it("skips moves that aren't allowed, and parcels already shipped", async () => {
    const o = await paidOrder()
    const parcel = o.order.shipments.find((s) => s.status === 'to_sign')!
    const waiting = o.order.shipments.find((s) => s.status === 'waiting_for_release')!
    await store.admin.markShipped([{ id: parcel.id, tracking: '' }], 'Hand delivered', laurie)
    expect(await store.admin.setShipmentStatus([parcel.id], 'to_sign', laurie)).toBe(0)
    expect((await store.admin.markShipped([{ id: parcel.id, tracking: '' }, { id: waiting.id, tracking: '' }], 'USPS', laurie)).shipped).toEqual([])
    expect(store.outbox.filter((m) => m.template === 'order_shipped')).toHaveLength(1)
  })

  it('refuses to change a dedication once its copy has shipped, and the address once everything has', async () => {
    const o = await paidOrder([{ editionId: TREASURE, dedication: 'For Ema' }])
    const item = o.order.items[0]!
    expect(await store.admin.updateDedication(item.id, 'For Emma', laurie)).toBe(true)
    expect((await store.admin.getOrder(o.id))!.items[0]!.dedication).toBe('For Emma')
    await store.admin.markShipped([{ id: item.shipmentId!, tracking: '' }], 'USPS', laurie)
    expect(await store.admin.updateDedication(item.id, 'For Emmy', laurie)).toBe(false)
    expect(await store.admin.updateAddress(o.id, { ...o.order.ship, line1: '2 Main St' }, laurie)).toBe(false)
  })

  it('packing slips carry no prices', async () => {
    const o = await paidOrder()
    const [slip] = await store.admin.packingSlips([o.order.shipments[0]!.id])
    expect(JSON.stringify(slip)).not.toMatch(/cents/i)
    expect(slip!.items).toEqual([{ title: expect.any(String), dedication: 'For Emma' }])
  })
})

describe('everything ready to mail', () => {
  it('lists only signed, paid parcels, oldest order first', async () => {
    const first = await paidOrder()
    const second = await paidOrder()
    const unsigned = await paidOrder()
    const shipped = await paidOrder()
    const parcel = (o: Awaited<ReturnType<typeof paidOrder>>) => o.order.shipments.find((s) => s.status === 'to_sign')!.id
    // Signed in the opposite order to the orders: the list still follows the orders
    await store.admin.setShipmentStatus([parcel(second)], 'ready', laurie)
    await store.admin.setShipmentStatus([parcel(first)], 'ready', laurie)
    await store.admin.setShipmentStatus([parcel(shipped)], 'ready', laurie)
    await store.admin.markShipped([{ id: parcel(shipped), tracking: '' }], 'USPS', laurie)
    const ready = await store.admin.readyShipmentIds()
    expect(ready.indexOf(parcel(first))).toBeGreaterThanOrEqual(0)
    expect(ready.indexOf(parcel(first))).toBeLessThan(ready.indexOf(parcel(second)))
    expect(ready).not.toContain(parcel(unsigned))
    expect(ready).not.toContain(parcel(shipped))
    // And they print as slips with the books, dedications and address
    const slips = await store.admin.packingSlips(ready)
    expect(slips.find((s) => s.shipmentId === parcel(first))).toMatchObject({ ship: { line1: expect.any(String), postal: expect.any(String) }, items: [{ dedication: 'For Emma' }] })
  })
})

describe('prices', () => {
  it("putting a pre-order on sale releases the parcels waiting only for it", async () => {
    const o = await paidOrder()
    const sheet = await store.admin.priceSheet()
    const cara = sheet.editions.find((e) => e.id === CARA)!
    expect(cara.availability).toBe('preorder')
    const r = await store.admin.updateEdition(CARA, { priceCents: 1595, preorderPriceCents: null, listPriceCents: null, availability: 'available' }, laurie)
    expect(r).toEqual({ bookSlug: cara.bookSlug, released: 1 })
    expect((await store.admin.getOrder(o.id))!.shipments.map((s) => s.status)).toEqual(['to_sign', 'to_sign'])
    // The shop sees the new price
    expect((await store.loadPricing()).editions.find((e) => e.id === CARA)).toMatchObject({ availability: 'available', priceCents: 1595 })
  })

  it('changes the shipping charge the shop uses', async () => {
    await store.admin.updateShipping(450, 150, laurie)
    expect((await store.loadPricing()).shipping).toEqual({ baseCents: 450, perBookCents: 150 })
  })
})

describe('refunds made in PayPal (EM-03)', () => {
  it('records a full refund once, cancels unshipped parcels and emails the buyer', async () => {
    const o = await paidOrder()
    expect(await processWebhook(store, paypal, refundEvent(o.captureId, 'R1', o.total), config)).toBe('refund recorded')
    expect(await processWebhook(store, paypal, refundEvent(o.captureId, 'R1', o.total), config)).toBe('refund already')
    const after = (await store.admin.getOrder(o.id))!
    expect(after.paymentStatus).toBe('refunded')
    expect(after.shipments.map((s) => s.status)).toEqual(['cancelled', 'cancelled'])
    expect(store.outbox.filter((m) => m.template === 'order_refunded').map((m) => m.status)).toEqual(['sent'])
    expect(after.log).toContainEqual(expect.objectContaining({ actor: 'PayPal', action: 'refunded' }))
  })

  it('a part refund keeps the parcels', async () => {
    const o = await paidOrder()
    await processWebhook(store, paypal, refundEvent(o.captureId, 'R2', 500), config)
    const after = (await store.admin.getOrder(o.id))!
    expect(after.paymentStatus).toBe('partly_refunded')
    expect(after.shipments.map((s) => s.status)).toEqual(['to_sign', 'waiting_for_release'])
  })

  it("ignores refunds of payments that aren't ours, and keeps ones it can't read", async () => {
    expect(await processWebhook(store, paypal, refundEvent('UNKNOWN', 'R3', 500), config)).toBe('not ours')
    expect(await processWebhook(store, paypal, { event_type: 'PAYMENT.CAPTURE.REFUNDED', resource: { id: 'R4' } }, config)).toBe(KEPT)
  })
})

describe('notifications that were saved but not finished', () => {
  it('are processed again by the scheduled check', async () => {
    const o = await paidOrder()
    const event = refundEvent(o.captureId, 'R5', o.total)
    await store.saveWebhookEvent({ id: event.id, type: event.event_type, resourceId: 'R5', payload: event })
    const later = new Date(Date.now() + 10 * 60_000)
    expect(await replayWebhooks(store, paypal, config, later)).toEqual({ processed: 1 })
    expect((await store.admin.getOrder(o.id))!.paymentStatus).toBe('refunded')
    expect(await replayWebhooks(store, paypal, config, later)).toEqual({})
  })

  it('wait a few minutes for the delivery still running, and stop after too many tries', async () => {
    await store.saveWebhookEvent({ id: 'WH-x', type: 'PAYMENT.CAPTURE.REFUNDED', resourceId: null, payload: { event_type: 'PAYMENT.CAPTURE.REFUNDED', resource: {} } })
    expect(await replayWebhooks(store, paypal, config, new Date())).toEqual({})
    const later = new Date(Date.now() + 10 * 60_000)
    expect(await replayWebhooks(store, paypal, config, later)).toEqual({ kept: 1 })
    await store.markWebhookEvent('WH-x', MAX_WEBHOOK_ATTEMPTS, 'gave up')
    expect(await replayWebhooks(store, paypal, config, later)).toEqual({})
  })
})

describe('tracking numbers sent to PayPal', () => {
  it('goes with the PayPal order and capture, for carriers PayPal knows', async () => {
    const { sendTrackingToPayPal } = await import('../../server/utils/payments')
    const o = await paidOrder()
    const parcel = o.order.shipments.find((s) => s.status === 'to_sign')!
    await store.admin.markShipped([{ id: parcel.id, tracking: '9400 1' }], 'USPS', laurie)
    expect(await sendTrackingToPayPal(store, paypal, [{ id: parcel.id, tracking: '9400 1' }], 'USPS')).toBe(1)
    expect(paypal.tracking).toEqual([{ paypalOrderId: o.order.paypalOrderId, captureId: o.captureId, trackingNumber: '9400 1', carrier: 'USPS' }])
    expect(await sendTrackingToPayPal(store, paypal, [{ id: parcel.id, tracking: 'x' }], 'Hand delivered')).toBe(0)
    expect(await sendTrackingToPayPal(store, paypal, [{ id: parcel.id, tracking: '' }], 'USPS')).toBe(0)
  })

  it("logs a refusal without failing", async () => {
    const { sendTrackingToPayPal } = await import('../../server/utils/payments')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const o = await paidOrder()
    const parcel = o.order.shipments[0]!
    paypal.orders.clear()
    expect(await sendTrackingToPayPal(store, paypal, [{ id: parcel.id, tracking: '9400' }], 'USPS')).toBe(0)
    expect(console.warn).toHaveBeenCalled()
  })
})
