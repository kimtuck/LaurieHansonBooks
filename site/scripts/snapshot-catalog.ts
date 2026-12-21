/**
 * Refreshes server/data/catalog-snapshot.json from the database before each Netlify build, so the copy used when the
 * database can't be reached matches what was live at release (TECHNICAL_DESIGN §3).
 * Without database settings, or if the database can't be reached, the committed copy is kept and the build goes on.
 * Runs with plain Node (type stripping): `node scripts/snapshot-catalog.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { BOOK_SELECT, toCatalogBooks, type BookRow } from '../shared/catalog.ts'

const file = new URL('../server/data/catalog-snapshot.json', import.meta.url)
const url = process.env.NUXT_SUPABASE_URL
const key = process.env.NUXT_SUPABASE_SECRET_KEY

async function main() {
  if (!url || !key) {
    console.log('[snapshot] No database settings; keeping the committed catalog snapshot.')
    return
  }
  const endpoint = `${url.replace(/\/$/, '')}/rest/v1/books?select=${encodeURIComponent(BOOK_SELECT)}`
  // Supabase's secret keys (sb_secret_…) go in `apikey` only; they are refused in an Authorization header
  const res = await fetch(endpoint, { headers: { apikey: key }, signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const books = toCatalogBooks((await res.json()) as BookRow[])
  if (books.length === 0) throw new Error('the database returned no books')
  const current = JSON.parse(readFileSync(file, 'utf8'))
  writeFileSync(file, JSON.stringify({ ...current, books }, null, 2) + '\n')
  console.log(`[snapshot] Catalog snapshot refreshed: ${books.length} books.`)
}

main().catch((error) => {
  console.warn(`[snapshot] Couldn't refresh the catalog snapshot (${error instanceof Error ? error.message : error}); keeping the committed copy.`)
})
