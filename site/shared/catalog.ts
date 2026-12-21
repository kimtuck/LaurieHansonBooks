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
  isbn: string | null
  /** As printed on the book, e.g. 'Hardcover'. Null while the format isn't settled */
  binding: string | null
  publisher: string | null
  publishedYear: number | null
  dimensions: string | null
}

/** Somewhere else to buy or borrow the book (PRD CH-02 to CH-05) */
export interface RetailLink {
  editionId: string
  /** Lowercase name, also the analytics destination: 'amazon', 'library', ... */
  seller: string
  label: string
  url: string
}

export interface CatalogBook {
  slug: string
  title: string
  ageFrom: number
  ageTo: number
  stage: string
  blurb: string
  /** Paragraphs separated by a blank line; null shows the blurb instead */
  description: string | null
  storyType: string | null
  award: string | null
  illustrator: string | null
  pageCount: number | null
  /** First day of the expected month, e.g. '2027-03-01' */
  expectedRelease: string | null
  seoTitle: string | null
  seoDescription: string | null
  /** The signed print edition sold on this site, if any */
  print: CatalogEdition | null
  /** Other sellers, across the book's editions that aren't retired, in display order */
  links: RetailLink[]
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
  description: string | null
  story_type: string | null
  award: string | null
  illustrator: string | null
  page_count: number | null
  sort_order: number
  expected_release: string | null
  seo_title: string | null
  seo_description: string | null
  editions: EditionRow[] | null
}

export interface EditionRow {
  id: string
  format: EditionFormat
  availability: Availability
  price_cents: number | null
  preorder_price_cents: number | null
  list_price_cents: number | null
  isbn: string | null
  binding: string | null
  publisher: string | null
  published_year: number | null
  dimensions: string | null
  retail_links: RetailLinkRow[] | null
}

export interface RetailLinkRow {
  seller: string
  label: string
  url: string
  sort_order: number
}

/** Columns to ask PostgREST for, matching BookRow. */
export const BOOK_SELECT =
  'slug,title,age_from,age_to,stage_label,blurb,description,story_type,award,illustrator,page_count,sort_order,expected_release,' +
  'seo_title,seo_description,' +
  'editions(id,format,availability,price_cents,preorder_price_cents,list_price_cents,isbn,binding,publisher,published_year,dimensions,' +
  'retail_links(seller,label,url,sort_order))'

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
    isbn: e.isbn,
    binding: e.binding,
    publisher: e.publisher,
    publishedYear: e.published_year,
    dimensions: e.dimensions,
  }
}

/** Links from every edition that isn't retired, by sort order then seller. */
export function collectLinks(editions: EditionRow[] | null): RetailLink[] {
  return (editions ?? [])
    .filter((e) => e.availability !== 'retired')
    .flatMap((e) => (e.retail_links ?? []).map((l) => ({ ...l, editionId: e.id })))
    .sort((a, b) => a.sort_order - b.sort_order || a.seller.localeCompare(b.seller))
    .map(({ editionId, seller, label, url }) => ({ editionId, seller, label, url }))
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
      description: r.description,
      storyType: r.story_type,
      award: r.award,
      illustrator: r.illustrator,
      pageCount: r.page_count,
      expectedRelease: r.expected_release,
      seoTitle: r.seo_title,
      seoDescription: r.seo_description,
      print: pickPrintEdition(r.editions),
      links: collectLinks(r.editions),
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

/** The plain-language age and reading label (CHO-03), e.g. 'Ages 2–5: read aloud'. */
export const ageLabel = (book: CatalogBook) => `Ages ${ageRange(book)}: ${book.stage}`

/** The description's paragraphs, or the blurb when there is none. */
export const paragraphs = (book: CatalogBook) =>
  (book.description ?? book.blurb)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)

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
