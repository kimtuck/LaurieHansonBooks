import { expect, test, type APIRequestContext } from '@playwright/test'
import { BROWSER, buyThroughCheckout, signIn } from './admin-helpers'

/**
 * Back-office journeys that change the whole shop (prices) or count everything (reports). They run on their own,
 * after every other test (playwright.config.ts), so nothing else moves the numbers while they look.
 */
test.describe.configure({ mode: 'serial' })

type Report = { visits: number; funnel: number[]; outbound: { destination: string; clicks: number }[]; topPages: { page: string; views: number }[] }
const reportNow = async (request: APIRequestContext) => ((await (await request.get('/api/admin/reports')).json()) as { report: Report }).report

test('the funnel counts scripted visits exactly', async ({ page, browser, baseURL }) => {
  await signIn(page, undefined, '/admin/reports')
  const before = await reportNow(page.request)

  // Three visits that stop early, sent as the browser would send them
  const event = (visitId: string, name: string, path: string, extra: Record<string, unknown> = {}) => ({
    id: crypto.randomUUID(), name, visitId, page: path, device: 'desktop', source: 'direct', medium: 'none', campaign: null,
    firstSource: null, firstMedium: null, firstCampaign: null, test: false, ...extra,
  })
  const [a, b, c] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
  const events = [
    event(a, 'page_view', '/scripted-a'),
    event(b, 'page_view', '/books/treasures-gift'),
    event(b, 'book_view', '/books/treasures-gift', { bookSlug: 'treasures-gift' }),
    event(b, 'outbound_click', '/books/treasures-gift', { destination: 'amazon' }),
    event(c, 'page_view', '/books/treasures-gift'),
    event(c, 'book_view', '/books/treasures-gift', { bookSlug: 'treasures-gift' }),
    event(c, 'add_to_cart', '/books/treasures-gift', { bookSlug: 'treasures-gift' }),
  ]
  const sent = await page.request.post('/api/events', { headers: { ...BROWSER, origin: baseURL!, 'content-type': 'text/plain;charset=UTF-8' }, data: JSON.stringify({ events }) })
  expect(sent.status()).toBe(202)
  expect(await sent.json()).toEqual({ accepted: events.length })

  // And one that buys, through the real pages
  const buyerPage = await (await browser.newContext({ userAgent: BROWSER['user-agent'] })).newPage()
  await buyThroughCheckout(buyerPage, { fromBookPage: true })
  await buyerPage.waitForTimeout(1500) // the last events go with the page's beacon

  await expect
    .poll(async () => {
      const now = await reportNow(page.request)
      return now.funnel.map((n, i) => n - before.funnel[i]!)
    })
    .toEqual([4, 3, 2, 1, 1, 1])
  const now = await reportNow(page.request)
  const amazon = (r: Report) => r.outbound.find((o) => o.destination === 'amazon')?.clicks ?? 0
  expect(amazon(now) - amazon(before)).toBe(1)
  expect(now.visits - before.visits).toBe(4)

  // The reports page shows the same
  await page.reload()
  await expect(page.getByRole('table', { name: 'Sales funnel' }).getByRole('row', { name: /^Paid/ })).toContainText(String(now.funnel[5]))
})

test('a price change asks first when unusual, and checkout uses the new price', async ({ page }) => {
  await signIn(page, undefined, '/admin/prices')
  const editor = page.locator('form').filter({ has: page.getByRole('heading', { name: /Karma/ }) })
  const price = editor.getByLabel('Price', { exact: true })
  const original = await price.inputValue()

  // More than double: warned as it is typed, and needs "Save anyway"
  await price.fill(((Number(original) * 3)).toFixed(2))
  await expect(editor.getByRole('status')).toContainText('more than doubles')
  await expect(editor.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)
  await editor.getByRole('button', { name: 'Save anyway' }).click()
  await expect(editor.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()

  const quote = async () => {
    const res = await page.request.post('/api/cart/quote', {
      headers: { ...BROWSER, origin: new URL(page.url()).origin },
      data: { lines: [{ editionId: '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e01', dedications: [''] }], state: null },
    })
    return ((await res.json()) as { quote: { lines: { unitPriceCents: number }[] } }).quote
  }
  expect((await quote()).lines[0]!.unitPriceCents).toBe(Math.round(Number(original) * 300))

  // Back again: a drop of more than half asks too
  await price.fill(original)
  await editor.getByRole('button', { name: 'Save anyway' }).click()
  await expect(editor.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()
  expect((await quote()).lines[0]!.unitPriceCents).toBe(Math.round(Number(original) * 100))

  // The server asks again when the screen is skipped
  const res = await page.request.post('/api/admin/prices/shipping', {
    headers: { ...BROWSER, origin: new URL(page.url()).origin },
    data: { baseCents: 0, perBookCents: 0 },
  })
  expect(res.status()).toBe(409)
  expect(await res.json()).toEqual({ status: 'confirm', warnings: ['Shipping would be free.'] })
})
