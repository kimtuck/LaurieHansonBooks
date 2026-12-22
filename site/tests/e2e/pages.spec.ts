import { expect, test } from '@playwright/test'

/** Stage 2's remaining pages (PG-01, PG-02, PG-04, PG-05, LIB-01), the 404 page, redirects and the sitemap (SEO-04 to SEO-07). */

test.describe('content pages', () => {
  for (const [path, heading] of [
    ['/about', 'About Laurie'],
    ['/signed-copies', 'Signed copies'],
    ['/libraries-and-schools', 'For libraries and schools'],
    ['/contact', 'Contact Laurie'],
    ['/shipping-returns', 'Shipping and returns'],
    ['/privacy', 'Privacy'],
  ] as const) {
    test(`${path} works`, async ({ page }) => {
      const res = await page.goto(path)
      expect(res?.status()).toBe(200)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
      expect(await page.title()).toContain('Laurie Hanson Books')
    })
  }

  test('the libraries page lists each book with its ISBN and list price', async ({ page }) => {
    await page.goto('/libraries-and-schools')
    const treasure = page.getByRole('region', { name: "Treasure's Gift" })
    await expect(treasure).toContainText('9781592986231')
    await expect(treasure).toContainText('$16.95')
    await expect(page.getByLabel("What's it about?")).toHaveValue('bulk')
  })

  test('the about page tells search engines who Laurie is', async ({ page }) => {
    await page.goto('/about')
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}')
    expect(data).toMatchObject({ '@type': 'Person', name: 'Laurie Hanson' })
  })
})

test('a message from the contact form reaches Laurie', async ({ page, request }) => {
  await page.goto('/contact?type=visit')
  await expect(page.getByLabel("What's it about?")).toHaveValue('visit')
  await page.getByLabel('Your name').fill('Ms Reed')
  await page.getByLabel('Your email').fill('reed@school.example')
  await page.getByLabel('School, library or organization (optional)').fill('Lincoln Elementary')
  await page.getByLabel('Message').fill('Could Laurie visit our second graders in April?')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByRole('status')).toContainText('Your message is on its way to Laurie.')
  const m = (await (await request.get('/api/internal/memory')).json()) as { inquiries: { id: string; email: string; type: string }[]; outbox: { inquiryId: string; status: string }[] }
  const saved = m.inquiries.find((i) => i.email === 'reed@school.example')!
  expect(saved.type).toBe('visit')
  expect(m.outbox.find((x) => x.inquiryId === saved.id)?.status).toBe('sent')
})

test('the contact form points out what is missing', async ({ page }) => {
  await page.goto('/contact')
  // Pressed before the page's script is running, the browser would post the form itself (the no-JavaScript path).
  // The cart count appears only once the script has started
  await expect(page.getByRole('link', { name: /^Cart, \d+ books?$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText('Please enter your name.')).toBeVisible()
  await expect(page.getByText('Please write your message.')).toBeVisible()
})

test('turning off visit counting on the privacy page stops events', async ({ page }) => {
  await page.goto('/privacy')
  await page.getByRole('button', { name: 'Turn off visit counting' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Visit counting is off' })).toBeVisible()
  let sent = 0
  page.on('request', (r) => r.url().endsWith('/api/events') && sent++)
  await page.goto('/books')
  await page.waitForTimeout(1500)
  expect(sent).toBe(0)
  await page.goto('/privacy')
  await page.getByRole('button', { name: 'Turn visit counting back on' }).click()
})

test.describe('addresses', () => {
  for (const [from, to] of [
    ['/GoodGirlKarma', '/books/good-girl-karma'],
    ['/TreasuresGift', '/books/treasures-gift'],
    ['/Purchase', '/books'],
    ['/About?utm_source=x', '/about?utm_source=x'],
  ] as const) {
    test(`${from} moves permanently to ${to}`, async ({ request }) => {
      const res = await request.get(from, { maxRedirects: 0 })
      expect(res.status()).toBe(301)
      expect(res.headers().location).toBe(to)
    })
  }

  test('an unknown page is a real 404, with helpful links', async ({ page }) => {
    const res = await page.goto('/no-such-page')
    expect(res?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("We can't find that page")
    await expect(page.getByRole('navigation', { name: 'Helpful links' }).getByRole('link')).toHaveCount(4)
  })

  test('the sitemap lists every book and no checkout pages', async ({ request }) => {
    const res = await request.get('/sitemap.xml')
    expect(res.headers()['content-type']).toContain('application/xml')
    const xml = await res.text()
    expect(xml).toContain('/books/cara-nose-it-all</loc>')
    expect(xml).not.toContain('/checkout')
  })
})
