import { describe, expect, it } from 'vitest'
import { describeLog, priceWarnings, shippingWarnings, trackingUrl } from '../../shared/admin'
import { addDays, isDay, minnesotaDay, periodFor, startOfDayInMinnesota } from '../../shared/reports'

describe('price warnings (BO-31)', () => {
  const before = { priceCents: 1000 }
  const after = (priceCents: number | null, extra: { preorderPriceCents?: number | null; listPriceCents?: number | null } = {}) => ({
    priceCents, preorderPriceCents: extra.preorderPriceCents ?? null, listPriceCents: extra.listPriceCents ?? null,
  })

  it('says nothing about an ordinary change', () => {
    expect(priceWarnings(before, after(1200, { listPriceCents: 1500 }))).toEqual([])
  })
  it('asks about free books, prices above the list price, and big jumps either way', () => {
    expect(priceWarnings(before, after(0))).toEqual(['The price is $0.00: the book would be free.'])
    expect(priceWarnings(before, after(1200, { listPriceCents: 1100 }))[0]).toMatch(/above the list price/)
    expect(priceWarnings(before, after(2001))[0]).toMatch(/more than doubles/)
    expect(priceWarnings(before, after(499))[0]).toMatch(/more than half/)
    expect(priceWarnings(before, after(1000, { preorderPriceCents: 0 }))[0]).toMatch(/pre-order price is \$0.00/)
  })
  it('a first price is never a jump', () => {
    expect(priceWarnings({ priceCents: null }, after(9999))).toEqual([])
  })
})

describe('shipping warnings (BO-33)', () => {
  const now = { baseCents: 300, perBookCents: 100 }
  it('asks about free shipping, doubling and large amounts', () => {
    expect(shippingWarnings(now, { baseCents: 350, perBookCents: 100 })).toEqual([])
    expect(shippingWarnings(now, { baseCents: 0, perBookCents: 0 })).toEqual(['Shipping would be free.'])
    expect(shippingWarnings(now, { baseCents: 800, perBookCents: 100 })[0]).toMatch(/more than doubles/)
    expect(shippingWarnings({ baseCents: 2000, perBookCents: 0 }, { baseCents: 2100, perBookCents: 0 })).toEqual(['That is a lot for shipping: over $20 a parcel or $10 a book.'])
  })
})

describe('tracking links', () => {
  it('links to the carriers we know, without spaces', () => {
    expect(trackingUrl('USPS', '9400 1000')).toBe('https://tools.usps.com/go/TrackConfirmAction?tLabels=94001000')
    expect(trackingUrl('ups', '1Z9')).toBe('https://www.ups.com/track?tracknum=1Z9')
    expect(trackingUrl('Hand delivered', 'x')).toBeNull()
    expect(trackingUrl('USPS', null)).toBeNull()
  })
})

describe('the order history in words', () => {
  it('describes each kind of change', () => {
    const line = (action: string, details: Record<string, unknown>) => describeLog({ at: '', actor: 'Laurie', action, subject: null, details })
    expect(line('shipment_status', { from: 'to_sign', to: 'ready' })).toBe('To sign → Ready to mail')
    expect(line('shipped', { carrier: 'USPS', tracking: '9400' })).toBe('Shipped by USPS, tracking 9400')
    expect(line('dedication', { position: 2, from: '', to: 'For Leo' })).toBe("Changed copy 2's dedication from “(signature only)” to “For Leo”")
    expect(line('refunded', { amount_cents: 1595 })).toBe('Refunded $15.95 in PayPal')
    expect(line('something_new', {})).toBe('something_new')
  })
})

describe('Minnesota days for reports', () => {
  it('starts a winter day at 6:00 UTC and a summer day at 5:00 UTC', () => {
    expect(startOfDayInMinnesota('2026-01-15').toISOString()).toBe('2026-01-15T06:00:00.000Z')
    expect(startOfDayInMinnesota('2026-07-15').toISOString()).toBe('2026-07-15T05:00:00.000Z')
  })
  it('gets the days the clocks change right', () => {
    // 2026-03-08 begins in CST; 2026-11-01 begins in CDT
    expect(startOfDayInMinnesota('2026-03-08').toISOString()).toBe('2026-03-08T06:00:00.000Z')
    expect(startOfDayInMinnesota('2026-03-09').toISOString()).toBe('2026-03-09T05:00:00.000Z')
    expect(startOfDayInMinnesota('2026-11-01').toISOString()).toBe('2026-11-01T05:00:00.000Z')
    expect(startOfDayInMinnesota('2026-11-02').toISOString()).toBe('2026-11-02T06:00:00.000Z')
    const sunday = periodFor('2026-03-08', '2026-03-08')
    expect(sunday.to.getTime() - sunday.from.getTime()).toBe(23 * 3600_000)
  })
  it('names the Minnesota day of a moment, which lags UTC in the evening', () => {
    expect(minnesotaDay(new Date('2026-12-24T03:00:00Z'))).toBe('2026-12-23')
    expect(minnesotaDay(new Date('2026-12-24T07:00:00Z'))).toBe('2026-12-24')
  })
  it('counts days across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(isDay('2026-02-30')).toBe(false)
    expect(isDay('2026-02-28')).toBe(true)
    expect(isDay('yesterday')).toBe(false)
  })
})
