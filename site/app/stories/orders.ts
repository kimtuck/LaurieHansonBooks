/**
 * Sample carts and orders for stories, priced by the real pricing code from the catalog snapshot, so they always
 * match what the site would show.
 */
import { priceCart, type PricingData, type Quote, type QuoteLine } from '#shared/pricing'
import type { OrderView } from '#shared/order'
import { catalogBooks, cara, karma, treasure } from './books'

export const pricing: PricingData = {
  editions: catalogBooks
    .filter((b) => b.print)
    .map((b) => ({
      id: b.print!.id,
      bookSlug: b.slug,
      bookTitle: b.title,
      format: b.print!.format,
      availability: b.print!.availability,
      priceCents: b.print!.priceCents,
      preorderPriceCents: b.print!.preorderPriceCents,
      expectedRelease: b.expectedRelease,
    })),
  shipping: { baseCents: 300, perBookCents: 100 },
  settings: { maxCopiesPerOrder: 10, maxDedicationLength: 150, noTaxConfirmed: false },
  taxRates: [{ place: 'MN', rateMillionths: 68750, books: true, shipping: true, ebooks: false }],
}

export const quoteOf = (lines: { book: typeof treasure; dedications: string[]; shownPriceCents?: number }[], state: string | null = null): Quote =>
  priceCart(lines.map((l) => ({ editionId: l.book.print!.id, dedications: l.dedications, shownPriceCents: l.shownPriceCents })), pricing, state)

export const mixedCart = quoteOf([
  { book: treasure, dedications: ['For Emma, may you always have a friend like Treasure!', ''] },
  { book: cara, dedications: ['Happy 12th birthday, Maya!'] },
])
export const lineOf = (q: Quote, i = 0): QuoteLine => q.lines[i]!

export const treasureLine = lineOf(quoteOf([{ book: treasure, dedications: ['For Emma, may you always have a friend like Treasure!'] }]))
export const twoCopiesLine = lineOf(quoteOf([{ book: treasure, dedications: ['For Emma', 'For Leo'] }]))
export const preorderLine = lineOf(quoteOf([{ book: cara, dedications: [''] }]))
export const priceChangedLine = lineOf(quoteOf([{ book: karma, dedications: [''], shownPriceCents: 450 }]))
export const unavailableLine: QuoteLine = { ...preorderLine, problem: 'unavailable', lineCents: 0 }

export const paidOrder: OrderView = {
  label: 'LH-1042',
  paymentStatus: 'paid',
  name: 'Sam Buyer',
  ship: { name: 'Emma Reader', line1: '1 Main St', line2: 'Apt 2', city: 'Ramsey', state: 'MN', postal: '55303' },
  items: [
    { title: "Treasure's Gift", bookSlug: 'treasures-gift', format: 'hardcover', preorder: false, priceCents: 500, dedication: 'For Emma, may you always have a friend like Treasure!' },
    { title: "Treasure's Gift", bookSlug: 'treasures-gift', format: 'hardcover', preorder: false, priceCents: 500, dedication: '' },
    { title: 'Cara Nose It All', bookSlug: 'cara-nose-it-all', format: 'softcover', preorder: true, priceCents: 1595, dedication: 'Happy 12th birthday, Maya!' },
  ],
  shipments: [
    { status: 'to_sign', carrier: null, tracking: null, shippedAt: null, titles: ["Treasure's Gift", "Treasure's Gift"] },
    { status: 'waiting_for_release', carrier: null, tracking: null, shippedAt: null, titles: ['Cara Nose It All'] },
  ],
  booksCents: 2595,
  shippingCents: 600,
  taxCents: 220,
  totalCents: 3415,
  createdAt: '2026-12-22T15:00:00Z',
  paidAt: '2026-12-22T15:01:00Z',
  expectedRelease: '2027-03-01',
}
