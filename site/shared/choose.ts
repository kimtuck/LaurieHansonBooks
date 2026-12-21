import type { CatalogBook } from './catalog'

/**
 * The "Who is this for?" guide (PRD CHO-02): the child's age, then, only when two books fit that age, whether they'll
 * read it with someone or on their own. Works from the catalog's age ranges, so a new book joins automatically.
 */

export type Reading = 'together' | 'alone'

export type Recommendation =
  /** `closest`: no book covers this age, so this is the nearest one */
  | { kind: 'book'; book: CatalogBook; closest: boolean }
  /** Two books fit; the answer to "together or alone?" decides */
  | { kind: 'ask'; together: CatalogBook; alone: CatalogBook }
  | { kind: 'none' }

const onSale = (books: CatalogBook[]) => books.filter((b) => b.print?.availability !== 'retired')

/** Every age from the youngest book's lower bound to the oldest book's upper bound. */
export function ageChoices(books: CatalogBook[]): number[] {
  const list = onSale(books)
  if (!list.length) return []
  const from = Math.min(...list.map((b) => b.ageFrom))
  const to = Math.max(...list.map((b) => b.ageTo))
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

export function recommend(books: CatalogBook[], age: number, reading?: Reading): Recommendation {
  const list = onSale(books)
  if (!list.length) return { kind: 'none' }

  // Youngest first, so "together" picks the book meant for younger readers
  const fits = list.filter((b) => b.ageFrom <= age && age <= b.ageTo).sort((a, b) => a.ageFrom - b.ageFrom || a.ageTo - b.ageTo)
  if (fits.length === 0) {
    const distance = (b: CatalogBook) => (age < b.ageFrom ? b.ageFrom - age : age - b.ageTo)
    const nearest = [...list].sort((a, b) => distance(a) - distance(b))[0]!
    return { kind: 'book', book: nearest, closest: true }
  }
  if (fits.length === 1) return { kind: 'book', book: fits[0]!, closest: false }

  const together = fits[0]!
  const alone = fits[fits.length - 1]!
  if (!reading) return { kind: 'ask', together, alone }
  return { kind: 'book', book: reading === 'together' ? together : alone, closest: false }
}
