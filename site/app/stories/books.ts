/**
 * Sample books for stories, taken from the built-in catalog copy so they always match the migrations
 * (a database test checks that). Variations are made from these, never typed out again.
 */
import type { CatalogBook } from '#shared/catalog'
import snapshot from '../../server/data/catalog-snapshot.json'

export const catalogBooks = snapshot.books as CatalogBook[]

const bySlug = (slug: string) => {
  const book = catalogBooks.find((b) => b.slug === slug)
  if (!book) throw new Error(`No book "${slug}" in the catalog snapshot`)
  return structuredClone(book)
}

export const karma = bySlug('good-girl-karma')
export const treasure = bySlug('treasures-gift')
export const cara = bySlug('cara-nose-it-all')

/** Cara after release: the same book, now available at its normal price. */
export const caraReleased: CatalogBook = { ...structuredClone(cara), print: { ...cara.print!, availability: 'available' } }

/** A book this site doesn't have a cover for yet, to show the fallback. */
export const unknownBook: CatalogBook = {
  ...structuredClone(treasure),
  slug: 'a-future-book',
  title: 'A Future Book With a Long Title',
  award: null,
  illustrator: null,
}
