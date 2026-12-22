import { describe, expect, it, vi } from 'vitest'
import { escapeHtml, inquiryNotification, orderConfirmation, ownerOrderAlert, sendEmail, statusUrlFor } from '../../server/utils/email'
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
  booksCents: 2095,
  shippingCents: 500,
  taxCents: 0,
  totalCents: 2595,
  createdAt: '2026-12-22T15:00:00Z',
  paidAt: '2026-12-22T15:01:00Z',
  expectedRelease: '2027-03-01',
}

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
