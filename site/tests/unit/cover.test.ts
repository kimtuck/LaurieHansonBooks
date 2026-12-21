import { describe, expect, it } from 'vitest'
import type { CatalogBook } from '#shared/catalog'
import { coverLabel, placeholderCover, splitTitle } from '~/utils/cover'
import snapshot from '../../server/data/catalog-snapshot.json'

const books = snapshot.books as CatalogBook[]
const book = (slug: string) => structuredClone(books.find((b) => b.slug === slug)!)
const withAvailability = (b: CatalogBook, availability: 'available' | 'preorder' | 'coming_soon'): CatalogBook => ({ ...b, print: { ...b.print!, availability } })

describe('splitTitle', () => {
  it('keeps a one-word title whole', () => expect(splitTitle('Treasure')).toEqual(['Treasure']))
  it('splits evenly', () => expect(splitTitle('The Dog Who Came Home')).toEqual(['The Dog', 'Who Came', 'Home']))
  it('splits into at most two lines when asked', () => expect(splitTitle('The Dog Who Came Home', 2)).toEqual(['The Dog Who', 'Came Home']))
})

describe('placeholderCover', () => {
  it("keeps Cara's lettering as designed while on pre-order", () => {
    expect(placeholderCover(book('cara-nose-it-all'))).toEqual({ lines: ['Cara', 'Nose It All'], fontSize: 46, topBand: 'COMING SOON', bottomBand: 'PRE-ORDER NOW' })
  })

  it('drops the pre-order band once released', () => {
    const cover = placeholderCover(withAvailability(book('cara-nose-it-all'), 'available'))
    expect(cover.topBand).toBeNull()
    expect(cover.bottomBand).toBeNull()
  })

  it('says only "coming soon" before pre-orders open', () => {
    const cover = placeholderCover(withAvailability(book('cara-nose-it-all'), 'coming_soon'))
    expect([cover.topBand, cover.bottomBand]).toEqual(['COMING SOON', null])
  })

  it("uses a new book's own title, shrunk to fit", () => {
    const cover = placeholderCover({ ...book('treasures-gift'), slug: 'new-book', title: 'Treasure and the Extraordinarily Long Winter' })
    expect(cover.lines.join(' ')).toBe('Treasure and the Extraordinarily Long Winter')
    expect(cover.lines.length).toBeLessThanOrEqual(3)
    const longest = Math.max(...cover.lines.map((l) => l.length))
    expect(longest * 0.55 * cover.fontSize).toBeLessThanOrEqual(280)
  })
})

describe('coverLabel', () => {
  it.each([
    ['good-girl-karma', 'Good Girl, Karma: an illustration from the book'],
    ['treasures-gift', "Cover of Treasure's Gift"],
    ['cara-nose-it-all', 'Cara Nose It All. Coming soon, pre-order now'],
  ])('%s', (slug, label) => expect(coverLabel(book(slug))).toBe(label))

  it('marks a placeholder cover as one', () => {
    expect(coverLabel(withAvailability(book('cara-nose-it-all'), 'available'))).toBe('Cara Nose It All (cover to come)')
  })
})
