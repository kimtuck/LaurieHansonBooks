import { expect, test, type Page } from '@playwright/test'
import type { BrowserEvent, EventBatch } from '#shared/analytics/events'

/** Email signups (PRD WEB-05, NEW-02, MKT-01). The test server uses the memory store and has no MailerLite key. */

const collectEvents = (page: Page) => {
  const events: BrowserEvent[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/api/events') && r.method() === 'POST') events.push(...(JSON.parse(r.postData() ?? '{}') as EventBatch).events)
  })
  return events
}

test('the pre-order book offers "email me when it\'s out", saves it, and records the signup without the address', async ({ page }) => {
  const events = collectEvents(page)
  await page.goto('/?utm_source=facebook&utm_medium=social&utm_campaign=cara-preorder')
  await page.getByRole('link', { name: "Or email me when it's out" }).click()
  await expect(page).toHaveURL(/\/books\/cara-nose-it-all#notify$/)

  const notify = page.locator('#notify')
  await expect(notify.getByRole('heading', { name: "Email me when it's out" })).toBeVisible()
  await expect(notify).toContainText('expected March 2027')

  const sent = page.waitForRequest((r) => r.url().endsWith('/api/signup'))
  await notify.getByLabel('Your email address').fill('  Reader@Example.com ')
  await notify.getByRole('button', { name: 'Email me' }).click()
  await expect(notify.getByRole('status')).toContainText('Please check your inbox')

  // The visit's source goes with the signup, so the list shows what brought people in
  expect((await sent).postDataJSON()).toMatchObject({
    interest: 'cara-nose-it-all',
    page: '/books/cara-nose-it-all',
    source: 'facebook',
    medium: 'social',
    campaign: 'cara-preorder',
  })
  await expect.poll(() => events.filter((e) => e.name === 'signup')).toHaveLength(1)
  const signup = events.find((e) => e.name === 'signup')!
  expect(signup).toMatchObject({ book: 'cara-nose-it-all', page: '/books/cara-nose-it-all' })
  expect(JSON.stringify(signup)).not.toContain('example.com')
})

test('a mistyped address is pointed out, and nothing is sent', async ({ page }) => {
  await page.goto('/')
  let posted = false
  page.on('request', (r) => r.url().endsWith('/api/signup') && (posted = true))
  const form = page.locator('section', { has: page.getByRole('heading', { name: 'News from Laurie' }) })
  const input = form.getByLabel('Your email address')
  await input.fill('reader-at-example.com')
  await form.getByRole('button', { name: 'Sign up' }).click()
  await expect(form.getByRole('alert')).toHaveText('Please enter a whole email address, like name@example.com.')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(posted).toBe(false)
})

test('the server refuses a signup from another site', async ({ request }) => {
  const res = await request.post('/api/signup', {
    headers: { origin: 'https://elsewhere.example', 'sec-fetch-site': 'cross-site' },
    data: { email: 'a@example.com', interest: 'newsletter', page: '/' },
  })
  expect(res.status()).toBe(403)
})

test('works without JavaScript: the browser posts the form and lands on the thank-you page', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/')
  const form = page.locator('section', { has: page.getByRole('heading', { name: 'News from Laurie' }) })
  await form.getByLabel('Your email address').fill('no-script@example.com')
  await form.getByRole('button', { name: 'Sign up' }).click()
  await expect(page).toHaveURL(/\/signed-up$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Please check your inbox')
  await context.close()
})
