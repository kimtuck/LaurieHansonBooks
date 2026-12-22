import { expect, test, type Page, type Request } from '@playwright/test'
import type { EventBatch } from '#shared/analytics/events'

/** Analytics in the browser (docs/ANALYTICS.md): what is sent, and what the server does with it. */

const isEvents = (r: Request) => r.url().endsWith('/api/events') && r.method() === 'POST'
const batchOf = (r: Request) => JSON.parse(r.postData() ?? '{}') as EventBatch

/**
 * Open a page and return the first batch of events it sends, with the server's reply. Playwright can't read the reply
 * to a `keepalive` request, so the request is passed on to the server from here and the reply recorded on the way back.
 */
async function openAndCapture(page: Page, path: string) {
  let resolve!: (value: { batch: EventBatch; status: number; reply: unknown }) => void
  const captured = new Promise<{ batch: EventBatch; status: number; reply: unknown }>((r) => (resolve = r))
  await page.route('**/api/events', async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    await route.fulfill({ response, body: text })
    resolve({ batch: batchOf(route.request()), status: response.status(), reply: text ? JSON.parse(text) : null })
  })
  await page.goto(path)
  const result = await captured
  await page.unroute('**/api/events')
  return result
}

test('a first visit sends one page view, and the server saves it', async ({ page }) => {
  const { batch, status, reply } = await openAndCapture(page, '/')
  expect(batch.events).toHaveLength(1)
  const [e] = batch.events
  expect(e).toMatchObject({ name: 'page_view', page: '/', device: 'desktop', source: 'direct', medium: 'none', campaign: null, firstSource: 'direct', test: false })
  expect(e!.visitId).toMatch(/^[0-9a-f-]{36}$/)
  expect(status).toBe(202)
  expect(reply).toEqual({ accepted: 1 })
})

test('our campaign tags are recorded, then removed from the address bar', async ({ page }) => {
  const { batch } = await openAndCapture(page, '/?utm_source=Newsletter&utm_medium=email&utm_campaign=cara-preorder&keep=1#books')
  expect(batch.events[0]).toMatchObject({ source: 'newsletter', medium: 'email', campaign: 'cara-preorder', firstSource: 'newsletter' })
  await expect(page).toHaveURL(/\/\?keep=1#books$/)
})

test('reloading continues the visit; 30 idle minutes start a new one', async ({ page }) => {
  const first = await openAndCapture(page, '/?utm_source=facebook&utm_medium=social')
  const again = await openAndCapture(page, '/')
  expect(again.batch.events[0]!.visitId).toBe(first.batch.events[0]!.visitId)
  // The visit keeps the source it started with, even though this load had no tags
  expect(again.batch.events[0]!.source).toBe('facebook')

  await page.evaluate(() => {
    const visit = JSON.parse(localStorage.getItem('lhb.visit')!)
    visit.lastActiveAt -= 30 * 60 * 1000
    localStorage.setItem('lhb.visit', JSON.stringify(visit))
  })
  const later = await openAndCapture(page, '/')
  expect(later.batch.events[0]!.visitId).not.toBe(first.batch.events[0]!.visitId)
  expect(later.batch.events[0]).toMatchObject({ source: 'direct', firstSource: 'facebook' })
})

test('moving within the page (#books) is not another page view', async ({ page }) => {
  await openAndCapture(page, '/')
  let more = 0
  page.on('request', (r) => isEvents(r) && more++)
  await page.getByRole('link', { name: 'Shop signed copies' }).click()
  await expect(page).toHaveURL(/#books$/)
  await page.waitForTimeout(1500)
  expect(more).toBe(0)
})

test('events still arrive when the visitor hides the page before the usual send', async ({ page, request, baseURL }) => {
  // Switching tabs, or closing the site on a phone, hides the page. Playwright can't see requests from a page that
  // has fully closed, so the page is hidden instead, which runs the same code.
  // The usual one-second send is held back, so only the send on hiding can deliver the events.
  await page.addInitScript(() => {
    const original = window.setTimeout
    window.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) =>
      ms === 1000 ? 0 : original(fn, ms, ...args)) as typeof window.setTimeout
  })
  await page.goto('/')
  await page.waitForFunction(() => localStorage.getItem('lhb.visit') !== null)
  const [beacon] = await Promise.all([
    page.waitForRequest(isEvents, { timeout: 5000 }),
    page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }),
  ])
  expect(beacon.headers()['content-type']).toContain('text/plain')
  expect(batchOf(beacon).events[0]!.name).toBe('page_view')

  // The server saved it: sending the same events again adds nothing. (A single try: retrying could save them itself.)
  await page.waitForTimeout(500)
  const again = await request.post('/api/events', {
    data: beacon.postData()!,
    headers: { origin: baseURL!, 'content-type': 'text/plain;charset=UTF-8', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' },
  })
  expect(again.status()).toBe(202)
  expect(await again.json()).toEqual({ accepted: 0 })
})

test('a device marked as ours sends test events', async ({ page }) => {
  const { batch } = await openAndCapture(page, '/?lhb-device=ours')
  expect(batch.events[0]!.test).toBe(true)
  await expect(page).toHaveURL(/\/$/)
  const next = await openAndCapture(page, '/')
  expect(next.batch.events[0]!.test).toBe(true)
  const reset = await openAndCapture(page, '/?lhb-device=reset')
  expect(reset.batch.events[0]!.test).toBe(false)
})

test('nothing is sent after opting out', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lhb.analytics-off', 'true'))
  let sent = 0
  page.on('request', (r) => isEvents(r) && sent++)
  await page.goto('/')
  await page.waitForTimeout(1500)
  expect(sent).toBe(0)
})

test('no cookies are set', async ({ page, context }) => {
  await openAndCapture(page, '/')
  expect(await context.cookies()).toEqual([])
})

test.describe('the events address refuses', () => {
  const valid = {
    events: [
      {
        id: '0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e',
        name: 'page_view',
        visitId: '1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f',
        page: '/',
        device: 'desktop',
        source: 'direct',
        medium: 'none',
        campaign: null,
        firstSource: null,
        firstMedium: null,
        firstCampaign: null,
        test: false,
      },
    ],
  }
  const BROWSER = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' }

  test('requests from another site', async ({ request }) => {
    const res = await request.post('/api/events', { data: valid, headers: { ...BROWSER, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } })
    expect(res.status()).toBe(403)
  })

  test('requests from scripts with no origin', async ({ request }) => {
    const res = await request.post('/api/events', { data: valid, headers: BROWSER })
    expect(res.status()).toBe(403)
  })

  test('bodies that are too large', async ({ request, baseURL }) => {
    const res = await request.post('/api/events', { data: 'x'.repeat(9000), headers: { ...BROWSER, origin: baseURL!, 'content-type': 'application/json' } })
    expect(res.status()).toBe(413)
  })

  test('events that fail the checks', async ({ request, baseURL }) => {
    const bad = { events: [{ ...valid.events[0], name: 'paid' }] }
    const res = await request.post('/api/events', { data: bad, headers: { ...BROWSER, origin: baseURL! } })
    expect(res.status()).toBe(400)
  })

  test('nothing from bots, quietly', async ({ request, baseURL }) => {
    const res = await request.post('/api/events', { data: valid, headers: { origin: baseURL!, 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' } })
    expect(res.status()).toBe(202)
    expect(await res.json()).toEqual({ accepted: 0 })
  })

  test('and saves a repeated event only once', async ({ request, baseURL }) => {
    const send = () => request.post('/api/events', { data: { events: [{ ...valid.events[0], id: crypto.randomUUID() }] }, headers: { ...BROWSER, origin: baseURL! } })
    const once = { events: [{ ...valid.events[0], id: crypto.randomUUID() }] }
    const post = () => request.post('/api/events', { data: once, headers: { ...BROWSER, origin: baseURL! } })
    expect(await (await post()).json()).toEqual({ accepted: 1 })
    expect(await (await post()).json()).toEqual({ accepted: 0 })
    expect(await (await send()).json()).toEqual({ accepted: 1 })
  })
})

test('a visitor given the copy cached for someone else keeps their own address', async ({ page, request }) => {
  // Netlify keeps one copy of the page whatever the link's tags, so the first visitor's page is served to the next
  const cached = await request.get('/?ref=stranger&fbclid=stranger-click-id')
  const html = await cached.text()
  expect(html.includes('stranger')).toBe(false)
  await page.route((url) => url.pathname === '/', (route) => route.fulfill({ contentType: 'text/html', body: html }))
  await page.goto('/')
  // The cart link's count appears once the page's script runs, which is when a stray address would be put back
  await expect(page.getByRole('link', { name: /^Cart, \d+ books?$/ })).toBeVisible()
  expect(new URL(page.url()).search).toBe('')
})
