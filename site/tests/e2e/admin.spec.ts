import { expect, test } from '@playwright/test'
import { BROWSER, CODE, HELPER, LAURIE, STRANGER, buyThroughCheckout, memory, requireCodeStep, signIn } from './admin-helpers'

/**
 * The back office (IMPLEMENTATION_PLAN stage 4): sign-in (the code step is off unless turned on), and Laurie taking a practice order from
 * the alert to shipped. The test server uses the memory store, the fake PayPal and a fake sign-in.
 */

test.describe('signing in', () => {
  test('needs only the password while the code step is off', async ({ page }) => {
    await page.goto('/admin/orders?tab=ready')
    await expect(page).toHaveURL((url) => url.pathname === '/admin/sign-in' && url.searchParams.get('next') === '/admin/orders?tab=ready')
    await page.getByLabel('Email').fill(LAURIE.email)
    await page.getByLabel('Password').fill('wrong')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toHaveText("That email and password don't match.")
    expect((await page.request.get('/api/admin/me')).status()).toBe(401)

    await page.getByLabel('Password').fill(LAURIE.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/admin\/orders\?tab=ready$/)
    await expect(page.getByRole('navigation', { name: 'Back office' }).getByRole('link', { name: 'Prices' })).toBeVisible()
    // Laurie's own visits are marked, so the reports can leave them out
    expect(await page.evaluate(() => localStorage.getItem('lhb.our-device'))).toBe('true')

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/admin\/sign-in$/)
    expect((await page.request.get('/api/admin/me')).status()).toBe(401)
  })

  test('with the code step on, needs the password and then the code', async ({ page, baseURL }) => {
    await requireCodeStep(page, baseURL!)
    await page.goto('/admin/orders?tab=ready')
    await page.getByLabel('Email').fill(LAURIE.email)
    await page.getByLabel('Password').fill(LAURIE.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible()
    await page.getByLabel('6-digit code').fill('000000')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText("That code didn't work.")
    // Half signed in is not signed in
    expect((await page.request.get('/api/admin/me')).status()).toBe(401)

    await page.getByLabel('6-digit code').fill(CODE)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/admin\/orders\?tab=ready$/)
    await expect(page.getByRole('navigation', { name: 'Back office' }).getByRole('link', { name: 'Prices' })).toBeVisible()
  })

  test('with the code step on, a first sign-in sets up the authenticator; helpers see no prices', async ({ page, baseURL }) => {
    await requireCodeStep(page, baseURL!)
    await page.goto('/admin/sign-in')
    await page.getByLabel('Email').fill(HELPER.email)
    await page.getByLabel('Password').fill(HELPER.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: 'Set up your authenticator' })).toBeVisible()
    await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible()
    await page.getByText("Can't scan it? Type this key instead").click()
    await expect(page.getByText('FAKESECRETFORTESTS')).toBeVisible()
    await page.getByLabel('6-digit code').fill(CODE)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Back office' }).getByRole('link', { name: 'Prices' })).toHaveCount(0)
    const res = await page.request.post('/api/admin/prices/shipping', { data: { baseCents: 0, perBookCents: 0, confirm: true } })
    expect(res.status()).toBe(403)
  })

  test("someone who isn't staff can't get in", async ({ page }) => {
    await page.goto('/admin/sign-in')
    await page.getByLabel('Email').fill(STRANGER.email)
    await page.getByLabel('Password').fill(STRANGER.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toHaveText("This account can't use the back office.")
  })
})

test.describe('the back office refuses', () => {
  test('requests without a staff sign-in', async ({ request, baseURL }) => {
    for (const path of ['/api/admin/me', '/api/admin/orders', '/api/admin/dashboard', '/api/admin/reports', '/api/admin/signing']) {
      expect((await request.get(path)).status(), path).toBe(401)
    }
    expect((await request.post('/api/admin/shipments/status', { headers: { ...BROWSER, origin: baseURL! }, data: { ids: [], status: 'ready' } })).status()).toBe(401)
  })

  test('changes sent from another site, even with a sign-in', async ({ page }) => {
    await signIn(page)
    const res = await page.request.post('/api/admin/prices/shipping', {
      headers: { ...BROWSER, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
      data: { baseCents: 0, perBookCents: 0, confirm: true },
    })
    expect(res.status()).toBe(403)
  })

  test('to be indexed by search engines', async ({ request }) => {
    const res = await request.get('/admin/sign-in', { headers: BROWSER })
    expect(res.headers()['x-robots-tag']).toBe('noindex')
  })
})

test('Laurie takes a practice order from the alert to shipped', async ({ browser }) => {
  // A buyer orders a signed copy with a dedication that has a typo
  const buyer = await browser.newPage()
  const { email, orderPage } = await buyThroughCheckout(buyer, { dedication: 'For Ema, happy birthday!' })
  const m = await memory(buyer.request)
  const order = m.orders.find((o) => o.detail.email === email)!
  expect(m.outbox).toContainEqual(expect.objectContaining({ template: 'owner_order_alert', orderId: order.detail.id }))

  const page = await browser.newPage()
  await signIn(page)
  await expect(page.getByRole('link', { name: /\d+ (copy|copies) to sign/ })).toBeVisible()

  // Find it under "To sign"
  await page.goto(`/admin/orders?tab=to_sign&q=${encodeURIComponent(email)}`)
  await page.getByRole('link', { name: order.detail.label }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(order.detail.label)
  await expect(page.getByText('For Ema, happy birthday!')).toBeVisible()

  // Fix the dedication
  await page.getByRole('button', { name: 'Change dedication' }).click()
  await page.getByLabel(/^Dedication/).fill('For Emma, happy birthday!')
  await page.getByRole('button', { name: 'Save dedication' }).click()
  await expect(page.getByRole('status')).toHaveText('Dedication saved.')
  await expect(page.getByText('For Emma, happy birthday!').first()).toBeVisible()
  await expect(page.getByText(/Changed copy 1's dedication from “For Ema, happy birthday!”/)).toBeVisible()

  // It is on the signing sheet, written out as corrected
  await page.goto('/admin/signing')
  const copy = page.getByRole('listitem').filter({ hasText: order.detail.label })
  await expect(copy).toContainText('For Emma, happy birthday!')
  await copy.getByRole('checkbox').check()
  await page.getByRole('button', { name: /^Mark \d+ signed$/ }).click()
  await expect(page.getByRole('status')).toContainText('marked signed')
  await expect(page.getByRole('listitem').filter({ hasText: order.detail.label })).toHaveCount(0)

  // The packing slip has no prices
  await page.goto(`/admin/orders?tab=ready&q=${encodeURIComponent(email)}`)
  await page.getByRole('checkbox', { name: `Tick order ${order.detail.label}` }).check()
  await page.getByRole('link', { name: 'Packing slips' }).click()
  await expect(page.getByRole('article')).toContainText('Emma Reader')
  await expect(page.getByRole('article')).toContainText('For Emma, happy birthday!')
  await expect(page.getByRole('article')).not.toContainText('$')

  // "Print all ready to mail" needs no ticking and shows the same parcel
  await page.goto('/admin/orders?tab=ready')
  await page.getByRole('link', { name: /^Print all ready to mail/ }).click()
  const parcel = page.getByRole('article').filter({ hasText: order.detail.label })
  await expect(parcel).toContainText('Emma Reader')
  await expect(parcel).toContainText('For Emma, happy birthday!')
  await expect(parcel).not.toContainText('$')

  // Mark it shipped with a tracking number
  await page.goto(`/admin/orders?tab=ready&q=${encodeURIComponent(email)}`)
  await page.getByRole('checkbox', { name: `Tick order ${order.detail.label}` }).check()
  await page.getByRole('button', { name: 'Mark shipped…' }).click()
  await page.getByLabel(/Tracking number for/).fill('9400 1000 0000 0000 0000 00')
  await page.getByRole('button', { name: 'Mark shipped', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('1 parcel marked shipped; 1 shipping email sent.')

  const after = await memory(page.request)
  expect(after.outbox).toContainEqual(expect.objectContaining({ template: 'order_shipped', orderId: order.detail.id, status: 'sent' }))

  // The buyer's page says it's on the way, with the tracking link
  await buyer.goto(orderPage)
  await expect(buyer.getByText('Shipped', { exact: true }).first()).toBeVisible()
  await expect(buyer.getByRole('link', { name: /9400/ })).toHaveAttribute('href', /usps\.com/)

  // The order's history says who did what
  await page.goto(`/admin/orders/${order.detail.id}`)
  await expect(page.getByText(/Laurie: Shipped by USPS, tracking 9400/)).toBeVisible()
})

test('a refund made in PayPal shows on the order, and the buyer is emailed', async ({ page, request }) => {
  const buyer = await page.context().browser()!.newPage()
  const { email } = await buyThroughCheckout(buyer)
  const m = await memory(request)
  const order = m.orders.find((o) => o.detail.email === email)!
  const payment = m.payments.find((p) => p.orderId === order.detail.id)!
  const refundId = `R-${crypto.randomUUID().slice(0, 8)}`
  const notification = {
    id: `WH-${refundId}`,
    event_type: 'PAYMENT.CAPTURE.REFUNDED',
    resource: {
      id: refundId,
      status: 'COMPLETED',
      amount: { value: (payment.amountCents / 100).toFixed(2), currency_code: 'USD' },
      links: [{ rel: 'up', href: `https://api.sandbox.paypal.com/v2/payments/captures/${payment.captureId}` }],
    },
  }
  const res = await request.post('/api/paypal/webhook', { headers: { 'paypal-transmission-sig': 'fake-paypal-signature' }, data: notification })
  expect(res.status()).toBe(200)

  const after = await memory(request)
  expect(after.orders.find((o) => o.detail.id === order.detail.id)!.detail.paymentStatus).toBe('refunded')
  expect(after.outbox).toContainEqual(expect.objectContaining({ template: 'order_refunded', orderId: order.detail.id, status: 'sent' }))

  await signIn(page, LAURIE, `/admin/orders/${order.detail.id}`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Refunded')
  await expect(page.getByText(/PayPal: Refunded \$/)).toBeVisible()
  await expect(page.getByText('Refund notice to')).toBeVisible()
})
