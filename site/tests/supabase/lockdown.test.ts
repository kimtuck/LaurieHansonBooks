import { describe, expect, it } from 'vitest'

/**
 * Checks a running Supabase from outside, the way an attacker would: with the public key, every table returns nothing
 * or is refused, and every database function is refused (TECHNICAL_DESIGN §2, §9).
 * Runs in CI against `supabase start`; locally, set the variables from `supabase status -o env`.
 * Pointed at the test or live project, it checks that one (use LOCKDOWN_* with that project's keys).
 */
const url = process.env.LOCKDOWN_SUPABASE_URL?.replace(/\/$/, '')
const publicKey = process.env.LOCKDOWN_PUBLIC_KEY
const secretKey = process.env.LOCKDOWN_SECRET_KEY

const TABLES = [
  'books', 'editions', 'retail_links', 'shipping_rule', 'settings', 'staff', 'events', 'signups', 'inquiries',
  'orders', 'order_items', 'shipments', 'payments', 'webhook_events', 'email_outbox', 'tax_rates', 'audit_log', 'refunds',
]
/** Each function with arguments that match its signature, so a refusal means "not allowed", not "no such function" */
const FUNCTIONS: [string, Record<string, unknown>][] = [
  ['insert_events', { p_events: [] }],
  ['touch_updated_at', {}],
  ['create_pending_order', { p_order: {} }],
  ['save_inquiry', { p_inquiry: {}, p_owner_email: null }],
  ['admin_list_orders', { p: {} }],
  ['admin_counts', {}],
  ['admin_set_shipment_status', { p_ids: [], p_status: 'ready', p_staff: {} }],
  ['admin_mark_shipped', { p_shipments: [], p_carrier: 'USPS', p_staff: {} }],
  ['admin_update_address', { p_order: '00000000-0000-4000-8000-000000000000', p_ship: {}, p_staff: {} }],
  ['admin_update_dedication', { p_item: '00000000-0000-4000-8000-000000000000', p_dedication: '', p_staff: {} }],
  ['admin_set_order_test', { p_order: '00000000-0000-4000-8000-000000000000', p_test: true, p_staff: {} }],
  ['admin_update_edition', { p_edition: '00000000-0000-4000-8000-000000000000', p: {}, p_staff: {} }],
  ['admin_update_shipping', { p_base_cents: 0, p_per_book_cents: 0, p_staff: {} }],
  ['record_refund', { p_capture_id: 'X', p_refund_id: 'R', p_amount_cents: 1, p_status: 'COMPLETED' }],
  ['admin_report', { p_from: '2026-01-01T00:00:00Z', p_to: '2026-02-01T00:00:00Z', p_include_test: true }],
  [
    'record_capture',
    { p_order_id: '00000000-0000-4000-8000-000000000000', p_capture_id: 'X', p_status: 'COMPLETED', p_amount_cents: 1, p_currency: 'USD', p_fee_cents: null, p_owner_email: null },
  ],
]

// In CI the check must run, never quietly skip
if (process.env.LOCKDOWN_REQUIRED && (!url || !publicKey || !secretKey)) {
  throw new Error('LOCKDOWN_REQUIRED is set, but the Supabase address or keys are missing')
}

const rest = (path: string, key: string, init: RequestInit = {}) =>
  fetch(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: key, 'content-type': 'application/json', ...init.headers } })

describe.skipIf(!url || !publicKey)('a running Supabase is locked to the public key', () => {
  it('is refused by the database itself, not for a mistyped key', async () => {
    const res = await rest('books?select=slug', publicKey!)
    expect(await res.json()).toMatchObject({ code: '42501' })
  })

  it.each(TABLES)('reveals nothing from %s', async (table) => {
    const res = await rest(`${table}?select=*&limit=1`, publicKey!)
    if (res.ok) expect(await res.json()).toEqual([])
    else expect([401, 403, 404]).toContain(res.status)
  })

  it.each(TABLES)('refuses writes to %s', async (table) => {
    const res = await rest(table, publicKey!, { method: 'POST', body: '{}' })
    expect([401, 403, 404]).toContain(res.status)
  })

  it.each(FUNCTIONS)('refuses to run %s', async (fn, args) => {
    const res = await rest(`rpc/${fn}`, publicKey!, { method: 'POST', body: JSON.stringify(args) })
    expect([401, 403, 404]).toContain(res.status)
  })

  it.skipIf(!secretKey)('lets the server read the catalog with the secret key', async () => {
    // For new-style keys (sb_secret_…), which go in `apikey` only. A legacy service_role key is refused here
    const res = await rest('books?select=slug,editions(format)&order=sort_order', secretKey!)
    expect(res.status).toBe(200)
    const books = (await res.json()) as { slug: string }[]
    expect(books.map((b) => b.slug)).toEqual(['good-girl-karma', 'treasures-gift', 'cara-nose-it-all'])
  })
})
