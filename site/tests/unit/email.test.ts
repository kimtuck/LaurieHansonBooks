import { describe, expect, it, vi } from 'vitest'
import { escapeHtml, inquiryNotification, orderConfirmation, orderRefunded, orderShipped, ownerOrderAlert, sendEmail, statusUrlFor } from '../../server/utils/email'
import { hashToken, isOrderToken, orderToken } from '../../server/utils/orders'
import type { OrderDetail } from '../../server/utils/orders'

/** Order and contact emails (EM-01, EM-04, EM-05, POST-01, POST-04), with everything typed by a buyer escaped (SEC-06). */

const order: OrderDetail = {
  id: '11111111-1111-4111-8111-111111111111',
  label: 'LH-1001',
  paymentStatus: 'paid',
  email: 'buyer@example.com',
  name: 'Sam <b>Buyer</b>',
  phone: null,
  marketingOptIn: true,
  test: true,
  ship: { name: 'A Child', line1: '1 Main St', line2: 'Apt 2', city: 'Ramsey', state: 'MN', postal: '55303' },
  items: [
    { title: 'Good Girl, Karma', bookSlug: 'good-girl-karma', format: 'softcover', preorder: false, priceCents: 500, dedication: 'For Emma <script>alert(1)</script>' },
    { title: 'Cara Nose It All', bookSlug: 'cara-nose-it-all', format: 'softcover', preorder: true, priceCents: 1595, dedication: '' },
  ],
  shipments: [],
  refunds: [],
  booksCents: 2095,
  shippingCents: 500,
  taxCents: 0,
  totalCents: 2595,
  createdAt: '2026-12-22T15:00:00Z',
  paidAt: '2026-12-22T15:01:00Z',
  expectedRelease: '2027-03-01',
}

describe('shipping and refund emails (EM-02, EM-03)', () => {
  const shipped = {
    ...order,
    shipments: [
      { id: 's1', status: 'shipped' as const, carrier: 'USPS', tracking: '9400 1000', shippedAt: '2026-12-28T15:00:00Z', titles: ['Good Girl, Karma'] },
      { id: 's2', status: 'waiting_for_release' as const, carrier: null, tracking: null, shippedAt: null, titles: ['Cara Nose It All'] },
    ],
  }
  it('says what was sent, how, with a tracking link, and that the pre-order follows', () => {
    const m = orderShipped(shipped, shipped.shipments[0]!, 'https://example.test/order/abc')
    expect(m.subject).toBe('Your signed book is on the way, LH-1001')
    for (const text of ['Good Girl, Karma', 'Sent by USPS, tracking number 9400 1000', 'https://tools.usps.com/go/TrackConfirmAction?tLabels=94001000', 'pre-ordered book follows', 'https://example.test/order/abc']) {
      expect(m.text).toContain(text)
    }
    expect(m.text).not.toContain('Cara Nose It All')
    expect(m.html).not.toContain('<b>Buyer')
  })
  it('names the refund, and says nothing more will be sent once it is all refunded', () => {
    const partly = orderRefunded({ ...order, paymentStatus: 'partly_refunded' }, { id: 'R1', amountCents: 500, createdAt: '2026-12-29T15:00:00Z' }, null)
    expect(partly.subject).toBe('Your refund for order LH-1001')
    expect(partly.text).toContain('We have refunded $5.00 for order LH-1001.')
    expect(partly.text).not.toContain('nothing more will be sent')
    const all = orderRefunded({ ...order, paymentStatus: 'refunded' }, { id: 'R2', amountCents: 2595, createdAt: '2026-12-29T15:00:00Z' }, null)
    expect(all.text).toContain('nothing more will be sent')
  })
})

describe('order confirmation', () => {
  const m = orderConfirmation(order, 'https://example.test/order/abc', { statementName: 'PAYPAL *LAURIEHANSON' })
  it('shows the books, dedications, address, totals, statement name, ship times and the status link (POST-01)', () => {
    expect(m.subject).toBe('Thank you for your order, LH-1001')
    for (const text of ['Good Girl, Karma', 'Cara Nose It All (pre-order)', "Laurie's signature only", '1 Main St', 'Apt 2', 'Ramsey, MN 55303', '$25.95', 'PAYPAL *LAURIEHANSON', 'expected March 2027', 'within 1 week', 'https://example.test/order/abc', '— Laurie']) {
      expect(m.text).toContain(text)
    }
  })
  it('escapes what the buyer typed', () => {
    expect(m.html).not.toContain('<script>')
    expect(m.html).not.toContain('<b>Buyer')
    expect(m.html).toContain('&lt;script&gt;')
  })
})

it('the owner alert is marked as a test and lists every dedication (EM-04)', () => {
  const m = ownerOrderAlert(order, {})
  expect(m.subject).toBe('[TEST] New order LH-1001: 1 × Good Girl, Karma, 1 × Cara Nose It All')
  expect(m.text).toContain('PRE-ORDER')
  expect(m.text).toContain('Wants the newsletter.')
  expect(m.html).not.toContain('<script>')
})

it('a contact message names its sender and type (EM-05)', () => {
  const m = inquiryNotification({ id: 'i', type: 'bulk', name: 'Ms <i>Reed</i>', email: 'reed@school.example', organization: 'Lincoln Elementary', message: 'We need 30 copies.', page: '/libraries-and-schools', test: false, createdAt: '' })
  expect(m.subject).toBe('Library, school or bulk order from Ms <i>Reed</i>')
  expect(m.html).toContain('Ms &lt;i&gt;Reed&lt;/i&gt;')
  expect(m.text).toContain('Lincoln Elementary')
})

describe('sendEmail', () => {
  const message = { subject: 's', html: 'h', text: 't' }
  it('prints instead of sending when there is no key', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    expect(await sendEmail({}, 'a@example.com', message, 'k', null)).toEqual({ ok: true, id: null })
    expect(info).toHaveBeenCalled()
  })
  it('sends an idempotency key, and retries only what may work later', async () => {
    let headers: Record<string, string> = {}
    const ok = (async (_u: string, init: RequestInit) => {
      headers = init.headers as Record<string, string>
      return Response.json({ id: 'R1' })
    }) as typeof fetch
    expect(await sendEmail({ resendApiKey: 'x', emailFrom: 'f@example.com' }, 'a@example.com', message, 'order-1-confirmation', null, ok)).toEqual({ ok: true, id: 'R1' })
    expect(headers['idempotency-key']).toBe('order-1-confirmation')
    const status = (code: number) => (async () => new Response('no', { status: code })) as typeof fetch
    expect(await sendEmail({ resendApiKey: 'x', emailFrom: 'f' }, 'a', message, 'k', null, status(429))).toMatchObject({ ok: false, retry: true })
    expect(await sendEmail({ resendApiKey: 'x', emailFrom: 'f' }, 'a', message, 'k', null, status(422))).toMatchObject({ ok: false, retry: false })
  })
})

describe('blind copy to the owner', () => {
  const message = { subject: 's', html: 'h', text: 't' }
  const config = { resendApiKey: 'x', emailFrom: 'f@example.com' }
  const capture = () => {
    const sent: Record<string, unknown>[] = []
    const fetcher = (async (_u: string, init: RequestInit) => {
      sent.push(JSON.parse(init.body as string))
      return Response.json({ id: 'R1' })
    }) as typeof fetch
    return { sent, fetcher }
  }
  it('is sent only when asked for', async () => {
    const a = capture()
    await sendEmail(config, 'buyer@example.com', message, 'k1', null, a.fetcher, 'owner@example.com')
    expect(a.sent[0]!.bcc).toEqual(['owner@example.com'])
    const b = capture()
    await sendEmail(config, 'buyer@example.com', message, 'k2', null, b.fetcher)
    expect(b.sent[0]).not.toHaveProperty('bcc')
  })
})

describe('order-status links (POST-02)', () => {
  it('are unguessable, stable for an order, and stored only as a hash', () => {
    const t = orderToken('key', order.id)
    expect(isOrderToken(t)).toBe(true)
    expect(orderToken('key', order.id)).toBe(t)
    expect(orderToken('other key', order.id)).not.toBe(t)
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/)
    expect(statusUrlFor({ siteUrl: 'https://example.test/', orderTokenKey: 'key' }, order.id)).toBe(`https://example.test/order/${t}`)
    expect(statusUrlFor({ siteUrl: 'https://example.test' }, order.id)).toBeNull()
  })
  it('escapeHtml covers quotes too', () => {
    expect(escapeHtml(`"'<>&`)).toBe('&quot;&#39;&lt;&gt;&amp;')
  })
})
