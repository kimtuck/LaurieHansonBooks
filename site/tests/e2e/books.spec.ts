import { expect, test, type Page } from '@playwright/test'
import type { BrowserEvent, EventBatch } from '#shared/analytics/events'

/** The book pages and the books list (PRD BK-01 to BK-05, CHO-01 to CHO-03, CH-02 to CH-05). */

const watchErrors = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  return errors
}

/** Every event the page sends from now on, as the server receives them. */
const collectEvents = (page: Page) => {
  const events: BrowserEvent[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/api/events') && r.method() === 'POST') events.push(...(JSON.parse(r.postData() ?? '{}') as EventBatch).events)
  })
  return events
}

test.describe('a book page', () => {
  test('shows the book, every way to buy it, a look inside and its details', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/books/treasures-gift')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("Treasure's Gift")
    await expect(page.getByText('Ages 5–8: new readers').first()).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')).toHaveText(['Home', 'Books', "Treasure's Gift"])

    const buy = page.locator('#buy')
    await expect(buy).toContainText('$5.00')
    await expect(buy).toContainText('List price $16.95')
    await expect(buy.getByRole('button', { name: 'Add to cart' })).toBeEnabled()

    const amazon = buy.getByRole('link', { name: "Amazon (Treasure's Gift, opens in a new tab)" })
    await expect(amazon).toHaveAttribute('href', 'https://www.amazon.com/Treasures-Gift-Laurie-Hanson/dp/1592986234')
    await expect(amazon).toHaveAttribute('target', '_blank')

    const details = page.locator('dl')
    await expect(details).toContainText('ISBN9781592986231')
    await expect(details).toContainText('FormatHardcover')
    await expect(details).toContainText('Illustrated byDarcy Bell-Myers')
    await expect(page.getByRole('heading', { name: 'About the book' })).toBeVisible()
    await expect(page.getByText('Treasure has a plan!', { exact: false })).toBeVisible()

    await expect(page.getByRole('heading', { name: 'More from Laurie' })).toBeVisible()
    await expect(page.locator('.others a')).toHaveCount(2)
    expect(errors).toEqual([])
  })

  test('hides a seller the book has no link for (CH-05)', async ({ page }) => {
    await page.goto('/books/good-girl-karma')
    await expect(page.locator('#buy')).not.toContainText('Also available from')
    await expect(page.locator('#buy a[target="_blank"]')).toHaveCount(0)
  })

  test('the look inside moves only when the reader asks', async ({ page }) => {
    await page.goto('/books/good-girl-karma')
    const gallery = page.getByRole('region', { name: /Pages from Good Girl, Karma/ })
    await expect(gallery.getByRole('img')).toHaveCount(4)
    await expect(page.getByText('Page 1 of 4')).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(page.getByText('Page 1 of 4')).toBeVisible()

    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByText('Page 2 of 4')).toBeVisible()
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByText('End of the preview')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()
    await expect(gallery.getByRole('link', { name: 'Get a signed copy' })).toBeInViewport()
    await page.getByRole('button', { name: 'Previous' }).click()
    await expect(page.getByText('Page 4 of 4')).toBeVisible()
  })

  test('the pre-order book shows its pre-order price, the expected month and what is still unknown', async ({ page }) => {
    await page.goto('/books/cara-nose-it-all')
    const buy = page.locator('#buy')
    await expect(buy.getByRole('heading', { name: 'Pre-order a signed copy' })).toBeVisible()
    await expect(buy).toContainText('$15.95')
    await expect(buy).toContainText('List price $17.95')
    await expect(buy).toContainText('expected March 2027')
    await expect(buy.getByRole('button', { name: 'Pre-order' })).toBeEnabled()
    await expect(page.locator('dl')).toContainText('FormatTo be announced')
    await expect(page.locator('dl')).toContainText('ExpectedMarch 2027')
    await expect(page.getByText('More about the story is coming soon.')).toBeVisible()
    // No pages to show yet
    await expect(page.getByRole('heading', { name: 'Take a look inside' })).toHaveCount(0)
  })

  test('works without JavaScript: the text, prices and pages are all in the HTML (NFR-13)', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto('/books/good-girl-karma')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Good Girl, Karma')
    await expect(page.locator('#buy')).toContainText('$5.00')
    await expect(page.locator('.slide img')).toHaveCount(4)
    await context.close()
  })

  test('records a book view, and a click through to Amazon with the edition', async ({ page, context }) => {
    await context.route('https://www.amazon.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Amazon</title>' }))
    const events = collectEvents(page)
    await page.goto('/books/treasures-gift')
    await expect.poll(() => events.map((e) => e.name).sort()).toEqual(['book_view', 'page_view'])
    expect(events.find((e) => e.name === 'book_view')).toMatchObject({ book: 'treasures-gift', page: '/books/treasures-gift' })

    const popup = page.waitForEvent('popup')
    await page.locator('#buy').getByRole('link', { name: /Amazon/ }).click()
    await (await popup).close()
    await expect.poll(() => events.filter((e) => e.name === 'outbound_click')).toHaveLength(1)
    expect(events.find((e) => e.name === 'outbound_click')).toMatchObject({
      book: 'treasures-gift',
      edition: '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02',
      destination: 'amazon',
    })
  })

  test('moving from one book to another records a view of each', async ({ page }) => {
    const events = collectEvents(page)
    await page.goto('/books/good-girl-karma')
    await page.locator('.others').getByRole('link', { name: /Treasure's Gift/ }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("Treasure's Gift")
    await expect.poll(() => events.filter((e) => e.name === 'book_view').map((e) => e.book)).toEqual(['good-girl-karma', 'treasures-gift'])
  })
})

test.describe('the books list', () => {
  test('compares every book side by side', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/books')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Find the right book')
    const table = page.getByRole('table', { name: 'The books side by side' })
    const heads = table.getByRole('columnheader')
    await expect(heads).toHaveCount(3)
    for (const [i, name] of ['Good Girl, Karma', "Treasure's Gift", 'Cara Nose It All'].entries()) await expect(heads.nth(i)).toHaveAccessibleName(name)
    const row = (name: string) => table.getByRole('row').filter({ has: page.getByRole('rowheader', { name }) })
    await expect(row('Ages')).toContainText('2–5, read aloud')
    await expect(row('Format')).toContainText('SoftcoverHardcoverTo be announced')
    await expect(row('Signed copy')).toContainText('$15.95 pre-order price, ships March 2027')
    await expect(row('Ways to buy').getByRole('link', { name: /Amazon/ })).toHaveCount(1)
    expect(errors).toEqual([])
  })

  test('suggests a book from the age, asking how they read only when two books fit', async ({ page }) => {
    await page.goto('/books')
    // Choices made before the page's script runs would be lost; the cart's count shows it has started
    await expect(page.getByRole('link', { name: /^Cart, \d+ books?$/ })).toBeVisible()
    const age = page.getByLabel('How old is the reader?')

    await age.selectOption('3')
    await expect(page.getByRole('heading', { level: 3, name: 'Good Girl, Karma' })).toBeVisible()
    await expect(page.getByRole('group', { name: /read it with you/ })).toHaveCount(0)

    await age.selectOption('5')
    const question = page.getByRole('group', { name: 'Will they read it with you, or on their own?' })
    await expect(question).toBeVisible()
    await question.getByLabel('On their own').check()
    await expect(page.getByRole('heading', { level: 3, name: "Treasure's Gift" })).toBeVisible()
    await question.getByLabel('Read together').check()
    await expect(page.getByRole('heading', { level: 3, name: 'Good Girl, Karma' })).toBeVisible()

    await age.selectOption('14')
    await expect(question).toHaveCount(0)
    await page.getByRole('link', { name: 'See the book and pre-order' }).click()
    await expect(page).toHaveURL(/\/books\/cara-nose-it-all$/)
  })
})
