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

/**
 * A book this site doesn't have a cover, pages or details for yet, to show the fallbacks. Made from Treasure's Gift,
 * so everything that belongs to that book is cleared: its description, details and Amazon link.
 */
export const unknownBook: CatalogBook = {
  ...structuredClone(treasure),
  slug: 'a-future-book',
  title: 'A Future Book With a Long Title',
  description: null,
  storyType: null,
  award: null,
  illustrator: null,
  pageCount: null,
  seoTitle: null,
  seoDescription: null,
  print: { ...structuredClone(treasure.print!), isbn: null, binding: null, publisher: null, publishedYear: null, dimensions: null },
  links: [],
}

/** Treasure's Gift with a second seller, as a library catalog link will look once Laurie supplies one (CH-03, CH-06). */
export const treasureWithLibrary: CatalogBook = {
  ...structuredClone(treasure),
  links: [
    ...structuredClone(treasure.links),
    { editionId: treasure.print!.id, seller: 'library', label: 'Library catalog', url: 'https://example.org/catalog/treasures-gift' },
  ],
}
