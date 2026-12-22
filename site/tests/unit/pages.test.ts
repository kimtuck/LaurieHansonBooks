import { describe, expect, it } from 'vitest'
import { redirectFor } from '#shared/redirects'
import { sitemapXml } from '#shared/sitemap'
import { parseContact } from '#shared/contact'
import { bookData } from '#shared/structured'
import { snapshotBooks } from '../../server/utils/catalog'

/** Redirects from the old site (SEO-04), the sitemap (SEO-05), structured data (SEO-07) and the contact form's checks (PG-04). */

describe('redirectFor', () => {
  it.each([
    ['/GoodGirlKarma', '/books/good-girl-karma'],
    ['/goodgirlkarma/', '/books/good-girl-karma'],
    ['/TreasuresGift', '/books/treasures-gift'],
    ['/Purchase', '/books'],
    ['/purchase', '/books'],
    ['/About', '/about'],
    ['/books/', '/books'],
    ['/books/Treasures-Gift', '/books/treasures-gift'],
  ])('sends %s to %s', (from, to) => {
    expect(redirectFor(from)).toBe(to)
  })
  it.each(['/', '/books', '/books/treasures-gift', '/order/abc', '/no-such-page'])('leaves %s alone', (path) => {
    expect(redirectFor(path)).toBeNull()
  })
})

it('the sitemap lists the public pages and every book, but not cart, checkout or orders', () => {
  const xml = sitemapXml('https://example.test/', ['good-girl-karma', 'cara-nose-it-all'])
  expect(xml).toContain('<loc>https://example.test/</loc>')
  expect(xml).toContain('<loc>https://example.test/books/cara-nose-it-all</loc>')
  expect(xml).toContain('<loc>https://example.test/privacy</loc>')
  expect(xml).not.toMatch(/cart|checkout|order\/|admin/)
})

it('structured data offers a book at today’s price, as a pre-order where it is one', () => {
  const cara = snapshotBooks().find((b) => b.slug === 'cara-nose-it-all')!
  const [book, crumbs] = bookData(cara, 'https://example.test') as unknown as [Record<string, any>, Record<string, any>]
  expect(book.offers).toMatchObject({ price: '15.95', priceCurrency: 'USD', availability: 'https://schema.org/PreOrder' })
  expect(book.author.name).toBe('Laurie Hanson')
  expect(crumbs.itemListElement).toHaveLength(3)
})

describe('parseContact', () => {
  const valid = { type: 'bulk', name: ' Ms Reed ', email: ' Reed@School.example ', organization: '', message: ' 30 copies, please ', page: '/libraries-and-schools' }
  it('tidies a good message', () => {
    expect(parseContact(valid)).toEqual({ ok: true, contact: { type: 'bulk', name: 'Ms Reed', email: 'reed@school.example', organization: null, message: '30 copies, please', page: '/libraries-and-schools', website: '' } })
  })
  it('names each field that needs fixing', () => {
    const r = parseContact({ ...valid, name: '', email: 'nope', message: '' })
    expect(r.ok).toBe(false)
    expect(!r.ok && Object.keys(r.fields).sort()).toEqual(['email', 'message', 'name'])
  })
})
