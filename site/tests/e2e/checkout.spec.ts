import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

/**
 * Cart, checkout and payment (PRD CHK, POST, NEW-03; IMPLEMENTATION_PLAN stage 3). The test server uses the memory
 * store and the fake PayPal, so no money moves; /api/internal/memory shows what was saved.
 */

const TREASURE = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02'
const KARMA = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e01'
const CARA = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e03'
const BROWSER = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' }

type Memory = {
  events: { name: string; visit_id: string; props: Record<string, unknown>; value_cents: number | null }[]
  orders: { paypalOrderId: string | null; detail: { id: string; label: string; email: string; paymentStatus: string; items: { dedication: string }[]; shipments: { status: string }[] }; visitId: string | null; source: string | null }[]
  outbox: { template: string; status: string; orderId: string | null; inquiryId: string | null }[]
}
const memory = async (request: APIRequestContext) => (await (await request.get('/api/internal/memory')).json()) as Memory
const uniqueEmail = () => `buyer-${crypto.randomUUID().slice(0, 8)}@example.com`

/** Put lines straight into the stored cart, as a returning visitor would have them */
async function seedCart(page: Page, lines: { editionId: string; dedications: string[]; shownPriceCents?: number }[]) {
  await page.goto('/')
  await page.evaluate((l) => localStorage.setItem('lhb.cart', JSON.stringify({ v: 1, lines: l })), lines)
}

async function fillDetails(page: Page, email: string, shipName = 'Emma Reader') {
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Your name').fill('Sam Buyer')
  const ship = page.getByRole('group', { name: 'Send the books to' })
  await ship.getByLabel('Name').fill(shipName)
  await ship.getByLabel('Street address').fill('1 Main St')
  await ship.getByLabel('City').fill('Ramsey')
  await ship.getByLabel('State').selectOption('MN')
  await ship.getByLabel('ZIP code').fill('55303')
  // The total, with the state's tax, is shown before paying
  await expect(page.getByText('Total', { exact: true })).toBeVisible()
}

const visitIdOf = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('lhb.visit') ?? '{}') as { id?: string }).id ?? null)

test('a signed copy with a dedication, from book page to paid order, with each funnel step recorded once', async ({ page, request }) => {
  const email = uniqueEmail()
  await page.goto('/books/treasures-gift?utm_source=newsletter&utm_medium=email&utm_campaign=holiday')
  await page.locator('#buy').getByRole('button', { name: 'Add to cart' }).click()
  await expect(page.locator('#buy').getByRole('status')).toContainText('In your cart.')
  await expect(page.getByRole('link', { name: 'Cart, 1 book' })).toBeVisible()

  await page.locator('#buy').getByRole('link', { name: 'Add a dedication and check out' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your cart')
  await page.getByRole('button', { name: "One more copy of Treasure's Gift" }).click()
  await expect(page.getByLabel('Copy 2: your message (optional)')).toBeVisible()
  await page.getByLabel('Copy 1: your message (optional)').fill('For Emma, may you always have a friend like Treasure!')
  await expect(page.getByLabel('Preview').first()).toContainText('For Emma, may you always')
  await expect(page.getByRole('complementary')).toContainText('$10.00')
  await expect(page.getByRole('complementary')).toContainText('$5.00') // shipping: $3 + $1 a book

  // The cart survives a reload (CHK-01)
  await page.reload()
  await expect(page.getByLabel('Copy 1: your message (optional)')).toHaveValue('For Emma, may you always have a friend like Treasure!')

  await page.getByRole('button', { name: 'Check out' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Checkout')
  await expect(page.getByText('Total before tax')).toBeVisible()
  // A reload of checkout doesn't count a second begin_checkout
  await page.reload()
  await fillDetails(page, email)
  await page.getByRole('button', { name: 'Pay with test PayPal' }).click()

  await expect(page).toHaveURL(/\/order\/[A-Za-z0-9_-]{43}\?new=1$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your order is in')
  await expect(page.getByText('Paid', { exact: true })).toBeVisible()
  await expect(page.getByText('“For Emma, may you always have a friend like Treasure!”')).toBeVisible()
  await expect(page.getByText('Waiting for Laurie to sign')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Cart, 0 books' })).toBeVisible()

  const visitId = await visitIdOf(page)
  const m = await memory(request)
  const order = m.orders.find((o) => o.detail.email === email)!
  expect(order.detail.paymentStatus).toBe('paid')
  expect(order.detail.items.map((i) => i.dedication)).toEqual(['For Emma, may you always have a friend like Treasure!', ''])
  expect(order).toMatchObject({ visitId, source: 'newsletter' })
  const steps = m.events.filter((e) => e.visit_id === visitId).map((e) => e.name)
  expect(steps.filter((n) => n === 'begin_checkout')).toHaveLength(1)
  expect(steps.filter((n) => n === 'payment_started')).toHaveLength(1)
  expect(steps).not.toContain('payment_failed')
  const emails = m.outbox.filter((x) => x.status === 'sent').map((x) => x.template)
  expect(emails).toEqual(expect.arrayContaining(['order_confirmation', 'owner_order_alert']))
})

test('a pre-order and a book out now: paid together, shipped apart', async ({ page }) => {
  await seedCart(page, [{ editionId: KARMA, dedications: [''] }, { editionId: CARA, dedications: ['Happy birthday, Leo!'] }])
  await page.goto('/checkout')
  await expect(page.getByText('Pre-orders are paid now and ship when the book is released, expected March 2027.')).toBeVisible()
  await fillDetails(page, uniqueEmail())
  await page.getByRole('button', { name: 'Pay with test PayPal' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your order is in')
  await expect(page.getByText('Waiting for Laurie to sign')).toBeVisible()
  await expect(page.getByText('Pre-order: ships when the book is released, expected March 2027')).toBeVisible()
})

test('a declined card says what to do, keeps the cart, and is recorded as a failed payment', async ({ page, request }) => {
  await seedCart(page, [{ editionId: TREASURE, dedications: [''] }])
  await page.goto('/checkout')
  await fillDetails(page, uniqueEmail(), 'Decline Me')
  await page.getByRole('button', { name: 'Pay with test PayPal' }).click()
  await expect(page.getByRole('alert')).toContainText('Your payment was declined. Please try another card or account; nothing was charged.')
  await expect(page).toHaveURL(/\/checkout$/)
  await expect(page.getByRole('link', { name: 'Cart, 1 book' })).toBeVisible()

  const visitId = await visitIdOf(page)
  await expect.poll(async () => (await memory(request)).events.filter((e) => e.visit_id === visitId && e.name === 'payment_failed').map((e) => e.props.reason)).toEqual(['declined'])

})

test('paying again after PayPal gave up on the order starts a new one', async ({ page, request }) => {
  const email = uniqueEmail()
  await seedCart(page, [{ editionId: TREASURE, dedications: [''] }])
  await page.goto('/checkout')
  await fillDetails(page, email, 'Decline Me')
  await page.getByRole('button', { name: 'Pay with test PayPal' }).click()
  await expect(page.getByRole('alert')).toContainText('Your payment was declined.')

  // PayPal voids the order while the page stays open
  const first = (await memory(request)).orders.find((o) => o.detail.email === email)!
  const voided = { id: `WH-${first.detail.id}`, event_type: 'CHECKOUT.ORDER.VOIDED', resource: { id: first.paypalOrderId, purchase_units: [{ custom_id: first.detail.id }] } }
  expect((await request.post('/api/paypal/webhook', { headers: { 'paypal-transmission-sig': 'fake-paypal-signature' }, data: voided })).status()).toBe(200)

  // The same details again: a fresh order, not an error
  await page.getByRole('button', { name: 'Pay with test PayPal' }).click()
  await expect.poll(async () => (await memory(request)).orders.filter((o) => o.detail.email === email).map((o) => o.detail.paymentStatus).sort()).toEqual(['failed', 'pending'])
  await expect(page.getByRole('alert')).toContainText('Your payment was declined.')
})

test('missing details are pointed out before PayPal opens', async ({ page, request }) => {
  await seedCart(page, [{ editionId: TREASURE, dedications: [''] }])
  await page.goto('/checkout')
  await page.getByLabel('Email', { exact: true }).fill('not-an-email')
  await page.getByRole('button', { name: 'Pay with test PayPal' }).click()
  await expect(page.getByText('Please enter a whole email address, like name@example.com.')).toBeVisible()
  await expect(page.getByText('Please enter a 5-digit ZIP code.')).toBeVisible()
  const visitId = await visitIdOf(page)
  expect((await memory(request)).events.filter((e) => e.visit_id === visitId && e.name === 'payment_started')).toHaveLength(0)
})

test('a price that changed since it was added is pointed out (CHK-16)', async ({ page }) => {
  await seedCart(page, [{ editionId: KARMA, dedications: [''], shownPriceCents: 450 }])
  await page.goto('/cart')
  await expect(page.getByText('The price has changed from $4.50 to $5.00.')).toBeVisible()
  await page.goto('/checkout')
  await expect(page.getByText('Good Girl, Karma: now $5.00 (was $4.50)')).toBeVisible()
})

test('more than the copy limit invites a bulk order and blocks checkout (CHK-10)', async ({ page }) => {
  await seedCart(page, [{ editionId: KARMA, dedications: Array(11).fill('') }])
  await page.goto('/cart')
  await expect(page.getByText('Online orders are limited to 10 copies.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'ask about a bulk order' })).toHaveAttribute('href', '/contact?type=bulk')
  await expect(page.getByRole('button', { name: 'Check out' })).toBeDisabled()
})

test.describe('when the buyer closes the page straight after paying', () => {
  test("PayPal's notification still produces the order, once", async ({ request, baseURL }) => {
    const email = uniqueEmail()
    const attemptId = crypto.randomUUID()
    const created = await request.post('/api/checkout/order', {
      headers: { ...BROWSER, origin: baseURL! },
      data: {
        attemptId,
        lines: [{ editionId: TREASURE, dedications: ['For Ava'] }],
        details: { email, name: 'Sam', phone: '', ship: { name: 'Ava', line1: '1 Main St', line2: '', city: 'Ramsey', state: 'MN', postal: '55303' }, marketingOptIn: false },
        expectedTotalCents: 900,
      },
    })
    expect(created.status()).toBe(200)
    const { paypalOrderId, token } = (await created.json()) as { paypalOrderId: string; token: string }

    const notification = { id: `WH-${attemptId}`, event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: paypalOrderId, purchase_units: [{ custom_id: attemptId }] } }
    const send = () => request.post('/api/paypal/webhook', { headers: { 'paypal-transmission-sig': 'fake-paypal-signature' }, data: notification })
    expect(await (await send()).json()).toMatchObject({ ok: true, result: 'paid' })
    expect(await (await send()).json()).toMatchObject({ ok: true, result: 'already processed' })

    const status = await request.get(`/api/order/${token}`)
    expect(await status.json()).toMatchObject({ paymentStatus: 'paid', items: [{ dedication: 'For Ava' }] })
    const m = await memory(request)
    expect(m.orders.filter((o) => o.detail.email === email)).toHaveLength(1)
  })

  test('a notification without a good signature is refused', async ({ request }) => {
    const res = await request.post('/api/paypal/webhook', { headers: { 'paypal-transmission-sig': 'forged' }, data: { id: 'WH-X', event_type: 'CHECKOUT.ORDER.APPROVED', resource: {} } })
    expect(res.status()).toBe(400)
  })
})

test.describe('the server refuses', () => {
  test('a total that is not today’s, and shows the new one', async ({ request, baseURL }) => {
    const res = await request.post('/api/checkout/order', {
      headers: { ...BROWSER, origin: baseURL! },
      data: {
        attemptId: crypto.randomUUID(),
        lines: [{ editionId: TREASURE, dedications: [''] }],
        details: { email: uniqueEmail(), name: 'Sam', phone: '', ship: { name: 'Ava', line1: '1 Main St', line2: '', city: 'Ramsey', state: 'MN', postal: '55303' }, marketingOptIn: false },
        expectedTotalCents: 1,
      },
    })
    expect(res.status()).toBe(409)
    expect(await res.json()).toMatchObject({ status: 'repriced', quote: { totalCents: 900 } })
  })

  test("an order's link to anyone who brings its ID with a different email", async ({ request, baseURL }) => {
    const attemptId = crypto.randomUUID()
    const order = (email: string) =>
      request.post('/api/checkout/order', {
        headers: { ...BROWSER, origin: baseURL! },
        data: {
          attemptId,
          lines: [{ editionId: TREASURE, dedications: [''] }],
          details: { email, name: 'Sam', phone: '', ship: { name: 'Ava', line1: '1 Main St', line2: '', city: 'Ramsey', state: 'MN', postal: '55303' }, marketingOptIn: false },
          expectedTotalCents: 900,
        },
      })
    const email = uniqueEmail()
    const first = await order(email)
    expect(first.status()).toBe(200)
    // The same buyer pressing Pay again gets the same order back
    const again = await order(email.toUpperCase())
    expect((await again.json()).token).toBe((await first.json()).token)

    const other = await order(uniqueEmail())
    expect(other.status()).toBe(409)
    const body = await other.json()
    expect(body).toEqual({ status: 'start_again' })
  })

  test('checkout requests from other sites', async ({ request }) => {
    const res = await request.post('/api/cart/quote', { headers: { ...BROWSER, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }, data: { lines: [] } })
    expect(res.status()).toBe(403)
  })

  test('an order link that does not exist', async ({ page }) => {
    await page.goto(`/order/${'A'.repeat(43)}`)
    await expect(page.getByRole('alert')).toContainText("We can't find that order.")
  })
})
