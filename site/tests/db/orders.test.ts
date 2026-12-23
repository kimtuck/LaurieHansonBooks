import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { priceCart, type CartLine, type PricingData } from '#shared/pricing'
import { asRole, freshDatabase } from './setup'

/**
 * The order functions on the real migrations (TECHNICAL_DESIGN §2, §5): the database's prices agree with the
 * server's (shared/pricing.ts), a capture is recorded once whatever happens, and pre-orders ship apart.
 */

const KARMA = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e01'
const TREASURE = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02'
const CARA = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e03'

let db: PGlite
beforeAll(async () => {
  db = await freshDatabase()
})
afterAll(async () => {
  await db?.close()
})

let n = 0
const newId = () => `10000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

const order = (items: { edition_id: string; dedication?: string }[], overrides: Record<string, unknown> = {}) => ({
  id: newId(),
  token_hash: n.toString(16).padStart(64, '0'),
  email: 'buyer@example.com',
  name: 'A Buyer',
  phone: null,
  ship: { name: 'A Child', line1: '1 Main St', line2: null, city: 'Ramsey', state: 'MN', postal: '55303' },
  marketing_opt_in: false,
  visit_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  source: 'newsletter',
  medium: 'email',
  campaign: 'cara-preorder',
  test: true,
  items,
  expected_total_cents: null,
  ...overrides,
})

type Result = Record<string, any>
const create = async (o: ReturnType<typeof order>) =>
  (await asRole(db, 'service_role', () => db.query<{ r: Result }>(`select public.create_pending_order($1::jsonb) as r`, [JSON.stringify(o)]))).rows[0]!.r
const capture = async (orderId: string, captureId: string, status: string, amount: number, currency = 'USD') =>
  (
    await asRole(db, 'service_role', () =>
      db.query<{ r: Result }>(`select public.record_capture($1, $2, $3, $4, $5, 87, 'owner@example.com') as r`, [orderId, captureId, status, amount, currency]),
    )
  ).rows[0]!.r

/** Pricing data read the same way the Supabase store reads it */
async function pricingFromDb(): Promise<PricingData> {
  const editions = await db.query<Record<string, any>>(
    `select e.id, e.format, e.availability, e.price_cents, e.preorder_price_cents, b.slug, b.title, to_char(b.expected_release, 'YYYY-MM-DD') as expected_release
     from public.editions e join public.books b on b.id = e.book_id`,
  )
  const rule = (await db.query<Record<string, number>>(`select base_cents, per_book_cents from public.shipping_rule`)).rows[0]!
  const tax = await db.query<Record<string, any>>(`select * from public.tax_rates`)
  return {
    editions: editions.rows.map((e) => ({
      id: e.id,
      bookSlug: e.slug,
      bookTitle: e.title,
      format: e.format,
      availability: e.availability,
      priceCents: e.price_cents,
      preorderPriceCents: e.preorder_price_cents,
      expectedRelease: e.expected_release,
    })),
    shipping: { baseCents: rule.base_cents!, perBookCents: rule.per_book_cents! },
    settings: { maxCopiesPerOrder: 10, maxDedicationLength: 150, noTaxConfirmed: false },
    taxRates: tax.rows.map((t) => ({ place: t.place, rateMillionths: t.rate_millionths, books: t.books, shipping: t.shipping, ebooks: t.ebooks })),
  }
}

describe('create_pending_order', () => {
  beforeEach(async () => {
    await db.exec(`delete from public.tax_rates`)
  })

  it('prices from the catalog: copies, the pre-order price, and shipping of base + per book', async () => {
    const r = await create(order([{ edition_id: KARMA, dedication: 'For Emma' }, { edition_id: KARMA }, { edition_id: CARA }]))
    expect(r).toMatchObject({ status: 'created', books_cents: 500 + 500 + 1595, shipping_cents: 300 + 3 * 100, tax_cents: 0, total_cents: 2595 + 600 })
    expect(r.number).toBeGreaterThanOrEqual(1001)
    const items = await db.query(`select position, edition_id, preorder, price_cents, dedication from public.order_items where order_id = $1 order by position`, [r.id])
    expect(items.rows).toEqual([
      { position: 1, edition_id: KARMA, preorder: false, price_cents: 500, dedication: 'For Emma' },
      { position: 2, edition_id: KARMA, preorder: false, price_cents: 500, dedication: '' },
      { position: 3, edition_id: CARA, preorder: true, price_cents: 1595, dedication: '' },
    ])
    const saved = await db.query(`select payment_status, ship_state, source, test from public.orders where id = $1`, [r.id])
    expect(saved.rows[0]).toEqual({ payment_status: 'pending', ship_state: 'MN', source: 'newsletter', test: true })
  })

  it.each([
    ['one copy', [{ editionId: TREASURE, dedications: [''] }], 'MN'],
    ['several books', [{ editionId: KARMA, dedications: ['a', 'b'] }, { editionId: TREASURE, dedications: [''] }, { editionId: CARA, dedications: ['', '', ''] }], 'MN'],
    ['ten copies', [{ editionId: CARA, dedications: Array(10).fill('') }], 'WI'],
    ['a state with no rate', [{ editionId: KARMA, dedications: [''] }], 'CA'],
  ] as [string, CartLine[], string][])('agrees with the server’s pricing, with tax: %s', async (_label, lines, state) => {
    await db.exec(`insert into public.tax_rates (place, rate_millionths, books, shipping) values ('MN', 68750, true, true), ('WI', 50000, true, false)`)
    const expected = priceCart(lines, await pricingFromDb(), state)
    const items = lines.flatMap((l) => l.dedications.map((d) => ({ edition_id: l.editionId, dedication: d })))
    const r = await create(order(items, { ship: { name: 'A', line1: '1 St', line2: null, city: 'X', state, postal: '12345' } }))
    expect({ books: r.books_cents, shipping: r.shipping_cents, tax: r.tax_cents, total: r.total_cents }).toEqual({
      books: expected.booksCents,
      shipping: expected.shippingCents,
      tax: expected.taxCents,
      total: expected.totalCents,
    })
  })

  it('rounds tax half up, the same as the server', async () => {
    // 6.875% of $5.00 + $4.00 shipping = 61.875 cents → 62
    await db.exec(`insert into public.tax_rates (place, rate_millionths, books, shipping) values ('MN', 68750, true, true)`)
    const r = await create(order([{ edition_id: KARMA }]))
    expect(r.tax_cents).toBe(62)
    expect(priceCart([{ editionId: KARMA, dedications: [''] }], await pricingFromDb(), 'MN').taxCents).toBe(62)
  })

  it('saves nothing when the total differs from what the buyer was shown (CHK-16)', async () => {
    const o = order([{ edition_id: TREASURE }], { expected_total_cents: 799 })
    const r = await create(o)
    expect(r).toMatchObject({ status: 'repriced', total_cents: 900 })
    expect((await db.query(`select 1 from public.orders where id = $1`, [o.id])).rows).toHaveLength(0)
  })

  it('returns the same order when asked twice with one ID, and says whether it is the same buyer', async () => {
    const o = order([{ edition_id: TREASURE }])
    const [first, again] = await Promise.all([create(o), create(o)])
    expect(first.status).toBe('created')
    expect(again).toMatchObject({ status: 'existing', id: first.id, number: first.number, total_cents: first.total_cents, same_buyer: true })
    expect(await create({ ...o, email: 'Someone.Else@example.com' })).toMatchObject({ status: 'existing', same_buyer: false })
    expect(await create({ ...o, email: ' BUYER@example.com ' })).toMatchObject({ status: 'existing', same_buyer: true })
  })

  it.each([
    ['nothing in it', [], 'empty'],
    ['more copies than the limit', Array(11).fill({ edition_id: KARMA }), 'over_limit'],
    ['a dedication over the limit', [{ edition_id: KARMA, dedication: 'x'.repeat(151) }], 'dedication_too_long'],
    ['an edition that does not exist', [{ edition_id: '00000000-0000-4000-8000-000000000000' }], 'unavailable'],
  ])('refuses an order with %s', async (_label, items, status) => {
    expect((await create(order(items as { edition_id: string }[]))).status).toBe(status)
  })

  it('refuses a book that is only "coming soon"', async () => {
    await db.exec(`update public.editions set availability = 'coming_soon' where id = '${CARA}'`)
    try {
      expect((await create(order([{ edition_id: CARA }]))).status).toBe('unavailable')
    } finally {
      await db.exec(`update public.editions set availability = 'preorder' where id = '${CARA}'`)
    }
  })

  it('refuses an address outside the US rules', async () => {
    await expect(create(order([{ edition_id: KARMA }], { ship: { name: 'A', line1: '1', city: 'X', state: 'MN', postal: 'ABC' } }))).rejects.toThrow()
  })
})

describe('record_capture', () => {
  it('marks the order paid once, with a shipment now and one at release, and queues two emails', async () => {
    const r = await create(order([{ edition_id: KARMA }, { edition_id: CARA }]))
    const first = await capture(r.id, 'CAP-A', 'COMPLETED', r.total_cents)
    // The browser's route and a notification arriving together, or a repeat delivery
    const again = await capture(r.id, 'CAP-A', 'COMPLETED', r.total_cents)
    expect(first).toMatchObject({ status: 'paid', changed: true, number: r.number })
    expect(again).toMatchObject({ status: 'already_paid', changed: false })

    const o = await db.query(`select payment_status, paid_at is not null as paid from public.orders where id = $1`, [r.id])
    expect(o.rows[0]).toEqual({ payment_status: 'paid', paid: true })
    const shipments = await db.query<{ status: string; titles: string }>(
      `select s.status, string_agg(i.title, ',') as titles from public.shipments s join public.order_items i on i.shipment_id = s.id where s.order_id = $1 group by s.status order by s.status`,
      [r.id],
    )
    expect(shipments.rows).toEqual([
      { status: 'waiting_for_release', titles: 'Cara Nose It All' },
      { status: 'to_sign', titles: 'Good Girl, Karma' },
    ])
    const emails = await db.query(`select template, recipient from public.email_outbox where order_id = $1 order by template`, [r.id])
    expect(emails.rows).toEqual([
      { template: 'order_confirmation', recipient: 'buyer@example.com' },
      { template: 'owner_order_alert', recipient: 'owner@example.com' },
    ])
    expect((await db.query(`select count(*)::int as n from public.payments where order_id = $1`, [r.id])).rows[0]).toEqual({ n: 1 })
  })

  it('leaves a capture held for review pending, then pays it when it completes', async () => {
    const r = await create(order([{ edition_id: TREASURE }]))
    expect(await capture(r.id, 'CAP-B', 'PENDING', r.total_cents)).toMatchObject({ status: 'not_completed', changed: false })
    expect((await db.query(`select payment_status from public.orders where id = $1`, [r.id])).rows[0]).toEqual({ payment_status: 'pending' })
    expect(await capture(r.id, 'CAP-B', 'COMPLETED', r.total_cents)).toMatchObject({ status: 'paid', changed: true })
    expect((await db.query(`select status from public.payments where capture_id = 'CAP-B'`)).rows).toEqual([{ status: 'COMPLETED' }])
  })

  it.each([
    ['a different amount', 1, 'USD'],
    ['a different currency', 0, 'CAD'],
  ])('never marks paid for %s: sets it aside for the owner to review', async (_label, extra, currency) => {
    const r = await create(order([{ edition_id: TREASURE }]))
    expect(await capture(r.id, `CAP-${_label}`, 'COMPLETED', r.total_cents + extra, currency)).toMatchObject({ status: 'mismatch', changed: false })
    expect((await db.query(`select payment_status from public.orders where id = $1`, [r.id])).rows[0]).toEqual({ payment_status: 'needs_review' })
    expect((await db.query(`select template from public.email_outbox where order_id = $1`, [r.id])).rows).toEqual([{ template: 'owner_payment_review' }])
    expect((await db.query(`select count(*)::int as n from public.shipments where order_id = $1`, [r.id])).rows[0]).toEqual({ n: 0 })
  })

  it('still records money that arrives after the order was given up on', async () => {
    const r = await create(order([{ edition_id: TREASURE }]))
    await db.exec(`update public.orders set payment_status = 'failed' where id = '${r.id}'`)
    expect(await capture(r.id, 'CAP-LATE', 'COMPLETED', r.total_cents)).toMatchObject({ status: 'paid', changed: true })
  })

  it('reports an unknown order', async () => {
    expect(await capture('00000000-0000-4000-8000-000000000000', 'CAP-X', 'COMPLETED', 1)).toMatchObject({ status: 'not_found' })
  })
})

describe('save_inquiry', () => {
  it('saves the message and its notification together', async () => {
    const save = (owner: string | null) =>
      asRole(db, 'service_role', () =>
        db.query<{ id: string }>(`select public.save_inquiry($1::jsonb, $2) as id`, [
          JSON.stringify({ type: 'bulk', name: 'Ms Reed', email: 'reed@school.example', organization: '', message: '30 copies', page: '/contact', test: true }),
          owner,
        ]),
      )
    const { id } = (await save('owner@example.com')).rows[0]!
    expect((await db.query(`select type, organization, test from public.inquiries where id = $1`, [id])).rows).toEqual([{ type: 'bulk', organization: null, test: true }])
    expect((await db.query(`select template, recipient from public.email_outbox where inquiry_id = $1`, [id])).rows).toEqual([{ template: 'inquiry_notification', recipient: 'owner@example.com' }])
    const quiet = (await save(null)).rows[0]!.id
    expect((await db.query(`select count(*)::int as n from public.email_outbox where inquiry_id = $1`, [quiet])).rows[0]).toEqual({ n: 0 })
  })

  it('saves nothing when the message is refused', async () => {
    const before = (await db.query<{ n: number }>(`select count(*)::int as n from public.inquiries`)).rows[0]!.n
    await expect(db.query(`select public.save_inquiry($1::jsonb, 'owner@example.com')`, [JSON.stringify({ type: 'spam', name: 'x', email: 'x@example.com', message: 'x', page: '/' })])).rejects.toThrow()
    expect((await db.query<{ n: number }>(`select count(*)::int as n from public.inquiries`)).rows[0]!.n).toBe(before)
  })
})
