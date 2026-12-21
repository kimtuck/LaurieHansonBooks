import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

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
