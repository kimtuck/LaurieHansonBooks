import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/**
 * - unit: pure code, no server or database
 * - db: the real migrations on PGlite (Postgres in WebAssembly), so no Docker is needed
 * - netlify: builds with the Netlify preset and calls the function Netlify would run, to check cache headers
 * - lockdown: against a running Supabase (CI, or `supabase start`); skipped without one
 */
export default defineConfig({
  resolve: {
    alias: {
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
      '~': fileURLToPath(new URL('./app', import.meta.url)),
    },
  },
  test: {
    projects: [
      { extends: true, test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
      { extends: true, test: { name: 'db', include: ['tests/db/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 60_000 } },
      { extends: true, test: { name: 'netlify', include: ['tests/netlify/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 300_000 } },
      { extends: true, test: { name: 'lockdown', include: ['tests/supabase/**/*.test.ts'], testTimeout: 30_000 } },
    ],
  },
})
