/**
 * Prices, shipping and tax for a cart (PRD CHK-05, CHK-10, CHK-11, CHK-16; TECHNICAL_DESIGN §5).
 * Runs on the server only for anything charged: the browser's prices are for display. The database's
 * `create_pending_order` repeats this calculation, and a database test checks that the two agree.
 * Money is in whole cents. No imports, so it runs anywhere.
 */

/** What the browser keeps in local storage, one line per edition. Each copy has its own dedication (CHK-03). */
export interface CartLine {
  editionId: string
  /** One entry per copy: the dedication, or '' for Laurie's signature only */
  dedications: string[]
  /** The price last shown for one copy. Display only, never charged; used to point out a change (CHK-16) */
  shownPriceCents?: number
}

/** An edition as pricing needs it */
export interface PricedEdition {
  id: string
  bookSlug: string
  bookTitle: string
  format: 'hardcover' | 'softcover' | 'ebook'
  availability: 'available' | 'preorder' | 'coming_soon' | 'retired'
  priceCents: number | null
  preorderPriceCents: number | null
  /** First day of the expected month, for pre-orders */
  expectedRelease: string | null
}

export interface TaxRate {
  /** Two-letter US state code */
  place: string
  /** Rate in millionths, so the sums are exact: 6.875% is 68750 */
  rateMillionths: number
  books: boolean
  shipping: boolean
  ebooks: boolean
}

export interface PricingData {
  editions: PricedEdition[]
  shipping: { baseCents: number; perBookCents: number }
  settings: { maxCopiesPerOrder: number; maxDedicationLength: number; noTaxConfirmed: boolean }
  taxRates: TaxRate[]
}

export type LineProblem = 'unavailable' | 'dedication_too_long'

export interface QuoteLine {
  editionId: string
  bookSlug: string
  bookTitle: string
  format: PricedEdition['format']
  preorder: boolean
  expectedRelease: string | null
  quantity: number
  dedications: string[]
  unitPriceCents: number
  lineCents: number
  /** The price the browser showed before, when it differs from today's */
  priceChangedFromCents: number | null
  problem: LineProblem | null
}

export interface Quote {
  lines: QuoteLine[]
  copies: number
  booksCents: number
  shippingCents: number
  /** Null until a shipping state is known */
  taxCents: number | null
  /** Books + shipping + tax (tax counted as 0 while unknown) */
  totalCents: number
  maxCopies: number
  maxDedicationLength: number
  overLimit: boolean
  /** True when every line can be bought and the cart is within the limit */
  ok: boolean
}

/** Price of one copy today, or null when it can't be bought */
export function unitPrice(e: PricedEdition): number | null {
  if (e.availability === 'available') return e.priceCents
  if (e.availability === 'preorder') return e.preorderPriceCents ?? e.priceCents
  return null
}

/** Trim and tidy a dedication the way the database stores it: no surrounding space, line breaks kept, at most 3 */
export function cleanDedication(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

/** Shipping: the base charge plus one per printed book. E-books ship free; an order with no print copies has no shipping */
export function shippingFor(printCopies: number, rule: PricingData['shipping']): number {
  return printCopies > 0 ? rule.baseCents + rule.perBookCents * printCopies : 0
}

export function taxFor(state: string | null, booksPrint: number, booksEbook: number, shipping: number, rates: TaxRate[]): number | null {
  if (!state) return null
  const rate = rates.find((r) => r.place === state.toUpperCase())
  if (!rate) return 0
  const taxable = (rate.books ? booksPrint : 0) + (rate.ebooks ? booksEbook : 0) + (rate.shipping ? shipping : 0)
  // Whole numbers only, rounded half up, exactly as the database does it
  return Math.floor((taxable * rate.rateMillionths + 500_000) / 1_000_000)
}

/** Price a cart against today's data. Unknown or unsellable lines are kept, marked, and left out of the totals. */
export function priceCart(cart: CartLine[], data: PricingData, shipState: string | null = null): Quote {
  const byId = new Map(data.editions.map((e) => [e.id, e]))
  const lines: QuoteLine[] = []
  for (const line of cart) {
    const e = byId.get(line.editionId)
    const price = e ? unitPrice(e) : null
    const dedications = line.dedications.map(cleanDedication)
    const quantity = dedications.length
    if (!e || price === null) {
      lines.push({
        editionId: line.editionId,
        bookSlug: e?.bookSlug ?? '',
        bookTitle: e?.bookTitle ?? 'A book no longer sold here',
        format: e?.format ?? 'softcover',
        preorder: false,
        expectedRelease: null,
        quantity,
        dedications,
        unitPriceCents: 0,
        lineCents: 0,
        priceChangedFromCents: null,
        problem: 'unavailable',
      })
      continue
    }
    const tooLong = dedications.some((d) => d.length > data.settings.maxDedicationLength)
    lines.push({
      editionId: e.id,
      bookSlug: e.bookSlug,
      bookTitle: e.bookTitle,
      format: e.format,
      preorder: e.availability === 'preorder',
      expectedRelease: e.availability === 'preorder' ? e.expectedRelease : null,
      quantity,
      dedications,
      unitPriceCents: price,
      lineCents: price * quantity,
      priceChangedFromCents: line.shownPriceCents !== undefined && line.shownPriceCents !== price ? line.shownPriceCents : null,
      problem: tooLong ? 'dedication_too_long' : null,
    })
  }
  const sellable = lines.filter((l) => l.problem !== 'unavailable' && l.quantity > 0)
  const copies = sellable.reduce((n, l) => n + l.quantity, 0)
  const printLines = sellable.filter((l) => l.format !== 'ebook')
  const booksPrint = printLines.reduce((n, l) => n + l.lineCents, 0)
  const booksEbook = sellable.filter((l) => l.format === 'ebook').reduce((n, l) => n + l.lineCents, 0)
  const shippingCents = shippingFor(printLines.reduce((n, l) => n + l.quantity, 0), data.shipping)
  const taxCents = taxFor(shipState, booksPrint, booksEbook, shippingCents, data.taxRates)
  const overLimit = copies > data.settings.maxCopiesPerOrder
  return {
    lines,
    copies,
    booksCents: booksPrint + booksEbook,
    shippingCents,
    taxCents,
    totalCents: booksPrint + booksEbook + shippingCents + (taxCents ?? 0),
    maxCopies: data.settings.maxCopiesPerOrder,
    maxDedicationLength: data.settings.maxDedicationLength,
    overLimit,
    ok: copies > 0 && !overLimit && lines.every((l) => l.problem === null),
  }
}

/** US states and territories PayPal ships to, for the address form */
export const US_STATES: [string, string][] = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'],
  ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'], ['GA', 'Georgia'],
  ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'],
  ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'],
  ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'],
  ['NE', 'Nebraska'], ['NV', 'Nevada'], ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'],
  ['NY', 'New York'], ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'],
  ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'],
  ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'],
  ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'], ['PR', 'Puerto Rico'], ['GU', 'Guam'],
  ['VI', 'U.S. Virgin Islands'], ['AS', 'American Samoa'], ['MP', 'Northern Mariana Islands'],
  ['AA', 'Armed Forces Americas'], ['AE', 'Armed Forces Europe'], ['AP', 'Armed Forces Pacific'],
]
