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

const TABLES = ['books', 'editions', 'shipping_rule', 'settings', 'staff', 'events']
const FUNCTIONS = ['insert_events', 'touch_updated_at']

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

  it.each(FUNCTIONS)('refuses to run %s', async (fn) => {
    const res = await rest(`rpc/${fn}`, publicKey!, { method: 'POST', body: JSON.stringify({ p_events: [] }) })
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
