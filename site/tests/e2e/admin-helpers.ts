import { expect, type APIRequestContext, type Page } from '@playwright/test'

/** Shared steps for the back-office journeys. The test server's fake sign-in knows these people (server/utils/admin.ts) */
export const LAURIE = { email: 'laurie@example.test', password: 'signed-copies-1' }
export const HELPER = { email: 'helper@example.test', password: 'signed-copies-2' }
export const STRANGER = { email: 'stranger@example.test', password: 'signed-copies-3' }
export const CODE = '123456'
export const BROWSER = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' }

/** The code step is off (NUXT_STAFF_MFA); this cookie turns it on for one browser on the test server only */
export async function requireCodeStep(page: Page, baseURL: string) {
  await page.context().addCookies([{ name: 'lhb-fake-mfa', value: 'on', url: baseURL }])
}

export async function signIn(page: Page, who = LAURIE, next = '/admin') {
  await page.goto(`/admin/sign-in?next=${encodeURIComponent(next)}`)
  await page.getByLabel('Email').fill(who.email)
  await page.getByLabel('Password').fill(who.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(new RegExp(`${next.replace(/[?]/g, '\\?')}$`))
}

export type Memory = {
  orders: { paypalOrderId: string | null; detail: { id: string; label: string; email: string; paymentStatus: string; shipments: { id: string; status: string }[] } }[]
  outbox: { template: string; status: string; orderId: string | null }[]
  payments: { captureId: string; orderId: string; amountCents: number }[]
}
export const memory = async (request: APIRequestContext) => (await (await request.get('/api/internal/memory')).json()) as Memory

/** A paid order through the real checkout, with the fake PayPal. Returns the buyer's email and order page */
export async function buyThroughCheckout(page: Page, opts: { dedication?: string; fromBookPage?: boolean } = {}) {
  const email = `buyer-${crypto.randomUUID().slice(0, 8)}@example.com`
  if (opts.fromBookPage) {
    await page.goto('/books/treasures-gift')
    await expect(page.getByRole('link', { name: /^Cart, \d+ books?$/ })).toBeVisible()
    await page.locator('#buy').getByRole('button', { name: 'Add to cart' }).click()
    await expect(page.locator('#buy').getByRole('status')).toContainText('In your cart.')
    await page.goto('/cart')
  } else {
    await page.goto('/')
    await page.evaluate(() =>
      localStorage.setItem('lhb.cart', JSON.stringify({ v: 1, lines: [{ editionId: '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02', dedications: [''] }] })),
    )
    await page.goto('/cart')
  }
  if (opts.dedication) await page.getByLabel('Dedication: your message (optional)').fill(opts.dedication)
  await page.getByRole('button', { name: 'Check out' }).click()
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Your name').fill('Sam Buyer')
  const ship = page.getByRole('group', { name: 'Send the books to' })
  await ship.getByLabel('Name').fill('Emma Reader')
  await ship.getByLabel('Street address').fill('1 Main St')
  await ship.getByLabel('City').fill('Ramsey')
  await ship.getByLabel('State').selectOption('MN')
  await ship.getByLabel('ZIP code').fill('55303')
  await expect(page.getByText('Total', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Pay with test PayPal' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your order is in')
  return { email, orderPage: new URL(page.url()).pathname }
}
