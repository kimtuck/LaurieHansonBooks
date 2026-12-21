import { expect, test } from '@playwright/test'
import { DOWN_URL } from '../../playwright.config'

test.describe('front page', () => {
  test('shows the three books, in age order, with prices from the catalog', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('A book for every age, from toddler to teen.')

    const rows = page.locator('article.row')
    await expect(rows).toHaveCount(3)
    await expect(rows.locator('h3')).toHaveText(['Good Girl, Karma', "Treasure's Gift", 'Cara Nose It All'])

    const karma = page.locator('#good-girl-karma')
    await expect(karma.locator('.price')).toHaveText('$5.00')
    await expect(karma).toContainText('List price $13.95')
    await expect(karma.getByRole('link', { name: 'Get a signed copy: Good Girl, Karma' })).toHaveAttribute('href', '/books/good-girl-karma')

    await expect(page.locator('#treasures-gift .price')).toHaveText('$5.00')
    await expect(page.locator('#treasures-gift')).toContainText('Illustrated by Darcy Bell-Myers')

    const cara = page.locator('#cara-nose-it-all')
    await expect(cara).toContainText('Coming soon · Expected March 2027')
    await expect(cara).toContainText('Signed copy, pre-order price')
    await expect(cara.locator('.price')).toHaveText('$15.95')
    await expect(cara).toContainText('List price $17.95')
    await expect(cara.getByRole('link', { name: 'Pre-order: Cara Nose It All' })).toBeVisible()

    await expect(page.getByText('Ordering is briefly unavailable')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('each book on the shelf leads to its place in the list', async ({ page }) => {
    await page.goto('/')
    await page.locator('.shelf a.book[href="#cara-nose-it-all"]').click()
    await expect(page).toHaveURL(/#cara-nose-it-all$/)
    await expect(page.locator('#cara-nose-it-all')).toBeInViewport()
  })

  test('covers have text alternatives', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('img', { name: 'Cara Nose It All. Coming soon, pre-order now' }).first()).toBeVisible()
  })

  test('an unknown address shows the not-found page', async ({ page }) => {
    const res = await page.goto('/books/no-such-book')
    expect(res?.status()).toBe(404)
    await expect(page.getByRole('heading', { name: "We can't find that page" })).toBeVisible()
  })
})

test.describe('front page with the database unreachable', () => {
  test('still shows the books and prices, and says ordering is paused', async ({ page }) => {
    await page.goto(DOWN_URL + '/')
    await expect(page.getByRole('status')).toHaveText('Ordering is briefly unavailable. Please try again in a few minutes.')
    await expect(page.locator('article.row h3')).toHaveText(['Good Girl, Karma', "Treasure's Gift", 'Cara Nose It All'])
    await expect(page.locator('#cara-nose-it-all .price')).toHaveText('$15.95')
  })
})
