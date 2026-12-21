import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { BOOK_SELECT, toCatalogBooks, type BookRow, type CatalogBook } from '#shared/catalog'
import type { EventRow } from './events'
import snapshot from '../data/catalog-snapshot.json'

/**
 * Everything the server reads or writes goes through a Store (docs/TECHNICAL_DESIGN.md §2).
 * - `supabase`: the real database, through supabase-js and the secret key. Steps that must happen together are database functions.
 * - `memory`: for `npm run dev` without a database, and for the browser tests. Refused on Netlify.
 */
export interface Store {
  kind: 'supabase' | 'memory'
  loadCatalog(signal: AbortSignal): Promise<CatalogBook[]>
  /** Saves events, ignoring any ID already saved. Returns how many were new. */
  insertEvents(rows: EventRow[]): Promise<number>
  /** Saves a signup, or refreshes the one already saved for this email and interest. */
  saveSignup(row: SignupRow): Promise<SavedSignup>
  /** Records one attempt to add a signup to MailerLite: `error` null means it worked. */
  recordSignupSync(id: string, attempts: number, error: string | null): Promise<void>
}

/** A row for `public.signups` */
export interface SignupRow {
  email: string
  interest: string
  page: string
  source: string | null
  medium: string | null
  campaign: string | null
  test: boolean
}

export interface SavedSignup {
  id: string
  /** Already in MailerLite from an earlier signup */
  synced: boolean
  attempts: number
}

export interface StoreConfig {
  dataStore?: string
  supabaseUrl?: string
  supabaseSecretKey?: string
}

export class StoreConfigError extends Error {}

export function createSupabaseStore(url: string, secretKey: string): Store {
  const client: SupabaseClient = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return {
    kind: 'supabase',
    async loadCatalog(signal) {
      const { data, error } = await client.from('books').select(BOOK_SELECT).abortSignal(signal)
      if (error) throw new Error(`catalog: ${error.message}`)
      return toCatalogBooks((data ?? []) as unknown as BookRow[])
    },
    async insertEvents(rows) {
      const { data, error } = await client.rpc('insert_events', { p_events: rows })
      if (error) throw new Error(`insert_events: ${error.message}`)
      return Number(data ?? 0)
    },
    async saveSignup(row) {
      const { data, error } = await client
        .from('signups')
        .upsert(row, { onConflict: 'email,interest' })
        .select('id,synced_at,sync_attempts')
        .single()
      if (error) throw new Error(`signups: ${error.message}`)
      return { id: data.id, synced: data.synced_at !== null, attempts: data.sync_attempts }
    },
    async recordSignupSync(id, attempts, syncError) {
      const update = syncError === null
        ? { synced_at: new Date().toISOString(), sync_attempts: attempts, sync_error: null }
        : { sync_attempts: attempts, sync_error: syncError.slice(0, 500) }
      const { error } = await client.from('signups').update(update).eq('id', id)
      if (error) throw new Error(`signups: ${error.message}`)
    },
  }
}

export interface MemorySignup extends SignupRow {
  id: string
  syncedAt: string | null
  attempts: number
  error: string | null
}

export function createMemoryStore(
  books: CatalogBook[] = snapshot.books as CatalogBook[],
): Store & { events: EventRow[]; signups: MemorySignup[] } {
  const events: EventRow[] = []
  const signups: MemorySignup[] = []
  return {
    kind: 'memory',
    events,
    signups,
    async saveSignup(row) {
      let saved = signups.find((x) => x.email === row.email && x.interest === row.interest)
      if (saved) Object.assign(saved, row)
      else signups.push((saved = { ...row, id: crypto.randomUUID(), syncedAt: null, attempts: 0, error: null }))
      return { id: saved.id, synced: saved.syncedAt !== null, attempts: saved.attempts }
    },
    async recordSignupSync(id, attempts, error) {
      const saved = signups.find((x) => x.id === id)
      if (!saved) return
      saved.attempts = attempts
      saved.error = error
      if (error === null) saved.syncedAt = new Date().toISOString()
    },
    async loadCatalog() {
      return structuredClone(books)
    },
    async insertEvents(rows) {
      const seen = new Set(events.map((e) => e.id))
      const fresh = rows.filter((r) => !seen.has(r.id) && seen.add(r.id))
      events.push(...fresh)
      return fresh.length
    },
  }
}

/**
 * Choose the store from configuration. With no database configured, a developer's machine uses the memory store,
 * and anywhere else that is an error: the catalog then falls back to its snapshot and events are refused.
 */
export function selectStore(config: StoreConfig, env: { dev: boolean; onNetlify: boolean }): Store {
  const wanted = config.dataStore || (config.supabaseUrl ? 'supabase' : env.dev ? 'memory' : 'supabase')
  if (wanted === 'memory') {
    if (env.onNetlify) throw new StoreConfigError('The memory store is for local use only')
    return createMemoryStore()
  }
  if (wanted !== 'supabase') throw new StoreConfigError(`Unknown data store "${wanted}"`)
  if (!config.supabaseUrl || !config.supabaseSecretKey) throw new StoreConfigError('Supabase address or secret key missing')
  return createSupabaseStore(config.supabaseUrl, config.supabaseSecretKey)
}
