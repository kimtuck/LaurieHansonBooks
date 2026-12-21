import { describe, expect, it } from 'vitest'
import { ageChoices, recommend } from '#shared/choose'
import type { CatalogBook } from '#shared/catalog'
import { snapshotBooks } from '../../server/utils/catalog'

/** The three books as launched: 2–5, 5–8 and 8–18 */
const books = snapshotBooks()
const slugOf = (r: ReturnType<typeof recommend>) => (r.kind === 'book' ? r.book.slug : r.kind)

describe('who is this for?', () => {
  it('offers every age the books cover', () => {
    expect(ageChoices(books)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18])
  })

  it.each([
    [2, 'good-girl-karma'],
    [4, 'good-girl-karma'],
    [6, 'treasures-gift'],
    [12, 'cara-nose-it-all'],
    [18, 'cara-nose-it-all'],
  ])('age %i gets one book straight away: %s', (age, slug) => {
    expect(slugOf(recommend(books, age))).toBe(slug)
  })

  it('asks how they will read it where two books meet, and answers by the reply', () => {
    expect(recommend(books, 5)).toMatchObject({ kind: 'ask', together: { slug: 'good-girl-karma' }, alone: { slug: 'treasures-gift' } })
    expect(slugOf(recommend(books, 5, 'together'))).toBe('good-girl-karma')
    expect(slugOf(recommend(books, 5, 'alone'))).toBe('treasures-gift')
    expect(slugOf(recommend(books, 8, 'together'))).toBe('treasures-gift')
    expect(slugOf(recommend(books, 8, 'alone'))).toBe('cara-nose-it-all')
  })

  it('suggests the nearest book for an age no book covers, and says so', () => {
    expect(recommend(books, 1)).toMatchObject({ kind: 'book', book: { slug: 'good-girl-karma' }, closest: true })
    expect(recommend(books, 30)).toMatchObject({ kind: 'book', book: { slug: 'cara-nose-it-all' }, closest: true })
  })

  it('leaves out a retired book', () => {
    const retired = books.map((b): CatalogBook => (b.slug === 'good-girl-karma' ? { ...b, print: { ...b.print!, availability: 'retired' } } : b))
    expect(slugOf(recommend(retired, 5))).toBe('treasures-gift')
    expect(ageChoices(retired)[0]).toBe(5)
  })

  it('copes with an empty catalog', () => {
    expect(recommend([], 5)).toEqual({ kind: 'none' })
    expect(ageChoices([])).toEqual([])
  })
})
