import { describe, expect, it } from 'vitest'
import { createFakePayPal, createPayPal, orderBody, readOrder, selectPayPal, toCents, toValue, PayPalConfigError, type CreateOrderInput } from '../../server/utils/paypal'

/** PayPal's REST API without the SDK (TECHNICAL_DESIGN §5), and the rule that the fake never runs where money is real (SEC-08). */

const input: CreateOrderInput = {
  orderId: '11111111-1111-4111-8111-111111111111',
  invoiceId: 'LH-1001',
  booksCents: 2095,
  shippingCents: 500,
  taxCents: 178,
  totalCents: 2773,
  items: [
    { name: "Good Girl, Karma, signed", sku: 'k', quantity: 1, unitCents: 500, digital: false },
    { name: 'Cara Nose It All, signed (pre-order)', sku: 'c', quantity: 1, unitCents: 1595, digital: false },
  ],
  ship: { name: 'A Child', line1: '1 Main St', line2: null, city: 'Ramsey', state: 'MN', postal: '55303' },
  email: 'buyer@example.com',
}

describe('amounts', () => {
  it('turn cents into PayPal values and back exactly', () => {
    expect(toValue(2773)).toBe('27.73')
    expect(toValue(5)).toBe('0.05')
    expect(toCents('27.73')).toBe(2773)
    expect(toCents('15.9')).toBe(1590)
    expect(toCents('4')).toBe(400)
    expect(() => toCents('1,000.00')).toThrow()
  })
})

describe('orderBody', () => {
  it('carries our IDs, our address, and a breakdown that adds up', () => {
    const body = orderBody(input)
    const unit = body.purchase_units[0]!
    expect(unit.custom_id).toBe(input.orderId)
    expect(unit.invoice_id).toBe('LH-1001')
    expect(unit.amount).toEqual({ currency_code: 'USD', value: '27.73', breakdown: { item_total: { currency_code: 'USD', value: '20.95' }, shipping: { currency_code: 'USD', value: '5.00' }, tax_total: { currency_code: 'USD', value: '1.78' } } })
    const items = unit.items.reduce((n, i) => n + toCents(i.unit_amount.value) * Number(i.quantity), 0)
    expect(items).toBe(input.booksCents)
    expect(unit.shipping.address).toEqual({ address_line_1: '1 Main St', admin_area_2: 'Ramsey', admin_area_1: 'MN', postal_code: '55303', country_code: 'US' })
    expect(body.application_context.shipping_preference).toBe('SET_PROVIDED_ADDRESS')
  })
})

describe('readOrder', () => {
  it('reads the capture, its fee, and our order ID', () => {
    const o = readOrder({
      id: 'PP1',
      status: 'COMPLETED',
      purchase_units: [{ custom_id: 'ours', payments: { captures: [{ id: 'CAP1', status: 'COMPLETED', amount: { value: '27.73', currency_code: 'USD' }, seller_receivable_breakdown: { paypal_fee: { value: '1.46' } } }] } }],
    })
    expect(o).toEqual({ id: 'PP1', status: 'COMPLETED', customId: 'ours', capture: { captureId: 'CAP1', status: 'COMPLETED', amountCents: 2773, currency: 'USD', feeCents: 146 } })
  })
})

describe('the real client', () => {
  const recorder = () => {
    const calls: { url: string; init: RequestInit }[] = []
    const replies: Response[] = []
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      if (url.endsWith('/v1/oauth2/token')) return Response.json({ access_token: 'T', expires_in: 3600 })
      return replies.shift() ?? Response.json({})
    }) as typeof fetch
    return { calls, replies, fetcher }
  }

  it('sends a request ID, so a repeat returns the first result', async () => {
    const r = recorder()
    r.replies.push(Response.json({ id: 'PP1' }, { status: 201 }))
    const paypal = createPayPal('sandbox', 'id', 'secret', 'wh', r.fetcher)
    expect(await paypal.createOrder(input)).toEqual({ id: 'PP1' })
    const create = r.calls.find((c) => c.url.endsWith('/v2/checkout/orders'))!
    expect(create.url.startsWith('https://api-m.sandbox.paypal.com')).toBe(true)
    expect((create.init.headers as Record<string, string>)['paypal-request-id']).toBe(input.orderId)
  })

  it('treats "already captured" as a lookup, and a declined card as a reason to try again', async () => {
    const r = recorder()
    const paypal = createPayPal('live', 'id', 'secret', 'wh', r.fetcher)
    r.replies.push(Response.json({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'ORDER_ALREADY_CAPTURED' }] }, { status: 422 }))
    r.replies.push(Response.json({ id: 'PP1', status: 'COMPLETED', purchase_units: [{ custom_id: 'x', payments: { captures: [{ id: 'C', status: 'COMPLETED', amount: { value: '1.00', currency_code: 'USD' } }] } }] }))
    const done = await paypal.captureOrder('PP1')
    expect(done).toMatchObject({ ok: true, order: { capture: { captureId: 'C' } } })
    const captureCall = r.calls.find((c) => c.url.endsWith('/capture'))!
    expect(captureCall.url.startsWith('https://api-m.paypal.com')).toBe(true)
    // No request ID on a capture: a second card after a decline must not get the decline replayed
    expect((captureCall.init.headers as Record<string, string>)['paypal-request-id']).toBeUndefined()

    r.replies.push(Response.json({ debug_id: 'abc123', details: [{ issue: 'INSTRUMENT_DECLINED', description: 'The instrument presented was declined.' }] }, { status: 422 }))
    // PayPal's reason goes into the log, so a decline can be explained
    expect(await paypal.captureOrder('PP2')).toEqual({ ok: false, reason: 'declined', message: 'INSTRUMENT_DECLINED | The instrument presented was declined. | debug_id abc123' })
  })

  it('accepts a notification only when PayPal says the signature is good', async () => {
    const r = recorder()
    const paypal = createPayPal('sandbox', 'id', 'secret', 'WH-1', r.fetcher)
    r.replies.push(Response.json({ verification_status: 'FAILURE' }))
    expect(await paypal.verifyWebhook(new Headers({ 'paypal-transmission-id': 't' }), '{"id":"E"}')).toBe(false)
    const sent = JSON.parse(String(r.calls.at(-1)!.init.body))
    expect(sent).toMatchObject({ webhook_id: 'WH-1', transmission_id: 't', webhook_event: { id: 'E' } })
    r.replies.push(Response.json({ verification_status: 'SUCCESS' }))
    expect(await paypal.verifyWebhook(new Headers(), '{"id":"E"}')).toBe(true)
  })

  it('sends the notification back exactly as it arrived', async () => {
    const r = recorder()
    const paypal = createPayPal('sandbox', 'id', 'secret', 'WH-1', r.fetcher)
    // Spacing and a number format that parsing and re-serialising would both change
    const raw = '{ "id": "E", "resource": { "amount": { "value": 1.50 } }, "note": "caf\\u00e9" }'
    r.replies.push(Response.json({ verification_status: 'SUCCESS' }))
    expect(await paypal.verifyWebhook(new Headers(), raw)).toBe(true)
    const body = String(r.calls.at(-1)!.init.body)
    expect(body.endsWith(`"webhook_event":${raw}}`)).toBe(true)
    expect(JSON.parse(body)).toMatchObject({ webhook_id: 'WH-1', webhook_event: { id: 'E' } })
  })
})

describe('the fake', () => {
  it('approves and captures the full amount once', async () => {
    const fake = createFakePayPal()
    const { id } = await fake.createOrder(input)
    expect((await fake.createOrder(input)).id).toBe(id)
    const first = await fake.captureOrder(id)
    const again = await fake.captureOrder(id)
    expect(first).toMatchObject({ ok: true, order: { customId: input.orderId, capture: { status: 'COMPLETED', amountCents: 2773 } } })
    expect(again.ok && again.order.capture!.captureId).toBe(first.ok && first.order.capture!.captureId)
  })
})

describe('selectPayPal (SEC-08)', () => {
  const local = { onNetlify: false, siteEnv: 'local', dev: false }
  it('uses the fake only off Netlify and never live', () => {
    expect(selectPayPal({ paypalMode: 'fake' }, local).mode).toBe('fake')
    expect(() => selectPayPal({ paypalMode: 'fake' }, { ...local, onNetlify: true })).toThrow(PayPalConfigError)
    expect(() => selectPayPal({ paypalMode: 'fake' }, { ...local, siteEnv: 'live' })).toThrow(PayPalConfigError)
  })
  it('never lets the live site use the sandbox, and needs keys', () => {
    expect(() => selectPayPal({ paypalMode: 'sandbox', paypalClientId: 'a', paypalSecret: 'b' }, { ...local, siteEnv: 'live' })).toThrow(PayPalConfigError)
    expect(() => selectPayPal({ paypalMode: 'live' }, local)).toThrow(PayPalConfigError)
    expect(selectPayPal({ paypalClientId: 'a', paypalSecret: 'b' }, { ...local, onNetlify: true }).mode).toBe('sandbox')
  })
  it('defaults to the fake only for `npm run dev`', () => {
    expect(selectPayPal({}, { ...local, dev: true }).mode).toBe('fake')
    expect(() => selectPayPal({}, local)).toThrow(PayPalConfigError)
  })
})

describe('tracking numbers', () => {
  const recorder = () => {
    const calls: { url: string; init: RequestInit }[] = []
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      if (url.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }))
      return new Response(JSON.stringify({ id: 'X' }), { status: 201 })
    }) as unknown as typeof fetch
    return { calls, fetcher }
  }

  it("go to the order's track address with PayPal's carrier name, and PayPal doesn't email the buyer", async () => {
    const { calls, fetcher } = recorder()
    await createPayPal('sandbox', 'id', 'secret', 'wh', fetcher).addTracking({ paypalOrderId: 'ORDER 1', captureId: 'CAP1', trackingNumber: '9400 1000', carrier: 'USPS' })
    const track = calls.at(-1)!
    expect(track.url).toBe('https://api-m.sandbox.paypal.com/v2/checkout/orders/ORDER%201/track')
    expect(JSON.parse(String(track.init.body))).toEqual({ capture_id: 'CAP1', tracking_number: '94001000', carrier: 'USPS', notify_payer: false })
  })

  it('are skipped for hand delivery', async () => {
    const { calls, fetcher } = recorder()
    await createPayPal('sandbox', 'id', 'secret', 'wh', fetcher).addTracking({ paypalOrderId: 'O', captureId: 'C', trackingNumber: 'x', carrier: 'Hand delivered' })
    expect(calls).toEqual([])
  })
})
