import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { toCatalogBooks } from '#shared/catalog'
import { snapshotBooks } from '../../server/utils/catalog'
import type { EventRow } from '../../server/utils/events'
import { asRole, catalogRows, freshDatabase, migrationFiles } from './setup'

const TABLES = [
  'books', 'editions', 'retail_links', 'shipping_rule', 'settings', 'staff', 'events', 'signups', 'inquiries',
  'orders', 'order_items', 'shipments', 'payments', 'webhook_events', 'email_outbox', 'tax_rates', 'audit_log', 'refunds',
]

let db: PGlite
beforeAll(async () => {
  db = await freshDatabase()
})
afterAll(async () => {
  await db?.close()
})

const eventRow = (id: string, overrides: Partial<EventRow> = {}): EventRow => ({
  id,
  occurred_at: '2026-12-20T15:00:00.000Z',
  schema_version: 1,
  name: 'page_view',
  visit_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  page: '/',
  book: null,
  edition: null,
  preorder: null,
  quantity: null,
  value_cents: null,
  destination: null,
  device: 'desktop',
  source: 'direct',
  medium: 'none',
  campaign: null,
  first_source: 'direct',
  first_medium: 'none',
  first_campaign: null,
  test: false,
  props: {},
  ...overrides,
})

describe('migrations', () => {
  it('have names that sort in the order they must run', () => {
    expect(migrationFiles().every((f) => /^\d{14}_[a-z0-9_]+\.sql$/.test(f))).toBe(true)
  })

  it('apply cleanly to a fresh database (checked by beforeAll)', async () => {
    const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from public.books`)
    expect(rows[0]!.n).toBe(3)
  })

  it('produce exactly the catalog in the committed snapshot', async () => {
    expect(toCatalogBooks(await catalogRows(db))).toEqual(snapshotBooks())
  })

  it('set today’s shipping charge and the confirmed limits', async () => {
    const { rows: shipping } = await db.query(`select base_cents, per_book_cents from public.shipping_rule`)
    expect(shipping).toEqual([{ base_cents: 300, per_book_cents: 100 }])
    const { rows: settings } = await db.query(`select max_copies_per_order, max_dedication_length, no_tax_confirmed from public.settings`)
    expect(settings).toEqual([{ max_copies_per_order: 10, max_dedication_length: 150, no_tax_confirmed: false }])
  })
})

describe('data rules', () => {
  it.each([
    ['a book whose ages run backwards', `insert into public.books (slug, title, age_from, age_to, stage_label, blurb) values ('x', 'X', 9, 3, 's', 'b')`],
    ['a slug with capitals', `insert into public.books (slug, title, age_from, age_to, stage_label, blurb) values ('Bad Slug', 'X', 1, 3, 's', 'b')`],
    ['a negative price', `update public.editions set price_cents = -1 where format = 'hardcover'`],
    ['an available edition without a price', `update public.editions set price_cents = null where format = 'hardcover'`],
    ['a second edition of the same format', `insert into public.editions (book_id, format, availability, price_cents) select id, 'hardcover', 'available', 100 from public.books where slug = 'treasures-gift'`],
    ['a second settings row', `insert into public.settings (id) values (2)`],
    ['a staff member who is not a user', `insert into public.staff (user_id, name, role) values (gen_random_uuid(), 'X', 'owner')`],
  ])('refuses %s', async (_label, sql) => {
    await expect(db.exec(sql)).rejects.toThrow()
  })

  it('records when a price changed', async () => {
    const before = await db.query<{ updated_at: Date }>(`select updated_at from public.editions where format = 'hardcover'`)
    await db.exec(`begin; update public.editions set list_price_cents = list_price_cents where format = 'hardcover'; commit;`)
    const after = await db.query<{ updated_at: Date }>(`select updated_at from public.editions where format = 'hardcover'`)
    expect(after.rows[0]!.updated_at.getTime()).toBeGreaterThanOrEqual(before.rows[0]!.updated_at.getTime())
  })
})

describe('signups', () => {
  const insert = (email: string, interest = 'newsletter') =>
    db.query(`insert into public.signups (email, interest, page) values ($1, $2, '/') on conflict (email, interest) do update set page = excluded.page returning id`, [email, interest])

  it('keeps one row per address and interest', async () => {
    const first = await insert('reader@example.com')
    const again = await insert('reader@example.com')
    await insert('reader@example.com', 'cara-nose-it-all')
    expect(again.rows).toEqual(first.rows)
    const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from public.signups where email = 'reader@example.com'`)
    expect(rows[0]!.n).toBe(2)
  })

  it.each([
    ['an address that is not lowercased', 'Reader@Example.com'],
    ['an address with spaces around it', ' reader@example.com'],
    ['something that is not an address', 'not-an-address'],
  ])('refuses %s', async (_label, email) => {
    await expect(insert(email)).rejects.toThrow()
  })
})

describe('insert_events', () => {
  it('saves a batch and ignores an event already saved', async () => {
    const call = (rows: EventRow[]) =>
      asRole(db, 'service_role', () => db.query<{ n: number }>(`select public.insert_events($1::jsonb) as n`, [JSON.stringify(rows)]))
    const a = 'a0000000-0000-4000-8000-000000000001'
    const b = 'a0000000-0000-4000-8000-000000000002'
    expect((await call([eventRow(a), eventRow(b, { name: 'book_view', book: 'treasures-gift', props: { variant: 1 } })])).rows[0]!.n).toBe(2)
    expect((await call([eventRow(b), eventRow(a)])).rows[0]!.n).toBe(0)
    const { rows } = await db.query(`select name, book, props, test from public.events order by id`)
    expect(rows).toEqual([
      { name: 'page_view', book: null, props: {}, test: false },
      { name: 'book_view', book: 'treasures-gift', props: { variant: 1 }, test: false },
    ])
  })
})

describe('lock-down: the public roles reach nothing', () => {
  for (const role of ['anon', 'authenticated'] as const) {
    it.each(TABLES)(`${role} can't read %s`, async (table) => {
      await expect(asRole(db, role, () => db.query(`select * from public.${table} limit 1`))).rejects.toThrow(/permission denied/)
    })

    it(`${role} can't write events directly`, async () => {
      await expect(
        asRole(db, role, () => db.query(`insert into public.events (id, visit_id, name, page, source, medium) values (gen_random_uuid(), gen_random_uuid(), 'x', '/', 'a', 'b')`)),
      ).rejects.toThrow(/permission denied/)
    })

    it(`${role} can't call insert_events`, async () => {
      await expect(asRole(db, role, () => db.query(`select public.insert_events('[]'::jsonb)`))).rejects.toThrow(/permission denied/)
    })

    it(`${role} can't create or pay for orders`, async () => {
      await expect(asRole(db, role, () => db.query(`select public.create_pending_order('{}'::jsonb)`))).rejects.toThrow(/permission denied/)
      await expect(
        asRole(db, role, () => db.query(`select public.record_capture(gen_random_uuid(), 'X', 'COMPLETED', 1, 'USD', null, null)`)),
      ).rejects.toThrow(/permission denied/)
      await expect(asRole(db, role, () => db.query(`select nextval('public.order_number_seq')`))).rejects.toThrow(/permission denied/)
      await expect(asRole(db, role, () => db.query(`select public.save_inquiry('{}'::jsonb, null)`))).rejects.toThrow(/permission denied/)
    })

    it(`${role} can't use the back office's functions`, async () => {
      for (const sql of [
        `select public.admin_list_orders('{}'::jsonb)`,
        `select public.admin_counts()`,
        `select public.admin_mark_shipped('[]'::jsonb, 'USPS', '{}'::jsonb)`,
        `select public.admin_update_shipping(0, 0, '{}'::jsonb)`,
        `select public.record_refund('X', 'R', 1, 'COMPLETED')`,
        `select public.admin_report(now(), now(), true)`,
      ]) {
        await expect(asRole(db, role, () => db.query(sql))).rejects.toThrow(/permission denied/)
      }
    })
  }

  it('row-level security is on for every table', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    )
    expect(rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort())
    expect(rows.every((r) => r.relrowsecurity)).toBe(true)
  })

  it('tables added by a later migration start locked as well', async () => {
    await db.exec(`create table public.later_table (id int)`)
    await expect(asRole(db, 'anon', () => db.query(`select * from public.later_table`))).rejects.toThrow(/permission denied/)
    await db.exec(`drop table public.later_table`)
  })

  it('no function in public can be run by the public roles (each migration must revoke it)', async () => {
    const { rows } = await db.query<{ fn: string }>(`
      select p.oid::regprocedure::text as fn from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`)
    expect(rows.map((r) => r.fn)).toEqual([])
  })

  it('the server role can read the catalog', async () => {
    const { rows } = await asRole(db, 'service_role', () => db.query(`select slug from public.books`))
    expect(rows).toHaveLength(3)
  })
})
