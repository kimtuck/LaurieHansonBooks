import { describe, expect, it } from 'vitest'
import { cleanDedication, priceCart, shippingFor, taxFor, unitPrice, type PricingData } from '#shared/pricing'
import { snapshotPricing } from '../../server/utils/store'
import { snapshotBooks } from '../../server/utils/catalog'

/** Prices, shipping and tax for a cart (CHK-05, CHK-10, CHK-11, CHK-16). The database repeats this; tests/db checks they agree. */

const data: PricingData = snapshotPricing(snapshotBooks())
const KARMA = data.editions.find((e) => e.bookSlug === 'good-girl-karma')!.id
const CARA = data.editions.find((e) => e.bookSlug === 'cara-nose-it-all')!.id

describe('priceCart', () => {
  it('adds up books and shipping, and leaves tax until the state is known', () => {
    const q = priceCart([{ editionId: KARMA, dedications: ['For Emma', ''] }, { editionId: CARA, dedications: [''] }], data)
    expect(q).toMatchObject({ copies: 3, booksCents: 500 * 2 + 1595, shippingCents: 300 + 300, taxCents: null, totalCents: 2595 + 600, ok: true })
    expect(q.lines[1]).toMatchObject({ preorder: true, expectedRelease: '2027-03-01', unitPriceCents: 1595, lineCents: 1595 })
  })

  it('charges the pre-order price while on pre-order, and the price once released', () => {
    const released = { ...data, editions: data.editions.map((e) => (e.id === CARA ? { ...e, availability: 'available' as const } : e)) }
    expect(priceCart([{ editionId: CARA, dedications: [''] }], data).lines[0]!.unitPriceCents).toBe(1595)
    expect(priceCart([{ editionId: CARA, dedications: [''] }], released).lines[0]!.unitPriceCents).toBe(1795)
  })

  it('points out a price that changed since it was shown (CHK-16)', () => {
    const q = priceCart([{ editionId: KARMA, dedications: [''], shownPriceCents: 450 }, { editionId: CARA, dedications: [''], shownPriceCents: 1595 }], data)
    expect(q.lines.map((l) => l.priceChangedFromCents)).toEqual([450, null])
  })

  it('marks a book that can no longer be bought, keeps it out of the totals, and blocks checkout', () => {
    const q = priceCart([{ editionId: KARMA, dedications: [''] }, { editionId: '00000000-0000-4000-8000-000000000000', dedications: [''] }], data)
    expect(q.lines[1]!.problem).toBe('unavailable')
    expect(q.booksCents).toBe(500)
    expect(q.ok).toBe(false)
  })

  it('blocks more copies than the limit, and dedications that are too long (CHK-10, CHK-03)', () => {
    expect(priceCart([{ editionId: KARMA, dedications: Array(11).fill('') }], data)).toMatchObject({ overLimit: true, ok: false })
    expect(priceCart([{ editionId: KARMA, dedications: Array(10).fill('') }], data)).toMatchObject({ overLimit: false, ok: true })
    expect(priceCart([{ editionId: KARMA, dedications: ['x'.repeat(151)] }], data).lines[0]!.problem).toBe('dedication_too_long')
    expect(priceCart([{ editionId: KARMA, dedications: ['x'.repeat(150)] }], data).ok).toBe(true)
  })

  it('an empty cart is not ready for checkout', () => {
    expect(priceCart([], data)).toMatchObject({ copies: 0, totalCents: 0, ok: false })
  })
})

describe('shipping and tax', () => {
  it('charges base + per book, and nothing for an order without print copies', () => {
    expect(shippingFor(1, data.shipping)).toBe(400)
    expect(shippingFor(4, data.shipping)).toBe(700)
    expect(shippingFor(0, data.shipping)).toBe(0)
  })

  it('applies only to what the state taxes, rounded half up in whole numbers', () => {
    const rates = [{ place: 'MN', rateMillionths: 68750, books: true, shipping: true, ebooks: false }]
    expect(taxFor('MN', 500, 0, 400, rates)).toBe(62) // 61.875
    expect(taxFor('mn', 500, 199, 0, rates)).toBe(34) // 34.375, e-books not taxed
    expect(taxFor('WI', 500, 0, 400, rates)).toBe(0)
    expect(taxFor(null, 500, 0, 400, rates)).toBeNull()
  })

  it('nothing is for sale while only "coming soon"', () => {
    expect(unitPrice({ ...data.editions[0]!, availability: 'coming_soon' })).toBeNull()
    expect(unitPrice({ ...data.editions[0]!, availability: 'retired' })).toBeNull()
  })
})

describe('cleanDedication', () => {
  it('trims, collapses spaces and blank lines, and keeps single line breaks', () => {
    expect(cleanDedication('  For   Emma, \r\n\r\n\r\n  love Gran  ')).toBe('For Emma,\nlove Gran')
    expect(cleanDedication('   ')).toBe('')
  })
})
