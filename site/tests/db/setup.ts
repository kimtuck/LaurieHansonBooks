import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import type { BookRow } from '../../shared/catalog.ts'

const migrationsDir = new URL('../../supabase/migrations/', import.meta.url)

/**
 * The parts of a new Supabase project that our migrations rely on: its roles, the `auth.users` table, and its
 * habit of granting the public roles rights on everything created in `public`. Our migrations must undo that last part.
 */
const SUPABASE_LIKE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`

export const migrationFiles = () =>
  readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()

/** A fresh database with every migration applied, in order. */
export async function freshDatabase(): Promise<PGlite> {
  const db = await PGlite.create()
  await db.exec(SUPABASE_LIKE)
  for (const file of migrationFiles()) {
    try {
      await db.exec(readFileSync(new URL(file, migrationsDir), 'utf8'))
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${error instanceof Error ? error.message : error}`)
    }
  }
  return db
}

/** Run `fn` as one of Supabase's roles, then return to the owner. */
export async function asRole<T>(db: PGlite, role: 'anon' | 'authenticated' | 'service_role', fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}`)
  try {
    return await fn()
  } finally {
    await db.exec('reset role')
  }
}

/** The same shape PostgREST returns for BOOK_SELECT: each book with its editions, and their links, embedded. */
export async function catalogRows(db: PGlite): Promise<BookRow[]> {
  const { rows } = await db.query<BookRow>(`
    select b.slug, b.title, b.age_from, b.age_to, b.stage_label, b.blurb, b.description, b.story_type, b.award,
           b.illustrator, b.page_count, b.sort_order, to_char(b.expected_release, 'YYYY-MM-DD') as expected_release,
           b.seo_title, b.seo_description,
           coalesce((select json_agg(json_build_object(
             'id', e.id, 'format', e.format, 'availability', e.availability, 'price_cents', e.price_cents,
             'preorder_price_cents', e.preorder_price_cents, 'list_price_cents', e.list_price_cents, 'isbn', e.isbn,
             'binding', e.binding, 'publisher', e.publisher, 'published_year', e.published_year, 'dimensions', e.dimensions,
             'retail_links', coalesce((select json_agg(json_build_object('seller', l.seller, 'label', l.label, 'url', l.url,
               'sort_order', l.sort_order)) from public.retail_links l where l.edition_id = e.id), '[]'::json)))
             from public.editions e where e.book_id = b.id), '[]'::json) as editions
    from public.books b`)
  return rows
}
