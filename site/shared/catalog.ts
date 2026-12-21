/**
 * The storefront's view of the catalog, shared by the server, the pages and the build script.
 * Money is in whole cents. This file has no imports, so `scripts/snapshot-catalog.ts` can run it with plain Node.
 */

export type EditionFormat = 'hardcover' | 'softcover' | 'ebook'
export type Availability = 'available' | 'preorder' | 'coming_soon' | 'retired'

export interface CatalogEdition {
  id: string
  format: EditionFormat
  availability: Availability
  /** Normal selling price */
  priceCents: number | null
  /** Price while the edition is on pre-order */
  preorderPriceCents: number | null
  listPriceCents: number | null
}

export interface CatalogBook {
  slug: string
  title: string
  ageFrom: number
  ageTo: number
  stage: string
  blurb: string
  award: string | null
  illustrator: string | null
  pageCount: number | null
  /** First day of the expected month, e.g. '2027-03-01' */
  expectedRelease: string | null
  /** The signed print edition sold on this site, if any */
  print: CatalogEdition | null
}

export interface Catalog {
  books: CatalogBook[]
  /** 'snapshot' means the database couldn't be reached, and the copy built into the release was used */
  source: 'database' | 'snapshot'
}

/** A row from `books` with its `editions` embedded, as PostgREST (or the database tests) return it. */
export interface BookRow {
  slug: string
  title: string
  age_from: number
  age_to: number
  stage_label: string
  blurb: string
  award: string | null
  illustrator: string | null
  page_count: number | null
  sort_order: number
  expected_release: string | null
  editions: EditionRow[] | null
}

export interface EditionRow {
  id: string
  format: EditionFormat
  availability: Availability
  price_cents: number | null
  preorder_price_cents: number | null
  list_price_cents: number | null
}

/** Columns to ask PostgREST for, matching BookRow. */
export const BOOK_SELECT =
  'slug,title,age_from,age_to,stage_label,blurb,award,illustrator,page_count,sort_order,expected_release,' +
  'editions(id,format,availability,price_cents,preorder_price_cents,list_price_cents)'

const printRank: Record<Availability, number> = { available: 0, preorder: 1, coming_soon: 2, retired: 9 }

/** The print edition to sell: never an e-book or a retired one; available before pre-order before coming soon. */
export function pickPrintEdition(editions: EditionRow[] | null): CatalogEdition | null {
  const candidates = (editions ?? [])
    .filter((e) => e.format !== 'ebook' && e.availability !== 'retired')
    .sort((a, b) => printRank[a.availability] - printRank[b.availability] || a.format.localeCompare(b.format))
  const e = candidates[0]
  if (!e) return null
  return {
    id: e.id,
    format: e.format,
    availability: e.availability,
    priceCents: e.price_cents,
    preorderPriceCents: e.preorder_price_cents,
    listPriceCents: e.list_price_cents,
  }
}

export function toCatalogBooks(rows: BookRow[]): CatalogBook[] {
  return [...rows]
    .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title))
    .map((r) => ({
      slug: r.slug,
      title: r.title,
      ageFrom: r.age_from,
      ageTo: r.age_to,
      stage: r.stage_label,
      blurb: r.blurb,
      award: r.award,
      illustrator: r.illustrator,
      pageCount: r.page_count,
      expectedRelease: r.expected_release,
      print: pickPrintEdition(r.editions),
    }))
}

export const isPreorder = (book: CatalogBook) => book.print?.availability === 'preorder'

/** What a buyer pays now: the pre-order price while on pre-order, otherwise the price. Null when it can't be bought. */
export function currentPriceCents(book: CatalogBook): number | null {
  const p = book.print
  if (!p || p.availability === 'coming_soon') return null
  return p.availability === 'preorder' ? (p.preorderPriceCents ?? p.priceCents) : p.priceCents
}

export const ageRange = (book: CatalogBook) => `${book.ageFrom}–${book.ageTo}`

export function formatCents(cents: number): string {
  const dollars = Math.floor(cents / 100)
  const rest = String(cents % 100).padStart(2, '0')
  return `$${dollars.toLocaleString('en-US')}.${rest}`
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** '2027-03-01' → 'March 2027'. Only the month is ever promised. */
export function expectedLabel(isoDate: string | null): string | null {
  const m = isoDate?.match(/^(\d{4})-(\d{2})/)
  if (!m) return null
  const month = MONTHS[Number(m[2]) - 1]
  return month ? `${month} ${m[1]}` : null
}
