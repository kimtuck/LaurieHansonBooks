import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { buildReport, reportFromDatabase, type ReportEvent, type ReportOrder } from '#shared/reports'
import { asRole, freshDatabase } from './setup'

/**
 * The back office's database functions on the real migrations (TECHNICAL_DESIGN §12): each change and its line in
 * the audit log happen together, shipping and refunds queue their emails once, and the reports count what
 * docs/ANALYTICS.md says, the same way as shared/reports.ts.
 */

const KARMA = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e01'
const TREASURE = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02'
const CARA = '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e03'
const LAURIE = 'aaaaaaaa-0000-4000-8000-000000000001'
const STAFF = JSON.stringify({ id: LAURIE, name: 'Laurie' })

let db: PGlite
beforeAll(async () => {
  db = await freshDatabase()
  await db.query(`insert into auth.users (id) values ($1)`, [LAURIE])
  await db.query(`insert into public.staff (user_id, name, role) values ($1, 'Laurie', 'owner')`, [LAURIE])
})
afterAll(async () => {
  await db?.close()
})

type Row = Record<string, any>
const sr = <T extends Row = Row>(sql: string, params: unknown[] = []) => asRole(db, 'service_role', () => db.query<T>(sql, params)).then((r) => r.rows)
const one = async (sql: string, params: unknown[] = []) => (await sr<{ r: any }>(sql, params))[0]!.r

let n = 0
/** A paid order, as checkout leaves it; returns its ID and shipments */
async function paidOrder(items: { edition_id: string; dedication?: string }[], overrides: Row = {}) {
  n++
  const id = `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const created = await one(`select public.create_pending_order($1::jsonb) as r`, [
    JSON.stringify({
      id,
      token_hash: n.toString(16).padStart(64, 'a'),
      email: `buyer${n}@example.com`,
      name: `Buyer ${n}`,
      phone: null,
      ship: { name: `Child ${n}`, line1: '1 Main St', line2: null, city: 'Ramsey', state: 'MN', postal: '55303' },
      marketing_opt_in: false,
      visit_id: null,
      test: false,
      items,
      expected_total_cents: null,
      ...overrides,
    }),
  ])
  await one(`select public.record_capture($1, $2, 'COMPLETED', $3, 'USD', 50, null) as r`, [id, `CAP-${n}`, created.total_cents])
  const shipments = await sr<{ id: string; status: string }>(`select id, status from public.shipments where order_id = $1 order by created_at`, [id])
  return { id, number: created.number as number, total: created.total_cents as number, capture: `CAP-${n}`, shipments }
}
const audit = (orderId: string) => sr(`select actor, action, subject, details from public.audit_log where order_id = $1 order by at, id`, [orderId])
const statusOf = async (shipmentId: string) => (await sr(`select status from public.shipments where id = $1`, [shipmentId]))[0]!.status

describe('the order list', () => {
  it('finds orders by tab, number, name, book and dedication', async () => {
    const a = await paidOrder([{ edition_id: KARMA, dedication: 'For Emma' }])
    const b = await paidOrder([{ edition_id: CARA }])
    const list = (p: Row) => one(`select public.admin_list_orders($1::jsonb) as r`, [JSON.stringify(p)])
    const ids = async (p: Row) => ((await list(p)).orders as Row[]).map((o) => o.id)

    expect(await ids({ tab: 'to_sign' })).toContain(a.id)
    expect(await ids({ tab: 'to_sign' })).not.toContain(b.id)
    expect(await ids({ tab: 'waiting' })).toEqual(expect.arrayContaining([b.id]))
    expect(await ids({ q: `LH-${a.number}` })).toEqual([a.id])
    expect(await ids({ q: String(a.number) })).toEqual([a.id])
    expect(await ids({ q: 'CHILD ' + n })).toEqual([b.id])
    expect(await ids({ q: `buyer${n}@` })).toEqual([b.id])
    expect(await ids({ book: 'cara-nose-it-all' })).toContain(b.id)
    expect(await ids({ book: 'cara-nose-it-all' })).not.toContain(a.id)
    expect(await ids({ dedication: true })).toContain(a.id)
    expect(await ids({ dedication: true })).not.toContain(b.id)

    const row = ((await list({ q: `LH-${a.number}` })).orders as Row[])[0]!
    expect(row).toMatchObject({ number: a.number, copies: 1, dedications: 1, titles: ['Good Girl, Karma'], shipments: [{ id: a.shipments[0]!.id, status: 'to_sign' }], payment_status: 'paid' })
  })

  it('lists unpaid orders on their own tab', async () => {
    const id = '20000000-0000-4000-8000-0000000000ff'
    await one(`select public.create_pending_order($1::jsonb) as r`, [
      JSON.stringify({ id, token_hash: 'f'.repeat(64), email: 'pending@example.com', name: 'Pending Person', phone: null, ship: { name: 'P', line1: '1', line2: null, city: 'X', state: 'MN', postal: '55303' }, test: false, items: [{ edition_id: KARMA }], expected_total_cents: null }),
    ])
    const unpaid = await one(`select public.admin_list_orders('{"tab":"unpaid"}'::jsonb) as r`)
    expect((unpaid.orders as Row[]).map((o) => o.id)).toContain(id)
    const toSign = await one(`select public.admin_list_orders('{"tab":"to_sign"}'::jsonb) as r`)
    expect((toSign.orders as Row[]).map((o) => o.id)).not.toContain(id)
  })
})

describe('moving shipments along', () => {
  it('signs, holds and cancels with a line in the log each time, and never changes a shipped one', async () => {
    const o = await paidOrder([{ edition_id: TREASURE, dedication: 'For Ava' }])
    const s = o.shipments[0]!.id
    const set = (status: string) => one(`select public.admin_set_shipment_status($1::uuid[], $2, $3::jsonb) as r`, [[s], status, STAFF])

    expect(await set('ready')).toBe(1)
    expect(await set('ready')).toBe(0)
    expect(await set('waiting_for_release')).toBe(0) // not a step from "ready"
    expect(await set('on_hold')).toBe(1)
    expect(await set('to_sign')).toBe(1)
    expect(await statusOf(s)).toBe('to_sign')
    expect((await audit(o.id)).map((a) => [a.actor, a.action, a.details.from, a.details.to])).toEqual([
      ['Laurie', 'shipment_status', 'to_sign', 'ready'],
      ['Laurie', 'shipment_status', 'ready', 'on_hold'],
      ['Laurie', 'shipment_status', 'on_hold', 'to_sign'],
    ])

    await one(`select public.admin_mark_shipped($1::jsonb, 'USPS', $2::jsonb) as r`, [JSON.stringify([{ id: s, tracking: '9400' }]), STAFF])
    expect(await set('to_sign')).toBe(0)
    expect(await statusOf(s)).toBe('shipped')
  })
})

describe('marking shipped', () => {
  it('saves the carrier and tracking, queues one email for each shipment, and skips pre-orders not yet released', async () => {
    const o = await paidOrder([{ edition_id: KARMA, dedication: 'For Leo' }, { edition_id: CARA }])
    const [now, later] = o.shipments
    expect([now!.status, later!.status]).toEqual(['to_sign', 'waiting_for_release'])
    const ship = (list: Row[]) => one(`select public.admin_mark_shipped($1::jsonb, ' USPS ', $2::jsonb) as r`, [JSON.stringify(list), STAFF])

    const result = await ship([{ id: now!.id, tracking: ' 9400111 ' }, { id: later!.id, tracking: '' }])
    expect(result).toEqual({ shipped: [now!.id], orders: [o.id] })
    expect(await sr(`select status, carrier, tracking, shipped_at is not null as dated from public.shipments where id = $1`, [now!.id])).toEqual([
      { status: 'shipped', carrier: 'USPS', tracking: '9400111', dated: true },
    ])
    expect(await statusOf(later!.id)).toBe('waiting_for_release')

    // Again: nothing more is shipped or sent
    expect(await ship([{ id: now!.id, tracking: 'other' }])).toEqual({ shipped: [], orders: [] })
    expect(await sr(`select template, recipient, shipment_id from public.email_outbox where order_id = $1 and template = 'order_shipped'`, [o.id])).toEqual([
      { template: 'order_shipped', recipient: `buyer${n}@example.com`, shipment_id: now!.id },
    ])
    expect((await audit(o.id)).map((a) => [a.action, a.details.carrier, a.details.tracking])).toEqual([['shipped', 'USPS', '9400111']])
  })

  it('never ships an unpaid order', async () => {
    const id = '20000000-0000-4000-8000-0000000000fe'
    await one(`select public.create_pending_order($1::jsonb) as r`, [
      JSON.stringify({ id, token_hash: 'e'.repeat(64), email: 'p2@example.com', name: 'P', phone: null, ship: { name: 'P', line1: '1', line2: null, city: 'X', state: 'MN', postal: '55303' }, test: false, items: [{ edition_id: KARMA }], expected_total_cents: null }),
    ])
    await sr(`insert into public.shipments (order_id, status) values ($1, 'to_sign')`, [id])
    const [s] = await sr(`select id from public.shipments where order_id = $1`, [id])
    expect(await one(`select public.admin_mark_shipped($1::jsonb, 'USPS', $2::jsonb) as r`, [JSON.stringify([{ id: s!.id }]), STAFF])).toEqual({ shipped: [], orders: [] })
  })
})

describe('corrections', () => {
  it('changes an address and a dedication, logging what they were', async () => {
    const o = await paidOrder([{ edition_id: KARMA, dedication: 'For Emma' }])
    const ship = { name: 'Emma Reader', line1: '2 Oak Ave', line2: 'Apt 3', city: 'Anoka', state: 'mn', postal: '55303' }
    expect(await one(`select public.admin_update_address($1, $2::jsonb, $3::jsonb) as r`, [o.id, JSON.stringify(ship), STAFF])).toBe(true)
    expect(await sr(`select ship_name, ship_line1, ship_line2, ship_city, ship_state from public.orders where id = $1`, [o.id])).toEqual([
      { ship_name: 'Emma Reader', ship_line1: '2 Oak Ave', ship_line2: 'Apt 3', ship_city: 'Anoka', ship_state: 'MN' },
    ])

    const [item] = await sr(`select id from public.order_items where order_id = $1`, [o.id])
    expect(await one(`select public.admin_update_dedication($1, 'For Emmy', $2::jsonb) as r`, [item!.id, STAFF])).toBe(true)
    const log = await audit(o.id)
    expect(log.map((a) => a.action)).toEqual(['address', 'dedication'])
    expect(log[0]!.details.from.line1).toBe('1 Main St')
    expect(log[1]!.details).toMatchObject({ from: 'For Emma', to: 'For Emmy', position: 1 })

    // Once it has shipped, both are refused
    await one(`select public.admin_mark_shipped($1::jsonb, 'USPS', $2::jsonb) as r`, [JSON.stringify([{ id: o.shipments[0]!.id }]), STAFF])
    expect(await one(`select public.admin_update_dedication($1, 'Too late', $2::jsonb) as r`, [item!.id, STAFF])).toBe(false)
    expect(await one(`select public.admin_update_address($1, $2::jsonb, $3::jsonb) as r`, [o.id, JSON.stringify(ship), STAFF])).toBe(false)
  })

  it('refuses an address the order table would not accept', async () => {
    const o = await paidOrder([{ edition_id: KARMA }])
    const bad = { name: 'X', line1: '1', city: 'Y', state: 'Minnesota', postal: '55303' }
    await expect(one(`select public.admin_update_address($1, $2::jsonb, $3::jsonb) as r`, [o.id, JSON.stringify(bad), STAFF])).rejects.toThrow(/check constraint/)
    expect(await audit(o.id)).toEqual([])
  })

  it('flags a test order once', async () => {
    const o = await paidOrder([{ edition_id: KARMA }])
    expect(await one(`select public.admin_set_order_test($1, true, $2::jsonb) as r`, [o.id, STAFF])).toBe(true)
    expect(await one(`select public.admin_set_order_test($1, true, $2::jsonb) as r`, [o.id, STAFF])).toBe(false)
    expect((await audit(o.id)).map((a) => [a.action, a.details.to])).toEqual([['test_flag', true]])
  })
})

describe('prices and shipping', () => {
  it('changes a price for new orders only, with a line in the log', async () => {
    const before = await paidOrder([{ edition_id: KARMA }])
    const r = await one(`select public.admin_update_edition($1, $2::jsonb, $3::jsonb) as r`, [
      KARMA, JSON.stringify({ price_cents: 600, preorder_price_cents: null, list_price_cents: 1299, availability: 'available' }), STAFF,
    ])
    expect(r).toEqual({ book_slug: 'good-girl-karma', released: 0 })
    expect(await sr(`select price_cents from public.order_items where order_id = $1`, [before.id])).toEqual([{ price_cents: 500 }])
    const after = await paidOrder([{ edition_id: KARMA }])
    expect(await sr(`select price_cents from public.order_items where order_id = $1`, [after.id])).toEqual([{ price_cents: 600 }])
    const [log] = await sr(`select actor, action, subject, details from public.audit_log where action = 'edition' order by at desc limit 1`)
    expect(log).toMatchObject({ actor: 'Laurie', subject: KARMA, details: { book: 'good-girl-karma', from: { price_cents: 500 }, to: { price_cents: 600 } } })
    await one(`select public.admin_update_edition($1, $2::jsonb, $3::jsonb) as r`, [KARMA, JSON.stringify({ price_cents: 500, preorder_price_cents: null, list_price_cents: 1299 }), STAFF])
  })

  it('releases pre-orders when the book becomes available', async () => {
    const o = await paidOrder([{ edition_id: CARA, dedication: 'For Mia' }])
    expect(o.shipments.map((s) => s.status)).toEqual(['waiting_for_release'])
    const [cara] = await sr(`select price_cents, preorder_price_cents, list_price_cents from public.editions where id = $1`, [CARA])
    const r = await one(`select public.admin_update_edition($1, $2::jsonb, $3::jsonb) as r`, [CARA, JSON.stringify({ ...cara, availability: 'available' }), STAFF])
    expect(r.released).toBeGreaterThanOrEqual(1)
    expect(await statusOf(o.shipments[0]!.id)).toBe('to_sign')
    expect((await audit(o.id)).map((a) => [a.action, a.details.book])).toEqual([['released', 'cara-nose-it-all']])
    await one(`select public.admin_update_edition($1, $2::jsonb, $3::jsonb) as r`, [CARA, JSON.stringify({ ...cara, availability: 'preorder' }), STAFF])
  })

  it('refuses a price an edition must have', async () => {
    await expect(
      one(`select public.admin_update_edition($1, $2::jsonb, $3::jsonb) as r`, [KARMA, JSON.stringify({ price_cents: null, list_price_cents: 1299, availability: 'available' }), STAFF]),
    ).rejects.toThrow(/check constraint/)
  })

  it('changes the shipping charge', async () => {
    expect(await one(`select public.admin_update_shipping(400, 150, $1::jsonb) as r`, [STAFF])).toBe(true)
    expect(await sr(`select base_cents, per_book_cents from public.shipping_rule`)).toEqual([{ base_cents: 400, per_book_cents: 150 }])
    const o = await paidOrder([{ edition_id: KARMA }, { edition_id: KARMA }])
    expect(await sr(`select shipping_cents from public.orders where id = $1`, [o.id])).toEqual([{ shipping_cents: 700 }])
    await one(`select public.admin_update_shipping(300, 100, $1::jsonb) as r`, [STAFF])
  })
})

describe('refunds made in PayPal', () => {
  const refund = (capture: string, id: string, cents: number, status = 'COMPLETED') =>
    one(`select public.record_refund($1, $2, $3, $4) as r`, [capture, id, cents, status])

  it('records a partial refund once and emails the buyer', async () => {
    const o = await paidOrder([{ edition_id: KARMA }, { edition_id: TREASURE }])
    expect(await refund(o.capture, 'R-1', 500)).toEqual({ status: 'recorded', order_id: o.id, payment_status: 'partly_refunded' })
    expect(await refund(o.capture, 'R-1', 500)).toMatchObject({ status: 'already' })
    expect(await sr(`select refunded_cents from public.payments where capture_id = $1`, [o.capture])).toEqual([{ refunded_cents: 500 }])
    expect(await sr(`select template, refund_id from public.email_outbox where order_id = $1 and template = 'order_refunded'`, [o.id])).toEqual([
      { template: 'order_refunded', refund_id: 'R-1' },
    ])
    expect(await statusOf(o.shipments[0]!.id)).toBe('to_sign')
  })

  it('a full refund cancels what has not shipped', async () => {
    const o = await paidOrder([{ edition_id: KARMA }, { edition_id: CARA }])
    await one(`select public.admin_mark_shipped($1::jsonb, 'USPS', $2::jsonb) as r`, [JSON.stringify([{ id: o.shipments[0]!.id }]), STAFF])
    expect(await refund(o.capture, 'R-2', o.total)).toMatchObject({ status: 'recorded', payment_status: 'refunded' })
    expect(await statusOf(o.shipments[0]!.id)).toBe('shipped')
    expect(await statusOf(o.shipments[1]!.id)).toBe('cancelled')
    const lines = (await audit(o.id)).map((a) => [a.actor, a.action])
    expect(lines[0]).toEqual(['Laurie', 'shipped'])
    // PayPal's two lines are written in one transaction: this test database's clock is coarse enough to tie them
    expect(lines.slice(1).sort()).toEqual([['PayPal', 'refunded'], ['PayPal', 'shipment_status']])
  })

  it('waits for a pending refund to complete, and ignores captures it does not know', async () => {
    const o = await paidOrder([{ edition_id: KARMA }])
    expect(await refund(o.capture, 'R-3', 300, 'PENDING')).toMatchObject({ status: 'not_completed' })
    expect(await sr(`select payment_status from public.orders where id = $1`, [o.id])).toEqual([{ payment_status: 'paid' }])
    expect(await refund(o.capture, 'R-3', 300)).toMatchObject({ status: 'recorded', payment_status: 'partly_refunded' })
    expect(await refund('NOT-OURS', 'R-4', 100)).toEqual({ status: 'unknown_capture' })
  })
})

describe('the counts for the dashboard', () => {
  it('counts copies to sign and orders that need attention', async () => {
    const before = await one(`select public.admin_counts() as r`)
    await paidOrder([{ edition_id: KARMA }, { edition_id: TREASURE }])
    const after = await one(`select public.admin_counts() as r`)
    expect(Number(after.to_sign) - Number(before.to_sign)).toBe(2)
    expect(after).toHaveProperty('attention')
    expect(after).toHaveProperty('messages_week')
  })
})

describe('the reports', () => {
  // A scripted month (ANALYTICS §8): five visits, each going a step further, plus a test visit and a staff visit
  const V = (i: number) => `cccccccc-0000-4000-8000-${String(i).padStart(12, '0')}`
  const at = (day: number, hour = 12) => new Date(Date.UTC(2026, 10, day, hour)).toISOString()
  const events: (ReportEvent & { id: string })[] = []
  const add = (visit: number, name: string, day: number, extra: Partial<ReportEvent> = {}) =>
    events.push({ id: crypto.randomUUID(), visit_id: V(visit), name, occurred_at: at(day, 12 + events.length % 5), page: '/', destination: null, test: false, props: {}, ...extra })

  add(1, 'page_view', 2)
  add(2, 'page_view', 3); add(2, 'page_view', 3, { page: '/books/treasures-gift' }); add(2, 'book_view', 3)
  add(2, 'outbound_click', 3, { destination: 'amazon' })
  add(3, 'page_view', 4, { page: '/books' }); add(3, 'add_to_cart', 4) // reached the cart from the books list, no book view
  add(4, 'page_view', 5); add(4, 'book_view', 5); add(4, 'add_to_cart', 5); add(4, 'begin_checkout', 5); add(4, 'payment_started', 5)
  add(4, 'payment_failed', 5, { props: { reason: 'declined' } })
  add(5, 'page_view', 6); add(5, 'book_view', 6); add(5, 'add_to_cart', 6); add(5, 'begin_checkout', 6); add(5, 'payment_started', 6)
  add(6, 'page_view', 7, { test: true }); add(6, 'book_view', 7, { test: true })
  add(7, 'page_view', 30) // the last day of the period
  add(8, 'page_view', 1, { page: '/library', destination: null })
  add(8, 'outbound_click', 1, { destination: 'library' })

  let paidFive: string
  beforeAll(async () => {
    await sr(`insert into public.events (id, occurred_at, name, visit_id, page, destination, source, medium, test, props)
              select e.id, e.occurred_at, e.name, e.visit_id, e.page, e.destination, 'direct', 'none', e.test, e.props
              from jsonb_to_recordset($1::jsonb) as e (id uuid, occurred_at timestamptz, name text, visit_id uuid, page text, destination text, test boolean, props jsonb)`,
      [JSON.stringify(events)])
    // Visit 5 paid; visit 4 started payment but its card was declined and it never paid
    const five = await paidOrder([{ edition_id: KARMA }, { edition_id: TREASURE }], { visit_id: V(5) })
    paidFive = five.id
    await sr(`update public.orders set paid_at = $2, created_at = $2 where id = $1`, [five.id, at(6, 18)])
    await one(`select public.create_pending_order($1::jsonb) as r`, [
      JSON.stringify({ id: '20000000-0000-4000-8000-0000000000fd', token_hash: 'd'.repeat(64), email: 'v4@example.com', name: 'Four', phone: null, ship: { name: 'F', line1: '1', line2: null, city: 'X', state: 'MN', postal: '55303' }, visit_id: V(4), test: false, items: [{ edition_id: TREASURE }], expected_total_cents: null }),
    ])
    await sr(`update public.orders set created_at = $1 where id = '20000000-0000-4000-8000-0000000000fd'`, [at(5, 13)])
    // A refund of one book on the paid order
    await one(`select public.record_refund((select capture_id from public.payments where order_id = $1), 'R-REPORT', 500, 'COMPLETED') as r`, [five.id])
  })

  const from = new Date(Date.UTC(2026, 10, 1))
  const to = new Date(Date.UTC(2026, 11, 1))
  const now = new Date(Date.UTC(2026, 11, 10))
  const report = async (includeTest: boolean) => reportFromDatabase(await one(`select public.admin_report($1, $2, $3, $4) as r`, [from.toISOString(), to.toISOString(), includeTest, now.toISOString()]))

  it('counts each step once per visit, and earlier steps for visits that skipped them', async () => {
    const r = await report(false)
    expect(r.funnel).toEqual([7, 4, 3, 2, 2, 1])
    expect(r.visits).toBe(7)
    expect(r.abandoned).toEqual({ count: 1, withOrder: 1, valueCents: 500 })
    expect(r.outbound).toEqual([{ destination: 'amazon', clicks: 1, visits: 1 }, { destination: 'library', clicks: 1, visits: 1 }])
    expect(r.failures).toEqual([{ reason: 'declined', count: 1 }])
    expect(r.topPages[0]).toEqual({ page: '/', views: 5, visits: 5 })
    expect(r.sales).toMatchObject({ orders: 1, items: 2, booksCents: 1000, refundedCents: 500, revenueCents: 500, withoutVisit: 0 })
  })

  it('leaves out test visits on live, and keeps them on test sites', async () => {
    expect((await report(false)).funnel.slice(0, 2)).toEqual([7, 4])
    expect((await report(true)).funnel.slice(0, 2)).toEqual([8, 5])
  })

  it('gives the same answer as the memory store (shared/reports.ts)', async () => {
    const dbEvents = await sr<ReportEvent>(`select visit_id, name, occurred_at, page, destination, test, props from public.events`)
    const dbOrders = await sr<Row>(`select o.visit_id, o.created_at, o.paid_at, o.books_cents, o.test,
        (select count(*) from public.order_items i where i.order_id = o.id)::int as items,
        (select coalesce(sum(amount_cents), 0) from public.refunds r where r.order_id = o.id and r.status = 'COMPLETED')::int as refunded
      from public.orders o`)
    const orders: ReportOrder[] = dbOrders.map((o) => ({
      visitId: o.visit_id, createdAt: new Date(o.created_at).toISOString(), paidAt: o.paid_at ? new Date(o.paid_at).toISOString() : null,
      booksCents: o.books_cents, items: o.items, test: o.test, refundedCents: o.refunded,
    }))
    const evs = dbEvents.map((e) => ({ ...e, occurred_at: new Date(e.occurred_at).toISOString() }))
    for (const includeTest of [false, true]) {
      expect(buildReport(evs, orders, from, to, includeTest, now)).toEqual(await report(includeTest))
    }
    expect(paidFive).toBeTruthy()
  })
})
